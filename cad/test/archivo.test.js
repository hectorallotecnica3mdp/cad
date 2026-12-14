import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizarExtension, nombreConExtension, extensionPreferida, recordarExtension, EXTENSIONES } from '../js/archivo.js';

const almacen = () => { const d = new Map(); return { getItem: (k) => (d.has(k) ? d.get(k) : null), setItem: (k, v) => d.set(k, String(v)) }; };

test('la extensión se normaliza (.hec por defecto)', () => {
  assert.equal(normalizarExtension('.HEC'), '.hec');
  assert.equal(normalizarExtension('hec'), '.hec');
  assert.equal(normalizarExtension('..proy '), '.proy');
  assert.equal(normalizarExtension(''), '.hec');
  assert.equal(normalizarExtension('!!'), '.hec');
  assert.equal(normalizarExtension('abcdefghijkl'), '.abcdefgh');
});

test('el nombre del archivo lleva la extensión elegida y se limpia', () => {
  assert.equal(nombreConExtension('Departamento de ejemplo', '.hec'), 'Departamento_de_ejemplo.hec');
  assert.equal(nombreConExtension('casa.json', '.hec'), 'casa.hec');
  assert.equal(nombreConExtension('a/b:c*?', 'cad'), 'abc.cad');
  assert.equal(nombreConExtension('', '.hec'), 'proyecto.hec');
});

test('la extensión elegida se recuerda', () => {
  const a = almacen();
  assert.equal(extensionPreferida(a), '.hec');
  recordarExtension('.JSON', a);
  assert.equal(extensionPreferida(a), '.json');
  recordarExtension('xx yy', a);
  assert.equal(extensionPreferida(a), '.xxyy');
  assert.ok(EXTENSIONES.some((e) => e.valor === '.hec'));
});
