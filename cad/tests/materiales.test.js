import test from 'node:test';
import assert from 'node:assert/strict';
import { Modelo, proyectoEjemplo } from '../js/model.js';
import { calcularMateriales, aCSV, htmlMateriales, leerCables, esCorrugado } from '../js/materiales.js';
import { canos, primitivasAbertura } from '../js/plano.js';

const modelo = () => { const m = new Modelo(null); m.reemplazar(proyectoEjemplo()); return m; };

test('lee la designación de cables (fase + neutro + PE)', () => {
  assert.deepEqual(leerCables('2 x 2,5 + PE'), { conductores: 3, seccion: '2,5' });
  assert.deepEqual(leerCables('4 x 10 + PE'), { conductores: 5, seccion: '10' });
  assert.equal(leerCables('cualquier cosa'), null);
  assert.equal(esCorrugado('CSP19'), true); assert.equal(esCorrugado('CL16'), true); assert.equal(esCorrugado('RS19'), false);
});

test('los metros de caño salen de la geometría del plano y se redondean a barras de 3 m', () => {
  const { p, derivados } = modelo();
  const m = calcularMateriales(p, derivados, { verticales: 0 }); // solo lo medido en planta
  assert.ok(m.canos.length > 0 && m.totalCanosM > 5);
  const suma = m.canos.reduce((s, f) => s + f.metros, 0);
  const real = canos(p, derivados).flatMap((k) => k.tramos).reduce((s, t) => s + t.reduce((a, q, i) => (i ? a + Math.hypot(q.x - t[i - 1].x, q.y - t[i - 1].y) : 0), 0), 0) / 100;
  assert.ok(Math.abs(suma - real) < 1e-6);
  for (const f of m.canos) assert.ok(f.unidades * (esCorrugado(f.tipo) ? 25 : 3) >= f.metrosConDesperdicio - 1e-6);
  assert.ok(m.cables.every((c) => c.rollos >= 1));
});

test('el desperdicio y la bajada por punto aumentan los metros', () => {
  const { p, derivados } = modelo();
  const a = calcularMateriales(p, derivados, { desperdicio: 0, bajada: 0 });
  const b = calcularMateriales(p, derivados, { desperdicio: 20, bajada: 100 });
  assert.ok(b.canos[0].metrosConDesperdicio > a.canos[0].metrosConDesperdicio);
  assert.ok(b.totalCanosM > a.totalCanosM);
});

test('un caño con datos propios se cuenta con su tipo y su cable', () => {
  const { p, derivados } = modelo();
  const k = canos(p, derivados).find((x) => x.circuito && x.claves.length);
  p.cablesTramo = { [k.claves[0]]: { cano: 'CSP25', cables: '2 x 4 + PE' } };
  const m = calcularMateriales(p, derivados);
  assert.ok(m.canos.some((f) => f.tipo === 'CSP25'));
  assert.ok(m.cables.some((f) => f.seccion === '4'));
});

test('piezas: cajas y tablero; CSV y HTML', () => {
  const { p, derivados } = modelo();
  const m = calcularMateriales(p, derivados);
  assert.ok(m.piezas.some((f) => /octogonal/.test(f.item)));
  assert.ok(m.piezas.some((f) => /Termomagnética bipolar/.test(f.item)));
  assert.ok(m.piezas.some((f) => /Interruptor general/.test(f.item)));
  const csv = aCSV(m);
  assert.match(csv, /^"Sección";"Concepto"/);
  assert.ok(csv.split('\r\n').length > 5);
  assert.match(htmlMateriales(m), /Caños/);
});

test('el punto medio curva el caño y cambia su largo', () => {
  const { p, derivados } = modelo();
  const k = canos(p, derivados).find((x) => x.circuito && x.claves.length);
  const id = k.claves[0], antes = canos(p, derivados).find((x) => x.claves.includes(id));
  const t0 = antes.tramos[antes.claves.indexOf(id)];
  const mid = { x: (t0[0].x + t0.at(-1).x) / 2 + 80, y: (t0[0].y + t0.at(-1).y) / 2 + 80 };
  p.viasTramo = { [id]: mid };
  const despues = canos(p, derivados).find((x) => x.claves.includes(id));
  const t1 = despues.tramos[despues.claves.indexOf(id)];
  assert.deepEqual([t1[0].x, t1[0].y], [t0[0].x, t0[0].y]);
  assert.deepEqual([t1.at(-1).x, t1.at(-1).y], [t0.at(-1).x, t0.at(-1).y]);
  assert.ok(t1.some((q) => Math.hypot(q.x - mid.x, q.y - mid.y) < 60));
});

test('la puerta corrediza se dibuja distinta de la común (sin arco de giro)', () => {
  const { p } = modelo();
  const o = p.aberturas.find((x) => x.tipo === 'puerta');
  const m = p.muros.find((x) => x.id === o.muro);
  const comun = primitivasAbertura(m, o), corr = primitivasAbertura(m, { ...o, corrediza: true });
  assert.ok(comun.some((q) => q.t === 'arc'));
  assert.ok(!corr.some((q) => q.t === 'arc'));
  assert.ok(corr.length >= 7);
});

test('la tierra nunca sale en 1,5 mm², ni en cable ni en punteras', async () => {
  const { ejemploCasa } = await import('../js/ejemplo-casa.js');
  const m = calcularMateriales(ejemploCasa());
  const fila = (s) => m.cables.find((f) => f.seccion === s);
  assert.equal(fila('1,5').metrosTierra, 0);
  assert.ok(fila('2,5').metrosTierra > 0);
  const cant = (clave) => m.accesorios.find((a) => a.clave === clave).cantidad;
  assert.equal(cant('puntera:1,5'), 2 * ejemploCasa().circuitos.filter((c) => /1,5/.test(c.cables || '') || c.tipo === 'IUG').length);
});
