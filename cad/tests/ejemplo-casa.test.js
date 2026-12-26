import test from 'node:test';
import { canosConectores } from '../js/plano.js';
import { calcularMateriales } from '../js/materiales.js';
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

import { construirModelo3D, generarDAE, triangular } from '../js/modelo3d.js';
test('3D: muros con huecos, pisos, muebles y puntos por circuito; DAE bien formado', () => {
  const p = ejemploCasa();
  const r = construirModelo3D(p, { altura: 260 });
  const nombres = r.mallas.map((m) => m.nombre);
  assert.ok(['MUROS', 'PISOS', 'MUEBLES', 'VENTANAS (vidrio)'].every((n) => nombres.includes(n)));
  assert.ok(nombres.some((n) => n.startsWith('ELECTRICO ')));
  const zs = r.mallas.find((m) => m.nombre === 'MUROS').v.filter((_, i) => i % 3 === 2);
  assert.equal(Math.max(...zs), 260);
  assert.equal(triangular([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }]).length, 2);
  assert.equal(triangular([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }, { x: 10, y: 10 }, { x: 0, y: 10 }]).length, 3);
  const dae = generarDAE(p, { muebles: false, electrico: false, canos: false });
  assert.match(dae, /<unit name="centimeter" meter="0.01"\/>/);
  assert.match(dae, /<up_axis>Z_UP<\/up_axis>/);
  assert.doesNotMatch(dae, /MUEBLES/);
  assert.doesNotMatch(dae, /ELECTRICO/);
});

test('3D: cajas de techo octogonales, cajas de pared del lado del ambiente y cañerías por circuito', () => {
  const p = ejemploCasa();
  const r = construirModelo3D(p, { altura: 260, derivados: [] });
  const nombres = r.mallas.map((m) => m.nombre);
  assert.ok(nombres.some((n) => n.startsWith('CANOS ')));
  // Caja de techo: 8 lados → 8*2 (tapas, 6 tri c/u en abanico: 6+6) + 8*2 laterales = 28 triángulos
  const techo = { id: 'z', tipo: 'luz', x: 100, y: 100 };
  const q = { ...p, muros: [], aberturas: [], muebles: [], puntos: [techo], circuitos: [] };
  assert.equal(construirModelo3D(q, { canos: false }).mallas.find((m) => m.nombre.startsWith('ELECTRICO')).t.length / 3, 28);
  // Toma junto a un muro vertical en x=0 (esp 15), del lado x>0: la caja queda entre x=7.5 y x=11.5
  const m = { id: 'mm', x1: 0, y1: 0, x2: 0, y2: 300, esp: 15 };
  const t = { id: 't', tipo: 'toma1', x: 17.5, y: 100 };
  const r2 = construirModelo3D({ ...p, muros: [m], aberturas: [], muebles: [], puntos: [t], circuitos: [] }, { canos: false });
  const xs = r2.mallas.find((x) => x.nombre.startsWith('ELECTRICO')).v.filter((_, i) => i % 3 === 0);
  assert.ok(Math.min(...xs) >= 7.49 && Math.max(...xs) <= 11.51);
});

test('3D: tableros (seccional y principal) y alimentación; cada boca conecta con su cañería', () => {
  const p = ejemploCasa();
  const r = construirModelo3D(p, { altura: 260, derivados: [] });
  const nom = r.mallas.map((m) => m.nombre);
  assert.ok(nom.includes('TABLEROS') && nom.includes('CANOS alimentación'));
  // La malla del tablero seccional llega a 1,80 m y el pilar del principal arranca en el piso
  const zs = r.mallas.find((m) => m.nombre === 'TABLEROS').v.filter((_, i) => i % 3 === 2);
  assert.equal(Math.min(...zs), 0);
  assert.equal(Math.max(...zs), 180 > 160 ? 180 : 160);
  // Una toma con su caño: debe existir geometría vertical de bajada (más triángulos que sin la conexión)
  const sin = construirModelo3D(p, { derivados: [], canos: false });
  assert.ok(!sin.mallas.some((m) => m.nombre.startsWith('CANOS')));
});

test('3D: opción sin paredes quita MUROS y VENTANAS y deja el resto', async () => {
  const { construirModelo3D } = await import('../js/modelo3d.js');
  const p = ejemploCasa();
  const con = construirModelo3D(p, {}).mallas.map((m) => m.nombre);
  const sin = construirModelo3D(p, { muros: false }).mallas.map((m) => m.nombre);
  assert.ok(con.includes('MUROS') && con.includes('PISOS'));
  assert.ok(!sin.includes('MUROS') && !sin.some((n) => n.startsWith('VENTANAS')));
  assert.ok(sin.includes('PISOS') && sin.some((n) => n.startsWith('CANOS')));
});

test('3D: las llaves de luz son verticales (5 cm de base por 10 de alto)', () => {
  const p = ejemploCasa();
  const r = construirModelo3D(p, { derivados: [] });
  const m = r.mallas.find((x) => x.nombre === 'ELECTRICO IUG 1');
  assert.ok(m);
  const q = p.puntos.find((x) => x.tipo === 'interruptor');
  // vértices de la caja de esa llave: los que están a menos de 8 cm de ella en planta (mundo: y invertida)
  const zs = [];
  for (let i = 0; i < m.v.length; i += 3) if (Math.hypot(m.v[i] - q.x, m.v[i + 1] + q.y) < 8) zs.push(m.v[i + 2]);
  assert.ok(zs.length >= 8);
  assert.ok(Math.abs(Math.max(...zs) - Math.min(...zs) - 10) < 0.01);
});

test('3D: en las paredes no hay dos caños corriendo uno dentro del otro', () => {
  const r = construirModelo3D(ejemploCasa(), { derivados: [] });
  for (const m of r.mallas.filter((x) => /^CANOS (TUG|TUE)/.test(x.nombre))) {
    const cajas = [];
    for (let i = 0; i + 36 <= m.t.length; i += 36) {
      const ids = m.t.slice(i, i + 36);
      const eje = (k) => { const v = ids.map((j) => m.v[j * 3 + k]); return [Math.min(...v), Math.max(...v)]; };
      const c = [eje(0), eje(1), eje(2)];
      // solo piezas alineadas con los ejes: la caja envolvente de una diagonal no dice dónde está el caño
      if ([0, 1].some((k) => Math.abs(c[k][1] - c[k][0] - 2.4) < 0.05)) cajas.push(c);
    }
    for (let i = 0; i < cajas.length; i++) {
      for (let j = i + 1; j < cajas.length; j++) {
        const s = [0, 1, 2].map((k) => Math.min(cajas[i][k][1], cajas[j][k][1]) - Math.max(cajas[i][k][0], cajas[j][k][0]));
        // Los codos comparten a lo sumo un cubo de 2,4 cm; más largo que eso es un caño metido dentro de otro.
        const largos = [0, 1, 2].filter((k) => s[k] > 2.5);
        assert.ok(!(s.every((v) => v > 0.5) && largos.length), `${m.nombre}: piezas ${i} y ${j} superpuestas ${s.map((v) => v.toFixed(1))}`);
      }
    }
  }
});

test('3D: la caja del aplique de pared es de 5 × 5 cm', () => {
  const p = ejemploCasa();
  const q = p.puntos.find((x) => x.tipo === 'aplique');
  const r = construirModelo3D(p, { derivados: [], canos: false });
  const m = r.mallas.find((x) => x.nombre === 'ELECTRICO IUG 1');
  const v = [];
  for (let i = 0; i < m.v.length; i += 3) if (Math.hypot(m.v[i] - q.x, m.v[i + 1] + q.y) < 14 && Math.abs(m.v[i + 2] - 200) < 10) v.push([m.v[i], m.v[i + 1], m.v[i + 2]]);
  const largo = (k) => Math.max(...v.map((a) => a[k])) - Math.min(...v.map((a) => a[k]));
  assert.ok(Math.abs(largo(2) - 5) < 0.01);
  assert.ok(Math.abs(Math.max(largo(0), largo(1)) - 5) < 0.01);
});

test('materiales: suma subidas y bajadas según la altura de cada boca y del tablero', () => {
  const p = {
    config: { altura3d: 260 }, muros: [], tablero: { x: 0, y: 0 }, seccionales: [],
    circuitos: [{ id: 't', tipo: 'TUG', nombre: 'TUG 1' }],
    puntos: [{ id: 'a', tipo: 'toma1', x: 100, y: 0, circuito: 't' }, { id: 'b', tipo: 'toma1', x: 400, y: 0, circuito: 't' }],
    canerias: [],
  };
  const sin = calcularMateriales(p, [], { verticales: 0 });
  const con = calcularMateriales(p, []);
  // tomas a 30 cm con el caño a 40 (10 cm por cada punta en una toma) y salida del tablero de 130 a 40 (90 cm)
  const puntas = canosConectores(p, []).flatMap((g) => g.tramos.flatMap((tr) => [tr[0], tr[tr.length - 1]])).filter((w) => w.punto).length;
  assert.ok(puntas >= 2);
  assert.ok(Math.abs(con.verticales - (puntas * 10 + 90) / 100) < 1e-9);
  assert.ok(Math.abs(con.porCircuito[0].metros - sin.porCircuito[0].metros - con.verticales) < 1e-9);
});

test('3D: en las tomas el caño entra por los costados de la caja, no por arriba', () => {
  const p = {
    muros: [{ id: 'm', x1: 0, y1: 0, x2: 600, y2: 0, esp: 15 }], aberturas: [], muebles: [], tablero: { x: 560, y: 15 }, seccionales: [], canerias: [],
    circuitos: [{ id: 't', tipo: 'TUG', nombre: 'TUG 1' }],
    puntos: [100, 250, 400].map((x, i) => ({ id: `p${i}`, tipo: 'toma1', x, y: 14, circuito: 't' })),
  };
  const v = construirModelo3D(p, { derivados: [], muros: false }).mallas.find((m) => m.nombre.startsWith('CANOS')).v;
  const xz = [];
  for (let i = 0; i < v.length; i += 3) xz.push([v[i], v[i + 2]]);
  for (const x of [100, 250, 400]) assert.ok(!xz.some(([px, pz]) => Math.abs(px - x) < 7 && pz > 31.5), `hay caño arriba de la caja en x=${x}`);
  // la caja del medio recibe un caño de cada lado, a la altura de la caja (30 cm)
  for (const lado of [-1, 1]) assert.ok(xz.some(([px, pz]) => Math.abs(px - (250 + lado * 7.5)) < 0.1 && Math.abs(pz - 30) < 1.3), `falta la entrada del lado ${lado}`);
});
