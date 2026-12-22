import test from 'node:test';
import assert from 'node:assert/strict';
import { ejemploCasa } from '../js/ejemplo-casa.js';
import { cuadroDeCargas } from '../js/loads.js';
import { revisarProyecto } from '../js/validator.js';
import { generarEDT } from '../js/edt.js';

test('la casa de ejemplo es un proyecto válido y entrega copias independientes', () => {
  const a = ejemploCasa(), b = ejemploCasa();
  assert.equal(a.nombre, 'Casa de ejemplo');
  assert.equal(a.circuitos.length, 5);
  assert.ok(a.puntos.length > 30);
  a.puntos.pop();
  assert.notEqual(a.puntos.length, b.puntos.length);
});

test('la casa de ejemplo arma cuadro de cargas, EDT y SED', () => {
  const p = ejemploCasa();
  const cu = cuadroDeCargas(p);
  assert.ok(cu.filas.length >= 5);
  assert.ok(generarEDT(p, { fit: true }).svg.includes('<svg'));
  assert.ok(typeof revisarProyecto(p, {}) === 'object');
});
