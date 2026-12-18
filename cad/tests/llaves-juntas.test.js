import test from 'node:test';
import assert from 'node:assert/strict';
import { canos, verificarCanos, posicionNumeroLlave } from '../js/plano.js';
import { nuevoProyecto } from '../js/model.js';

const base = () => {
  const p = nuevoProyecto();
  p.muros = [{ id: 'm1', x1: 0, y1: 0, x2: 400, y2: 0 }, { id: 'm2', x1: 400, y1: 0, x2: 400, y2: 300 }, { id: 'm3', x1: 400, y1: 300, x2: 0, y2: 300 }, { id: 'm4', x1: 0, y1: 300, x2: 0, y2: 0 }];
  p.circuitos = [{ id: 'c1', nombre: 'IUG 1', tipo: 'IUG', color: '#ff0' }];
  p.seccionales = [{ id: 's1', x: 20, y: 150 }];
  p.puntos = [
    { id: 'l1', tipo: 'luz', x: 200, y: 150, circuito: 'c1' },
    { id: 'a', tipo: 'interruptor', x: 20, y: 100, circuito: 'c1' },
    { id: 'b', tipo: 'interruptor', x: 20, y: 100, rot: 315, circuito: 'c1' },
    { id: 'c', tipo: 'interruptor', x: 20, y: 100, rot: 270, circuito: 'c1' },
  ];
  return p;
};

test('llaves juntas comparten un solo caño y no figuran sueltas', () => {
  const p = base();
  const k = canos(p).find((x) => x.circuito === 'c1');
  // seccional→centro + un solo caño centro→grupo de llaves (no uno por llave)
  assert.equal(k.tramos.length, 2);
  assert.ok(verificarCanos(p).sueltos.every((s) => !["a", "b", "c"].includes(s.id)));
});

test('llaves en bocas distintas (cruzando un muro) no se agrupan', () => {
  const p = base();
  p.puntos = p.puntos.filter((q) => q.tipo === 'luz');
  p.puntos.push({ id: 'x', tipo: 'interruptor', x: 20, y: 100, circuito: 'c1' }, { id: 'y', tipo: 'interruptor', x: 60, y: 100, circuito: 'c1' });
  const o = posicionNumeroLlave(p, p.puntos.find((q) => q.id === 'x'));
  assert.deepEqual(o, { dx: -15, dy: 15 }); // posición normal de una llave sola
});

test('tres llaves en el mismo punto: números en la punta de cada palanca, sin pisarse', () => {
  const p = base();
  p.puntos = p.puntos.filter((q) => q.tipo === 'luz');
  [0, 315, 270].forEach((rot, i) => p.puntos.push({ id: `s${i}`, tipo: 'interruptor', x: 20, y: 100, rot, circuito: 'c1' }));
  const pos = p.puntos.filter((q) => q.tipo === 'interruptor').map((q) => { const o = posicionNumeroLlave(p, q); return { x: q.x + o.dx, y: q.y + o.dy }; });
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) assert.ok(Math.hypot(pos[i].x - pos[j].x, pos[i].y - pos[j].y) >= 20);
  assert.equal(canos(p).find((k) => k.circuito === 'c1').tramos.length, 2); // un solo caño para las tres
});
