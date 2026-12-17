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
