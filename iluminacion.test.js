import test from 'node:test';
import assert from 'node:assert/strict';
import { proyectoEjemplo } from '../js/model.js';
import { canos, analizarIluminacion, numerosDePuntos, simbolo } from '../js/plano.js';
import { descriptorSED } from '../js/sed.js';
import { cuadroDeCargas } from '../js/loads.js';
import { revisarProyecto } from '../js/validator.js';
import { TIPOS_PUNTO } from '../js/rules.js';

const rect = (x1, y1, x2, y2) => [{ x: x1, y: y1 }, { x: x2, y: y1 }, { x: x2, y: y2 }, { x: x1, y: y2 }];
const derivados = [
  { id: 'A', tipo: 'dormitorio', poly: rect(0, 0, 300, 300), m2: 9 },
  { id: 'B', tipo: 'living', poly: rect(300, 0, 600, 300), m2: 9 },
];
function proyecto(puntos) {
  const p = proyectoEjemplo();
  const c = p.circuitos.find((x) => x.tipo === 'IUG');
  p.canerias = []; p.cablesTramo = {}; p.viasTramo = {};
  p.puntos = puntos.map((q) => ({ circuito: c.id, ...q }));
  return p;
}
const luz = (id, x, y, extra = {}) => ({ id, tipo: 'luz', x, y, ...extra });
const aplique = (id, x, y, extra = {}) => ({ id, tipo: 'aplique', x, y, ...extra });
const llave = (id, x, y, extra = {}) => ({ id, tipo: 'interruptor', x, y, ...extra });
const combo = (id, x, y, extra = {}) => ({ id, tipo: 'combinacion', x, y, ...extra });

test('el aplique de pared es un punto de iluminación con símbolo propio', () => {
  assert.equal(TIPOS_PUNTO.aplique.circuito, 'IUG');
  assert.equal(TIPOS_PUNTO.aplique.boca, true);
  assert.ok(simbolo('aplique').length >= 3);
  assert.notDeepEqual(simbolo('aplique'), simbolo('luz'));
  const p = proyecto([luz('l1', 100, 100), aplique('a1', 50, 20), llave('k1', 20, 120)]);
  const f = cuadroDeCargas(p).filas.find((x) => x.tipo === 'IUG');
  assert.equal(f.bocas, 2); // centro + aplique
});

test('números automáticos: la llave y las luces que enciende comparten número; las combinaciones, el mismo', () => {
  const p = proyecto([
    luz('lA', 150, 150), llave('kA', 20, 120),
    luz('lB', 450, 150), aplique('aB', 560, 40), combo('cB1', 320, 250), combo('cB2', 580, 250),
  ]);
  const a = analizarIluminacion(p, derivados);
  const nums = numerosDePuntos(p, derivados);
  assert.equal(nums.get('kA'), nums.get('lA'));
  assert.equal(nums.get('cB1'), nums.get('cB2'));
  assert.equal(nums.get('cB1'), nums.get('lB'));
  assert.equal(nums.get('cB1'), nums.get('aB'));
  assert.notEqual(nums.get('kA'), nums.get('cB1'));
  assert.deepEqual(a.llaves.get('cB1').luces.sort(), ['aB', 'lB']);
});

test('escribir un número en la llave renombra el grupo (las luces lo siguen)', () => {
  const p = proyecto([luz('lA', 150, 150), llave('kA', 20, 120, { num: '7' })]);
  const nums = numerosDePuntos(p, derivados);
  assert.equal(nums.get('kA'), '7');
  assert.equal(nums.get('lA'), '7');
});

test('escribir números en las luces separa qué enciende cada llave en la misma habitación', () => {
  const p = proyecto([
    luz('centro', 150, 150, { num: '1' }), aplique('ap', 280, 40, { num: '2' }),
    llave('k1', 20, 120, { num: '1' }), llave('k2', 20, 200, { num: '2' }),
  ]);
  const a = analizarIluminacion(p, derivados);
  assert.deepEqual(a.llaves.get('k1').luces, ['centro']);
  assert.deepEqual(a.llaves.get('k2').luces, ['ap']);
  // el caño de cada llave va a la luz que enciende (no a la más cercana ni a todas)
  const k = canos(p, derivados).find((x) => x.claves.includes('k2'));
  const t = k.tramos[k.claves.indexOf('k2')];
  assert.deepEqual([Math.round(t[0].x), Math.round(t[0].y)], [280, 40]);
});

test('una combinación en otra habitación puede encender una luz por el número', () => {
  const p = proyecto([luz('lA', 150, 150, { num: '1' }), llave('kA', 20, 120, { num: '1' }), combo('cB', 320, 100, { num: '1' }), luz('lB', 450, 150)]);
  const a = analizarIluminacion(p, derivados);
  assert.ok(a.llaves.get('cB').luces.includes('lA'));   // por el número
  assert.ok(a.llaves.get('cB').luces.includes('lB'));   // y las de su habitación sin número propio
  assert.equal(a.luces.get('lA').num, '1');
});

test('una llave sin luces se avisa y no tiene caño', () => {
  const p = proyecto([llave('kA', 20, 120), luz('lB', 450, 150)]);
  const r = JSON.stringify(revisarProyecto(p, derivados));
  assert.match(r, /no comanda ninguna luz/);
  assert.equal(canos(p, derivados).some((k) => k.claves.includes('kA')), false);
});

test('el enlace a SED lleva el número y las luces que comanda cada llave (también los apliques)', () => {
  const p = proyecto([luz('lA', 150, 150), aplique('aA', 40, 30), llave('kA', 20, 120)]);
  const d = descriptorSED(p, derivados);
  const pts = d.circuitos.flatMap((c) => c.puntos);
  const k = pts.find((q) => q.id === 'kA');
  assert.deepEqual(k.comanda.sort(), ['aA', 'lA']);
  assert.ok(k.num);
  assert.equal(pts.find((q) => q.id === 'aA').tipo, 'aplique');
  assert.equal(pts.find((q) => q.id === 'aA').num, k.num);
});
