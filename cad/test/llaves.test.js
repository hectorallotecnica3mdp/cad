import test from 'node:test';
import assert from 'node:assert/strict';
import { proyectoEjemplo } from '../js/model.js';
import { canos, ambienteDe, lucesDeLlave } from '../js/plano.js';
import { descriptorSED } from '../js/sed.js';
import { revisarProyecto } from '../js/validator.js';

// Dos habitaciones contiguas: A (0–300) y B (300–600). La llave está en B, pero la luz de A queda más cerca.
const rect = (x1, y1, x2, y2) => [{ x: x1, y: y1 }, { x: x2, y: y1 }, { x: x2, y: y2 }, { x: x1, y: y2 }];
const derivados = [
  { id: 'A', tipo: 'dormitorio', poly: rect(0, 0, 300, 300), m2: 9 },
  { id: 'B', tipo: 'living', poly: rect(300, 0, 600, 300), m2: 9 },
];
function proyecto(llave = { x: 320, y: 100 }, luzB = { x: 590, y: 280 }) {
  const p = proyectoEjemplo();
  const c = p.circuitos.find((x) => x.tipo === 'IUG');
  p.canerias = [];
  p.puntos = [
    { id: 'luzA', tipo: 'luz', x: 150, y: 150, circuito: c.id },
    { id: 'luzB', tipo: 'luz', ...luzB, circuito: c.id },
    { id: 'llaveB', tipo: 'interruptor', ...llave, circuito: c.id },
  ];
  return { p, c };
}
const tramoDe = (p, id) => {
  const k = canos(p, derivados).find((x) => x.claves.includes(id));
  return k && k.tramos[k.claves.indexOf(id)];
};

test('la llave se conecta con el centro de su habitación, no con el más cercano', () => {
  const { p } = proyecto();
  const t = tramoDe(p, 'llaveB');
  assert.ok(t, 'debe existir el caño de la llave');
  assert.deepEqual([Math.round(t[0].x), Math.round(t[0].y)], [590, 280]); // sale de la luz de B
  assert.deepEqual([Math.round(t.at(-1).x), Math.round(t.at(-1).y)], [320, 100]); // llega a la llave
});

test('sin datos de ambientes se mantiene el criterio anterior (centro más cercano)', () => {
  const { p } = proyecto();
  const k = canos(p).find((x) => x.claves.includes('llaveB'));
  const t = k.tramos[k.claves.indexOf('llaveB')];
  assert.deepEqual([Math.round(t[0].x), Math.round(t[0].y)], [150, 150]);
});

test('una llave sobre el muro pertenece a la habitación que tiene al lado', () => {
  const llave = { id: 'x', x: 296, y: 100 }; // 4 cm fuera de A, sobre el muro medianero
  assert.equal(ambienteDe(llave, derivados, 45).id, 'A');
  assert.equal(ambienteDe({ x: 1000, y: 1000 }, derivados), null);
  assert.deepEqual(lucesDeLlave({ x: 320, y: 100 }, [{ id: 'luzA', x: 150, y: 150 }, { id: 'luzB', x: 590, y: 280 }], derivados).map((z) => z.id), ['luzB']);
});

test('si la habitación no tiene centro de su circuito, la llave no se conecta y se avisa', () => {
  const { p } = proyecto();
  p.puntos = p.puntos.filter((q) => q.id !== 'luzB');
  assert.equal(tramoDe(p, 'llaveB'), undefined);
  const r = revisarProyecto(p, derivados);
  const texto = JSON.stringify(r);
  assert.match(texto, /no comanda ninguna luz/);
});

test('el enlace a SED indica qué luces comanda cada llave (las de su habitación)', () => {
  const { p } = proyecto();
  const d = descriptorSED(p, derivados);
  const llave = d.circuitos.flatMap((c) => c.puntos).find((q) => q.id === 'llaveB');
  assert.deepEqual(llave.comanda, ['luzB']);
});
