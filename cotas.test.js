import test from 'node:test';
import assert from 'node:assert/strict';
import { geometriaCota } from '../js/plano.js';
import { generarDXF } from '../js/dxf.js';
import { generarSVGPagina } from '../js/print.js';
import { nuevoProyecto } from '../js/model.js';

test('cota libre: distancia en cm, línea paralela y desplazada', () => {
  const g = geometriaCota({ a: { x: 0, y: 0 }, b: { x: 300, y: 0 }, off: 30 });
  assert.equal(g.texto, '300');
  assert.equal(g.A.y, 30); assert.equal(g.B.y, 30);
  assert.equal(g.refs.length, 2); assert.equal(g.marcas.length, 2);
  assert.equal(geometriaCota({ a: { x: 0, y: 0 }, b: { x: 300, y: 0 }, off: -30 }).A.y, -30);
  assert.equal(geometriaCota({ a: { x: 0, y: 0 }, b: { x: 30, y: 40 } }).texto, '50');
});

test('las cotas libres salen en el PDF y en el DXF', () => {
  const p = nuevoProyecto();
  p.cotas = [{ id: 'c1', a: { x: 0, y: 0 }, b: { x: 275, y: 0 }, off: 30 }];
  const dxf = generarDXF(p, []);
  assert.match(dxf, /275/); assert.ok(!/NaN|undefined/.test(dxf));
  const pag = generarSVGPagina(p, [], 50, new Date('2025-01-02'));
  assert.match(pag.svg, />275</);
});
