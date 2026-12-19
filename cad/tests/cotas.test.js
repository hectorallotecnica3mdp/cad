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

test('caño con dos puntos de curvatura: el recorrido pasa por la zona de ambos y los puntos se leen como lista', async () => {
  const { viasDeCano, canos } = await import('../js/plano.js');
  const { proyectoEjemplo } = await import('../js/model.js');
  const p = proyectoEjemplo();
  const k0 = canos(p).find((k) => k.claves.length);
  const id = k0.claves[0];
  assert.deepEqual(viasDeCano(p, id), []);
  p.viasTramo = { [id]: { x: 10, y: 10 } };
  assert.equal(viasDeCano(p, id).length, 1); // formato anterior (un punto)
  p.viasTramo = { [id]: [{ x: 10, y: 10 }, { x: 50, y: 80 }] };
  assert.equal(viasDeCano(p, id).length, 2);
  const t = canos(p).find((k) => k.claves.includes(id)).tramos[k0.claves.indexOf(id)];
  assert.ok(t.length >= 4);
});
