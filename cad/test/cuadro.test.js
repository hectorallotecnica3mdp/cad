import test from 'node:test';
import assert from 'node:assert/strict';
import { proyectoEjemplo } from '../js/model.js';
import { cuadroDeCargas } from '../js/loads.js';
import { dimensionarCircuito } from '../js/rules.js';

test('sin config el resultado usa los valores por defecto', () => {
  const c = cuadroDeCargas(proyectoEjemplo());
  assert.equal(c.config.tensionMono, 220);
  assert.equal(c.filas.every((f) => !f.manualProt && !f.manualSec), true);
});

test('térmica elegida a mano: se respeta y se avisa si no alcanza o supera el máximo', () => {
  const p = proyectoEjemplo();
  const base = cuadroDeCargas(p).filas[0];
  p.circuitos[0].proteccion = 63;
  const f = cuadroDeCargas(p).filas[0];
  assert.equal(f.proteccion, 63); assert.equal(f.manualProt, true); assert.equal(f.superaMax, true);
  const d = dimensionarCircuito('TUG', 18, 10);
  assert.equal(d.subdimensionada, true);
  assert.equal(base.manualProt, false);
});

test('sistema mono/trifásico y reparto de fases', () => {
  const p = proyectoEjemplo();
  p.config = { sistema: 'mono' };
  assert.equal(cuadroDeCargas(p).trifasico, false);
  p.config = { sistema: 'tri' };
  const c = cuadroDeCargas(p);
  assert.equal(c.trifasico, true);
  assert.equal(c.fases.length, 3);
  assert.ok(c.filas.every((f) => ['R', 'S', 'T'].includes(f.fase)));
  const suma = c.fases.reduce((s, f) => s + f.va, 0);
  assert.ok(Math.abs(suma - c.demandaVA) < 1e-6);
  p.circuitos[0].fase = 'T';
  assert.equal(cuadroDeCargas(p).filas[0].fase, 'T');
});

test('parámetros y valores manuales del general y el diferencial', () => {
  const p = proyectoEjemplo();
  p.config = { vaTUG: 3000, general: 63, diferencial: 63, simultaneidad: 1 };
  const c = cuadroDeCargas(p);
  assert.equal(c.general, 63); assert.equal(c.generalManual, true);
  assert.equal(c.diferencial, 63); assert.equal(c.coef, 1);
  assert.equal(c.filas.find((f) => f.tipo === 'TUG').va, 3000);
});

test('el enlace a SED lleva el sistema, el general, el diferencial y la fase de cada circuito', async () => {
  const { descriptorSED, urlSED } = await import('../js/sed.js');
  const p = proyectoEjemplo();
  p.config = { sistema: 'tri' };
  const d = descriptorSED(p);
  assert.equal(d.v, 2); assert.equal(d.sistema, 'tri');
  assert.ok(d.general > 0 && d.diferencial >= d.general);
  assert.ok(d.circuitos.length > 0 && d.circuitos.every((c) => ['R', 'S', 'T'].includes(c.fase)));
  p.config = { sistema: 'mono' };
  const m = descriptorSED(p);
  assert.equal(m.sistema, 'mono'); assert.ok(m.circuitos.every((c) => c.fase === undefined));
  assert.ok(urlSED(p).includes('#cad='));
});
