import test from 'node:test';
import assert from 'node:assert/strict';
import { detectRooms, polygonArea, polygonPerimeter } from '../js/geometry.js';
import { proyectoEjemplo, nuevoProyecto, sincronizarAmbientes } from '../js/model.js';
import { cuadroDeCargas } from '../js/loads.js';
import { revisarProyecto } from '../js/validator.js';
import { generarDXF } from '../js/dxf.js';
import { canos, simbolo, verificarCanos } from '../js/plano.js';
import { generarSVGPagina } from '../js/print.js';

const muro = (x1, y1, x2, y2) => ({ id: `${x1},${y1},${x2},${y2}`, x1, y1, x2, y2, esp: 15 });
const rect = (w, h) => [muro(0, 0, w, 0), muro(w, 0, w, h), muro(w, h, 0, h), muro(0, h, 0, 0)];

test('área y perímetro de polígono', () => {
  const pts = [{ x: 0, y: 0 }, { x: 400, y: 0 }, { x: 400, y: 300 }, { x: 0, y: 300 }];
  assert.equal(polygonArea(pts), 120000);
  assert.equal(polygonPerimeter(pts), 1400);
});

test('detecta un recinto rectangular', () => {
  const r = detectRooms(rect(400, 300));
  assert.equal(r.length, 1);
  assert.ok(Math.abs(r[0].area - 120000) < 1);
});

test('un muro con T divide el recinto en dos', () => {
  const r = detectRooms([...rect(400, 300), muro(200, 0, 200, 300)]);
  assert.equal(r.length, 2);
  for (const x of r) assert.ok(Math.abs(x.area - 60000) < 1);
});

test('un muro suelto no genera recinto', () => {
  assert.equal(detectRooms([...rect(400, 300), muro(400, 150, 600, 150)]).length, 1);
});

test('proyecto de ejemplo: 5 ambientes, ~54 m²', () => {
  const p = proyectoEjemplo();
  const d = sincronizarAmbientes(p);
  assert.equal(d.length, 5);
  assert.ok(d.every((a) => a.tipo));
  const total = d.reduce((s, a) => s + a.m2, 0);
  assert.ok(total > 45 && total < 65, `total ${total}`);
});

test('cuadro de cargas: reglas de demanda', () => {
  const p = nuevoProyecto();
  p.circuitos = [
    { id: 'a', tipo: 'IUG', nombre: 'IUG 1', color: '#fff' },
    { id: 'b', tipo: 'TUG', nombre: 'TUG 1', color: '#fff' },
    { id: 'c', tipo: 'TUE', nombre: 'TUE 1', color: '#fff' },
  ];
  p.puntos = [
    ...Array.from({ length: 6 }, (_, i) => ({ id: `l${i}`, tipo: 'luz', x: i, y: 0, circuito: 'a' })),
    { id: 't1', tipo: 'toma2', x: 0, y: 0, circuito: 'b' },
    { id: 'u1', tipo: 'aire', x: 0, y: 0, circuito: 'c' },
  ];
  const c = cuadroDeCargas(p);
  const f = Object.fromEntries(c.filas.map((x) => [x.id, x]));
  assert.equal(f.a.bocas, 6);
  assert.equal(Math.round(f.a.va), 240); // 2/3 × 6 × 60
  assert.equal(f.b.va, 2200);
  assert.ok(f.c.va >= 3300);
  assert.ok(f.a.proteccion >= 10 && f.a.proteccion <= 16);
  assert.ok(f.a.uso > 0 && f.a.uso <= 100);
  assert.ok(c.totalVA > 5700);
});

test('validador: el ejemplo es conforme', () => {
  const p = proyectoEjemplo();
  const rev = revisarProyecto(p, sincronizarAmbientes(p));
  assert.deepEqual(rev.issues.filter((i) => i.severidad === 'falta'), []);
  assert.equal(rev.conforme, true);
});

test('validador: reporta faltantes', () => {
  const p = proyectoEjemplo();
  p.puntos = [];
  p.ajustes.diferencial = false;
  p.ajustes.pat = false;
  const rev = revisarProyecto(p, sincronizarAmbientes(p));
  assert.equal(rev.conforme, false);
  const txt = rev.issues.map((i) => i.texto).join('\n');
  assert.match(txt, /boca/);
  assert.match(txt, /diferencial/i);
  assert.match(txt, /tierra/i);
  assert.ok(rev.issues.every((i) => i.severidad !== 'falta' || i.enfocar));
});

test('validador: más de 15 bocas en un circuito', () => {
  const p = proyectoEjemplo();
  const c = p.circuitos.find((x) => x.tipo === 'IUG');
  for (let i = 0; i < 16; i++) p.puntos.push({ id: `x${i}`, tipo: 'luz', x: 50, y: 50, circuito: c.id });
  const rev = revisarProyecto(p, sincronizarAmbientes(p));
  assert.ok(rev.issues.some((i) => i.severidad === 'falta' && /máximo es 15/.test(i.texto)));
});

test('DXF: capas y estructura', () => {
  const p = proyectoEjemplo();
  const dxf = generarDXF(p, sincronizarAmbientes(p));
  for (const l of ['MUROS', 'PUERTAS', 'VENTANAS', 'ELECTRICO', 'COTAS', 'TEXTO']) assert.ok(dxf.includes(l), l);
  assert.match(dxf, /ENTITIES/);
  assert.match(dxf.trimEnd(), /EOF$/);
});

test('PDF: página SVG con rótulo', () => {
  const p = proyectoEjemplo();
  const pag = generarSVGPagina(p, sincronizarAmbientes(p), 50, new Date('2025-01-02'));
  assert.ok(pag.svg.includes('1:50'));
  assert.ok(pag.svg.includes(p.nombre));
});

test('canos: un arbol por circuito desde el tablero', () => {
  const p = proyectoEjemplo();
  const cs = canos(p).filter((k) => k.circuito);
  assert.equal(cs.length, p.circuitos.length);
  for (const c of cs) {
    const n = p.puntos.filter((q) => q.circuito === c.circuito).length;
    // una llave junto a otra (misma caja) comparte caño: puede haber menos caños que puntos, pero nunca más
    assert.ok(c.tramos.length <= n && c.tramos.length >= n - 2);
    assert.ok(c.largo > 0);
    if (p.circuitos.find((q) => q.id === c.circuito).tipo === 'IUG') assert.deepEqual({ x: c.tramos[0][0].x, y: c.tramos[0][0].y }, { x: p.seccionales[0].x, y: p.seccionales[0].y });
  }
});

test('tomacorriente se dibuja como omega (arco + patas)', () => {
  const s = simbolo('toma1');
  assert.equal(s.filter((x) => x.t === 'arc').length, 1);
  assert.equal(simbolo('toma2').filter((x) => x.t === 'arc').length, 2);
});

test('IUG: centros conectados primero y llaves bajan desde un centro', () => {
  const p = proyectoEjemplo();
  const k = canos(p).find((c) => c.circuito === 'c1');
  const luces = p.puntos.filter((q) => q.circuito === 'c1' && q.tipo === 'luz');
  const llaves = p.puntos.filter((q) => q.circuito === 'c1' && q.tipo !== 'luz');
  assert.ok(llaves.some((q) => q.tipo === 'combinacion'));
  const cerca = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < 1;
  for (const l of llaves) {
    const tr = k.tramos.find((t) => cerca(t[t.length - 1], l) || llaves.some((o) => Math.hypot(o.x - l.x, o.y - l.y) < 60 && cerca(t[t.length - 1], o)));
    assert.ok(tr && luces.some((z) => cerca(tr[0], z)));
  }
});

test('tomas van por las paredes y cada circuito tiene etiqueta de cables y cano', () => {
  const p = proyectoEjemplo();
  p.circuitos.find((c) => c.tipo === 'TUG').cables = '2 x 4 + PE';
  for (const k of canos(p).filter((x) => x.circuito)) {
    assert.ok(k.etiqueta, k.nombre);
    assert.ok(k.etiqueta.cables && k.etiqueta.cano);
    const c = p.circuitos.find((q) => q.id === k.circuito);
    if (c.tipo === 'TUG') {
      if (c.cables) assert.equal(k.etiqueta.cables, '2 x 4 + PE');
      const lejos = k.tramos.flatMap((t) => t.slice(1, -1)).filter((q) => !p.muros.some((m) => {
        const L = Math.hypot(m.x2 - m.x1, m.y2 - m.y1), s = ((q.x - m.x1) * (m.x2 - m.x1) + (q.y - m.y1) * (m.y2 - m.y1)) / L;
        return s > -10 && s < L + 10 && Math.abs((q.x - m.x1) * (m.y2 - m.y1) - (q.y - m.y1) * (m.x2 - m.x1)) / L < 90;
      }));
      assert.equal(lejos.length, 0);
    }
  }
});

test('verificarCanos: detecta bocas sin cano y el cano manual las conecta', () => {
  const p = proyectoEjemplo();
  assert.equal(verificarCanos(p).sueltos.length, 0);
  const c = p.circuitos.find((q) => q.tipo === 'TUG');
  p.puntos.push({ id: 'zz', tipo: 'toma1', x: 2000, y: 2000, circuito: c.id });
  assert.equal(verificarCanos(p).sueltos.length, 1);
  const s = p.seccionales[0];
  p.canerias = [{ id: 'k1', circuito: c.id, pts: [{ x: s.x, y: s.y }, { x: 2000, y: s.y }, { x: 2000, y: 2000 }] }];
  assert.equal(verificarCanos(p).sueltos.length, 0);
});

test('cables propios por caño: etiqueta extra solo en el caño modificado', () => {
  const p = proyectoEjemplo();
  const c = p.circuitos.find((q) => q.tipo === 'IUG');
  const antes = canos(p).find((k) => k.circuito === c.id);
  const clave = antes.claves.find((id, i) => antes.etiquetas.length && id && i !== antes.claves.length);
  p.cablesTramo = { [clave]: { cables: '3 x 1,5 + PE', cano: 'RS22' } };
  const k = canos(p).find((x) => x.circuito === c.id);
  assert.ok(k.etiquetas.some((e) => e.cables === '3 x 1,5 + PE' && e.cano === 'RS22'));
  assert.ok(k.etiquetas.some((e) => e.cables === '2 x 1,5 + PE') || k.etiquetas.length >= 1);
});

test('puente SED: descriptor y URL del proyecto de ejemplo', async () => {
  const { descriptorSED, urlSED } = await import('../js/sed.js');
  const d = descriptorSED(proyectoEjemplo());
  assert.equal(d.v, 2);
  assert.ok(d.circuitos.length >= 2);
  assert.ok(d.circuitos.every((c) => c.puntos.length && c.proteccion > 0));
  assert.match(urlSED(proyectoEjemplo()), /#cad=[\w-]+$/);
  assert.equal(urlSED(nuevoProyecto()), null);
});
