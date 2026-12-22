import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pestanaDesdeHash, direccionSED } from '../shell-lib.js';
import { listarArchivos } from '../scripts/precache.mjs';

const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

test('las pestañas se eligen por la dirección (#sed / #cad)', () => {
  assert.equal(pestanaDesdeHash('#sed'), 'sed');
  assert.equal(pestanaDesdeHash('#SED'), 'sed');
  assert.equal(pestanaDesdeHash('#edt'), 'edt');
  assert.equal(pestanaDesdeHash('#cad'), 'cad');
  assert.equal(pestanaDesdeHash(''), 'cad');
  assert.equal(pestanaDesdeHash('#otra-cosa'), 'cad');
});

test('el mensaje del CAD solo se acepta si es del tipo esperado y trae un proyecto válido', () => {
  assert.equal(direccionSED({ tipo: 'abrir-sed', hash: '#cad=abc_DEF-123' }), 'sed/index.html#cad=abc_DEF-123');
  assert.equal(direccionSED({ tipo: 'otra', hash: '#cad=abc' }), null);
  assert.equal(direccionSED({ tipo: 'abrir-sed', hash: '#cad=<script>' }), null);
  assert.equal(direccionSED({ tipo: 'abrir-sed', hash: 'https://malo.example/#cad=abc' }), null);
  assert.equal(direccionSED({ tipo: 'abrir-sed', hash: '#otro=abc' }), null);
  assert.equal(direccionSED(null), null);
});

test('sw.js precachea exactamente los archivos del sitio (si falla: node scripts/precache.mjs)', () => {
  const sw = fs.readFileSync(path.join(raiz, 'sw.js'), 'utf8');
  const lista = JSON.parse(/const PRECACHE = (\[[\s\S]*?\]);/.exec(sw)[1]).filter((x) => x !== './');
  assert.deepEqual(lista.sort(), listarArchivos().sort());
});

test('los archivos que carga la página y el manifest existen', () => {
  const html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
  for (const m of html.matchAll(/(?:src|href)="([^"#]+)"/g)) {
    if (/^(https?:|data:)/.test(m[1])) continue;
    assert.ok(fs.existsSync(path.join(raiz, m[1])), `falta ${m[1]}`);
  }
  const mf = JSON.parse(fs.readFileSync(path.join(raiz, 'manifest.json'), 'utf8'));
  for (const i of mf.icons) assert.ok(fs.existsSync(path.join(raiz, i.src)), `falta ${i.src}`);
  assert.ok(fs.existsSync(path.join(raiz, 'cad/index.html')) && fs.existsSync(path.join(raiz, 'sed/index.html')));
});

test('el CAD, dentro del sitio, avisa al contenedor en lugar de abrir otra ventana', () => {
  const app = fs.readFileSync(path.join(raiz, 'cad/js/app.js'), 'utf8');
  assert.match(app, /window\.parent\.postMessage\(\{ tipo: 'abrir-sed'/);
  assert.doesNotMatch(fs.readFileSync(path.join(raiz, 'cad/index.html'), 'utf8'), /serviceWorker/);
});

test('el contenedor pide el proyecto al CAD al entrar a SED y el CAD responde con su hash', async () => {
  const { readFileSync } = await import('node:fs');
  const shell = readFileSync(new URL('../shell.js', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../cad/js/app.js', import.meta.url), 'utf8');
  assert.match(shell, /tipo: 'pedir-sed'/);
  assert.match(app, /tipo !== 'pedir-sed'/);
  assert.match(app, /auto: true/);
});
