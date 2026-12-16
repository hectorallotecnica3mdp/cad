import test from 'node:test';
import assert from 'node:assert/strict';
import { Modelo, proyectoEjemplo, validarProyecto } from '../js/model.js';
import { revisarProyecto } from '../js/validator.js';

const cargar = () => { const m = new Modelo(null); m.reemplazar(proyectoEjemplo()); return m; };
const avisoBano = (m) => revisarProyecto(m.p, m.derivados).issues.find((i) => /volúmenes de ducha/.test(i.texto));

test('el aviso del baño se puede marcar como «ya revisado» y vuelve a pendiente al cambiar las tomas', () => {
  const m = cargar();
  const a = avisoBano(m);
  assert.ok(a, 'el ejemplo tiene baño');
  assert.match(a.clave, /^bano:/);
  assert.equal(a.revisado, false);

  m.p.revisados = { [a.clave]: true };
  assert.equal(avisoBano(m).revisado, true);

  // si se agrega, quita o mueve una toma del baño, hay que volver a revisar
  const bano = m.derivados.find((d) => d.tipo === 'bano');
  const c = bano.poly.reduce((s, q) => ({ x: s.x + q.x / bano.poly.length, y: s.y + q.y / bano.poly.length }), { x: 0, y: 0 });
  m.p.puntos.push({ id: 'tomaNueva', tipo: 'toma1', x: c.x, y: c.y, circuito: m.p.circuitos.find((x) => x.tipo === 'TUG').id });
  const b = avisoBano(m);
  assert.notEqual(b.clave, a.clave);
  assert.equal(b.revisado, false);
  m.p.revisados = { [b.clave]: true };
  m.p.puntos.find((q) => q.id === 'tomaNueva').x += 30;
  assert.equal(avisoBano(m).revisado, false);
});

test('marcar como revisado no cambia los faltantes ni la conformidad', () => {
  const m = cargar();
  const antes = revisarProyecto(m.p, m.derivados);
  m.p.revisados = { [avisoBano(m).clave]: true };
  const despues = revisarProyecto(m.p, m.derivados);
  assert.equal(despues.conforme, antes.conforme);
  assert.equal(despues.issues.filter((i) => i.severidad === 'falta').length, antes.issues.filter((i) => i.severidad === 'falta').length);
});

test('lo revisado se guarda con el proyecto y se limpia al cargar', () => {
  const m = cargar();
  const clave = avisoBano(m).clave;
  m.p.revisados = { [clave]: true };
  const vuelta = validarProyecto(JSON.parse(JSON.stringify(m.p)));
  assert.deepEqual(vuelta.revisados, { [clave]: true });
  assert.deepEqual(validarProyecto({ ...m.p, revisados: { a: false, b: 'sí', c: true } }).revisados, { c: true });
  assert.deepEqual(validarProyecto({ ...m.p, revisados: 'basura' }).revisados, {});
});
