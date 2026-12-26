import test from 'node:test';
import assert from 'node:assert/strict';
import { generarEDT, valoresEDT, pdcDeCircuito, PDC_DEFECTO } from '../js/edt.js';
import { nuevoProyecto } from '../js/model.js';

const conCircuitos = () => {
  const p = nuevoProyecto();
  p.circuitos = [{ id: 'c1', nombre: 'Iluminación', tipo: 'IUG' }, { id: 'c2', nombre: 'Tomas', tipo: 'TUG' }];
  p.puntos = [{ id: 'p1', tipo: 'luz', x: 10, y: 10, circuito: 'c1' }, { id: 'p2', tipo: 'toma1', x: 50, y: 10, circuito: 'c2' }];
  return p;
};

test('valores por defecto y editados del poder de corte', () => {
  const p = conCircuitos();
  assert.equal(valoresEDT(p).circuitos, PDC_DEFECTO.circuitos);
  p.config.pdcCircuito = 6; p.config.pdcGeneral = 10; p.config.pdcDif = 10; p.config.difMA = 300;
  const v = valoresEDT(p);
  assert.deepEqual([v.circuitos, v.general, v.diferencial, v.sensibilidadMA], [6, 10, 10, 300]);
  p.circuitos[0].pdc = 10;
  assert.equal(pdcDeCircuito(p, p.circuitos[0]), 10);
  assert.equal(pdcDeCircuito(p, p.circuitos[1]), 6);
});

test('valores inválidos vuelven al defecto', () => {
  const p = conCircuitos();
  p.config.pdcCircuito = -3; p.config.pdcGeneral = 'x';
  assert.equal(valoresEDT(p).circuitos, 4.5);
  assert.equal(valoresEDT(p).general, 6);
});

test('el SVG muestra los rótulos con poder de corte y la sensibilidad', () => {
  const p = conCircuitos();
  p.config.pdcCircuito = 4.5;
  const { svg } = generarEDT(p);
  assert.match(svg, /C 4,5 kA/);
  assert.match(svg, /30 mA/);
  assert.match(svg, /TP/); assert.match(svg, /TS/);
  assert.equal((svg.match(/<svg/g) || []).length, 1);
});

test('un circuito con poder de corte propio lo muestra', () => {
  const p = conCircuitos();
  p.circuitos[1].pdc = 10;
  assert.match(generarEDT(p).svg, /C 10 kA/);
});

import { generarDXF } from '../js/dxf.js';
import { primitivasEDT } from '../js/edt.js';

test('el DXF incluye el esquema de tablero en capas propias', () => {
  const p = conCircuitos();
  p.config.pdcCircuito = 6;
  const dxf = generarDXF(p, []);
  assert.match(dxf, /EDT_PE/);
  assert.match(dxf, /C 6 kA/);
  assert.ok(primitivasEDT(p).prims.some((q) => q.t === 'text' && /30 mA/.test(q.s)));
  assert.doesNotMatch(dxf, /NaN|undefined/);
});

test('EDT: corrientes editables salen del cuadro de cargas (misma fuente que SED) y el DPS es opcional', async () => {
  const { descriptorSED } = await import('../js/sed.js');
  const p = conCircuitos();
  p.config = { ...(p.config || {}), general: 32, diferencial: 40, curvaITM: 'B', dpsA: 25, dpsKA: 15 };
  p.circuitos[0].proteccion = 20; p.circuitos[0].seccion = 2.5;
  const svg = generarEDT(p).svg;
  assert.match(svg, /x 32 A/); assert.match(svg, /x 40 A/); assert.match(svg, /x 25 A/);
  assert.match(svg, /B 15 kA/); assert.match(svg, /x 20 A/);
  const d = descriptorSED(p);
  assert.equal(d.general, 32); assert.equal(d.diferencial, 40);
  assert.equal(d.circuitos.find((c) => c.id === p.circuitos[0].id)?.proteccion, 20);
  p.config.dps = false;
  assert.doesNotMatch(generarEDT(p).svg, /DPS/);
});

test('diferencial del tablero principal: opcional, de entrada 30 mA demorado, y llega a todos lados', async () => {
  const { cuadroDeCargas } = await import('../js/loads.js');
  const { generarEDT } = await import('../js/edt.js');
  const { descriptorSED } = await import('../js/sed.js');
  const { nuevoProyecto } = await import('../js/model.js');
  const p = nuevoProyecto();
  assert.equal(cuadroDeCargas(p).difPrin, null);
  const antes = generarEDT(p).alto;
  p.config.difPrin = true;
  assert.deepEqual({ ...cuadroDeCargas(p).difPrin, a: 0 }, { a: 0, mA: 30, tipo: 'demorado' });
  assert.ok(generarEDT(p).svg.includes('30 mA demorado'));
  assert.ok(generarEDT(p).alto > antes);
  assert.equal(descriptorSED(p, []).difPrincipal.mA, 30);
  p.config.difPrinMA = 300; p.config.difPrinTipo = 'selectivo';
  assert.ok(generarEDT(p).svg.includes('300 mA selectivo (S)'));
});
