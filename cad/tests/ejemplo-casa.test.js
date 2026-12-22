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

import { simbolo } from '../js/plano.js';
import { TIPOS_PUNTO, ES_LUZ } from '../js/rules.js';

test('ventilador de techo: es una boca de iluminación con símbolo propio (tres aspas)', () => {
  assert.ok(TIPOS_PUNTO.ventilador.boca);
  assert.equal(TIPOS_PUNTO.ventilador.circuito, 'IUG');
  assert.ok(ES_LUZ.has('ventilador'));
  assert.ok(ES_LUZ.has('ventiladorluz') && TIPOS_PUNTO.ventiladorluz.va > TIPOS_PUNTO.ventilador.va);
  assert.ok(simbolo('ventiladorluz').some((pr) => pr.t === 'circle' && pr.r > 4));
  assert.ok(simbolo('ventilador').filter((pr) => pr.t === 'line').length >= 54);
});

test('TUG: arco abierto (omega); TUE: con la mitad pintada', () => {
  assert.ok(simbolo('toma1').some((pr) => pr.t === 'arc'));
  assert.ok(!simbolo('toma1').some((pr) => pr.t === 'poly'));
  assert.ok(simbolo('aire').some((pr) => pr.t === 'poly'));
  assert.ok(simbolo('cocina').some((pr) => pr.t === 'poly'));
});

test('extractor de aire: boca de iluminación de 80 VA con símbolo propio (ventilador dentro de un círculo)', () => {
  assert.equal(TIPOS_PUNTO.extractor.va, 80);
  assert.ok(TIPOS_PUNTO.extractor.boca);
  assert.ok(simbolo('extractor').some((pr) => pr.t === 'circle' && pr.r >= 10));
});

import { descriptorSED } from '../js/sed.js';
test('el descriptor para SED lleva el DPS cuando el esquema del tablero lo incluye', () => {
  const p = ejemploCasa();
  assert.ok(descriptorSED(p, []).dps);
  p.config = { ...(p.config || {}), dps: false };
  assert.equal(descriptorSED(p, []).dps, undefined);
});

import { TIPOS_CIRCUITO } from '../js/rules.js';

test('771: circuitos ACU (carga única) y OCE (otras cargas), con calibre a cargo del proyectista', () => {
  assert.equal(TIPOS_CIRCUITO.ACU.maxBocas, 1);
  assert.ok(TIPOS_CIRCUITO.OCE.maxBocas > 100);
  const p = ejemploCasa();
  p.circuitos.push({ id: 'cACU', tipo: 'ACU', nombre: 'ACU 1', color: '#0ff' }, { id: 'cOCE', tipo: 'OCE', nombre: 'OCE 1', color: '#f0f' });
  p.puntos.push({ id: 'pA', tipo: 'cargaunica', x: 10, y: 10, circuito: 'cACU', nombre: 'Bomba de agua', va: 3000 },
    { id: 'pO1', tipo: 'cargaespecifica', x: 30, y: 10, circuito: 'cOCE', va: 800 }, { id: 'pO2', tipo: 'cargaespecifica', x: 50, y: 10, circuito: 'cOCE', va: 900 });
  const f = cuadroDeCargas(p).filas;
  const a = f.find((x) => x.id === 'cACU'), o = f.find((x) => x.id === 'cOCE');
  assert.equal(a.va, 3000); // sin el mínimo de 3300 VA de los TUE
  assert.equal(o.va, 1700);
  assert.ok(a.proteccion >= 16 && o.proteccion >= 10);
  const rev = revisarProyecto(p, [{ id: 'A', tipo: 'dormitorio', poly: [{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 300, y: 300 }, { x: 0, y: 300 }], m2: 9 }]).issues;
  assert.ok(rev.some((i) => /ACU/.test(i.texto) && /proyectista/.test(i.texto)));
});

test('771: el descriptor para SED incluye las cargas ACU/OCE con su nombre y potencia', () => {
  const p = ejemploCasa();
  p.circuitos.push({ id: 'cACU', tipo: 'ACU', nombre: 'ACU 1', color: '#0ff' });
  p.puntos.push({ id: 'pA', tipo: 'cargaunica', x: 10, y: 10, circuito: 'cACU', nombre: 'Bomba de agua', va: 3000 });
  const c = descriptorSED(p, []).circuitos.find((x) => x.id === 'cACU');
  assert.equal(c.puntos[0].va, 3000);
  assert.equal(c.puntos[0].nombre, 'Bomba de agua');
});

import { armarSugerencia, CORREO_SUGERENCIAS } from '../js/sugerencia.js';
test('sugerencias: arma el correo para tecnica3mdp con asunto, mensaje y datos opcionales', () => {
  const s = armarSugerencia({ tipo: 'Error', mensaje: 'No abre el ejemplo', de: 'Ana', datos: true, version: '1.4.10', pestana: 'CAD' });
  assert.equal(CORREO_SUGERENCIAS, 'tecnica3mdp@gmail.com');
  assert.ok(s.mailto.startsWith('mailto:tecnica3mdp@gmail.com?subject='));
  assert.ok(s.gmail.includes('to=tecnica3mdp%40gmail.com'));
  assert.match(decodeURIComponent(s.mailto), /No abre el ejemplo/);
  assert.match(s.cuerpo, /Versión: 1\.4\.10/);
  assert.doesNotMatch(armarSugerencia({ mensaje: 'x' }).cuerpo, /Versión/);
});
