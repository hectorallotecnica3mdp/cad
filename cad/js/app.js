// Aplicación: interacción, herramientas, diálogos y exportaciones.
import { Modelo, proyectoEjemplo, nuevoProyecto, uid } from './model.js';
import { ejemploCasa } from './ejemplo-casa.js';
import { dist, wallLength, nearestWall, projectOnSegment, bbox, TOL } from './geometry.js';
import { dirMuro, ESPESOR, simbolo, arcoSVG, cableadoCircuito, cableadoAlimentacion, puntosCurvaCano, numerosDePuntos } from './plano.js';
import { CATALOGO_MUEBLES, mueblePorId } from './muebles.js';
import { dibujar, elementoEn, aMundo } from './render.js';
import {
  TIPOS_AMBIENTE, nombreAmbiente, TIPOS_PUNTO, PARAMETROS_DEFECTO, parametros, TIPOS_CANO, CATALOGO_CANOS, TIPOS_CABLES, CABLEADO_DEFECTO, COLORES_CIRCUITO, TIPOS_CIRCUITO, CARGAS_ESPECIFICAS, GRADOS, ES_LUZ, ES_LLAVE } from './rules.js';
import { cuadroDeCargas } from './loads.js';
import { revisarProyecto } from './validator.js';
import { generarDXF } from './dxf.js';
import { urlSED } from './sed.js';
import { CSV_REFERENCIA, FECHA_REFERENCIA } from './precios-referencia.js';
import { calcularMateriales, htmlMateriales, aCSV } from './materiales.js';
import { manoDeObra, htmlManoDeObra, csvManoDeObra } from './manodeobra.js';
import { htmlDocumento, CAMPOS_INSTALADOR, CAMPOS_CLIENTE } from './documento.js';
import { leerListaPrecios, renglonesDelComputo, armarPresupuesto, htmlPresupuesto, csvPresupuesto, combinarListas, nuevoArticulo, csvLista, leerPrecio, urlBusquedaPrecio, pesos, cantidadPara } from './presupuesto.js';
import { montarCinta } from './cinta.js';
import { montarEDT } from './edt-ui.js';
import { generarEDT } from './edt.js';
import { armarSugerencia } from './sugerencia.js';
import { generarDAE, construirModelo3D, ALTURA_MURO } from './modelo3d.js';
import { EXTENSIONES, normalizarExtension, nombreConExtension, extensionPreferida, recordarExtension, guardarComo, guardarEn, abrirArchivo } from './archivo.js';
import { ESCALAS, escalaSugerida, ajusteEscala, generarSVGPagina, htmlCuadroCargas } from './print.js';
import { caidasDeTension } from './caida.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const r1 = (n) => (Math.round(n * 10) / 10).toString().replace('.', ',');
const r2 = (n) => Math.round(n * 100) / 100;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const modelo = new Modelo(window.localStorage);
let cinta = null; // barra superior (se crea al final)
const cv = $('#cv');
const ctx = cv.getContext('2d');

const S = {
  tool: 'sel',
  view: { x: -100, y: -100, z: 0.8 },
  sel: null,
  start: null, ultimoFin: null, inicioAhora: false,
  preview: null, cursor: null, dir: { x: 1, y: 0 }, orto: true,
  elecKind: 'luz', circSel: {}, canoTrazo: [],
  resalte: null,
  choques: null, // lugares donde se pisan los caños, marcados en el plano
  pointers: new Map(), pinch: null, drag: null, espacio: false,
  pedirClasificar: false, ambEdit: null, ambTipo: null,
  paletaOculta: false,
  W: 0, H: 0, dirty: true,
};

// ---------- utilidades ----------
let toastT;
function toast(msg) {
  const t = $('#toast');
  (document.querySelector('dialog[open]') || document.body).appendChild(t); // si no, queda tapado por la ventana
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600);
}
const pedir = () => { S.dirty = true; };
const P = () => modelo.p;
const tolPx = (e) => (e && e.pointerType === 'touch' ? 20 : 11);

function descargar(nombre, contenido, mime) {
  const blob = new Blob([contenido], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
const nombreArchivo = () => (P().nombre || 'proyecto').replace(/[^\w\-áéíóúñÁÉÍÓÚÑ ]+/g, '').trim().replace(/\s+/g, '_') || 'proyecto';

// ---------- vista ----------
function resize() {
  const r = cv.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  S.W = r.width; S.H = r.height;
  cv.width = Math.max(1, Math.round(r.width * dpr));
  cv.height = Math.max(1, Math.round(r.height * dpr));
  pedir();
}
function encuadrar(caja) {
  let b = caja;
  if (!b) {
    const pts = [];
    for (const m of P().muros) pts.push({ x: m.x1, y: m.y1 }, { x: m.x2, y: m.y2 });
    for (const q of P().puntos) pts.push({ x: q.x, y: q.y });
    for (const mu of P().muebles || []) pts.push({ x: mu.x - mu.ancho / 2, y: mu.y - mu.alto / 2 }, { x: mu.x + mu.ancho / 2, y: mu.y + mu.alto / 2 });
    b = pts.length ? bbox(pts) : { x1: 0, y1: 0, x2: 900, y2: 600, w: 900, h: 600 };
  }
  const pad = 36;
  const z = clamp(Math.min((S.W - pad * 2) / Math.max(b.w, 50), (S.H - pad * 2) / Math.max(b.h, 50)), 0.05, 6);
  S.view.z = z;
  S.view.x = (b.x1 + b.x2) / 2 - S.W / z / 2;
  S.view.y = (b.y1 + b.y2) / 2 - S.H / z / 2;
  pedir();
}
function zoomEn(sx, sy, factor) {
  const v = S.view;
  const w = aMundo(v, sx, sy);
  v.z = clamp(v.z * factor, 0.05, 8);
  v.x = w.x - sx / v.z; v.y = w.y - sy / v.z;
  pedir();
}
const centroVista = () => aMundo(S.view, S.W / 2, S.H / 2);

// ---------- snap ----------
const paso = () => P().paso || 10;
const gridSnap = (q, s = paso()) => ({ x: r2(Math.round(q.x / s) * s), y: r2(Math.round(q.y / s) * s) });

function nodoCercano(q, tolCm) {
  let best = null;
  for (const m of P().muros) {
    for (const n of [{ x: m.x1, y: m.y1 }, { x: m.x2, y: m.y2 }]) {
      const d = dist(q, n);
      if (d <= tolCm && (!best || d < best.d)) best = { ...n, d };
    }
  }
  return best;
}
function snapMuro(q, inicio, tolCm) {
  const n = nodoCercano(q, tolCm);
  if (n) return { x: n.x, y: n.y };
  if (inicio && S.orto) {
    const dx = q.x - inicio.x, dy = q.y - inicio.y;
    const g = paso();
    if (Math.abs(dx) >= Math.abs(dy)) return { x: r2(inicio.x + Math.round(dx / g) * g), y: inicio.y };
    return { x: inicio.x, y: r2(inicio.y + Math.round(dy / g) * g) };
  }
  return gridSnap(q);
}
const ADOSADOS = new Set(['interruptor', 'combinacion', 'toma1', 'toma2', 'aire', 'cocina']); // el ventilador, como el centro de luz, va en el techo
function ubicarPunto(q, tipo, tolCm) {
  if (ADOSADOS.has(tipo)) {
    const h = nearestWall(q, P().muros, Math.max(45, tolCm));
    if (h) {
      const { n } = dirMuro(h.wall);
      const lado = (q.x - h.x) * n.x + (q.y - h.y) * n.y >= 0 ? 1 : -1;
      const off = (h.wall.esp || ESPESOR) / 2 + 10;
      return { x: r2(h.x + n.x * lado * off), y: r2(h.y + n.y * lado * off) };
    }
  }
  return gridSnap(q, 5);
}

// ---------- muebles ----------
function colocarMueble(q) {
  const idTipo = $('#selMueble').value;
  const def = mueblePorId(idTipo);
  const pos = gridSnap(q, 5);
  let id;
  modelo.mutar((p) => {
    id = uid(p, 'mu');
    p.capas = { ...(p.capas || {}), muebles: true };
    (p.muebles = p.muebles || []).push({
      id, tipo: def.id, x: pos.x, y: pos.y,
      ancho: def.ancho, alto: def.alto, rot: 0,
    });
  });
  S.sel = { tipo: 'mueble', id };
  renderProps();
}

// ---------- operaciones del modelo ----------
function commitMuro(a, b) {
  if (dist(a, b) < 5) return false;
  const previos = [];
  for (const m of P().muros) previos.push({ x: m.x1, y: m.y1 }, { x: m.x2, y: m.y2 });
  const cierra = previos.some((n) => dist(n, b) <= TOL) ||
    P().muros.some((m) => { const pr = projectOnSegment(b, { x: m.x1, y: m.y1 }, { x: m.x2, y: m.y2 }); return pr.d <= TOL; });
  modelo.mutar((p) => p.muros.push({ id: uid(p, 'm'), x1: r2(a.x), y1: r2(a.y), x2: r2(b.x), y2: r2(b.y), esp: ESPESOR }));
  S.pedirClasificar = true;
  S.ultimoFin = b;
  if (cierra) { S.start = null; S.preview = null; } else { S.start = b; }
  S.inicioAhora = false;
  pedirClasificarSiHay();
  return true;
}

function setLargoMuro(id, L) {
  if (!(L > 0)) return;
  modelo.mutar((p) => {
    const m = p.muros.find((q) => q.id === id);
    if (!m) return;
    const { u } = dirMuro(m);
    const nx = r2(m.x1 + u.x * L), ny = r2(m.y1 + u.y * L);
    const ox = m.x2, oy = m.y2;
    for (const o of p.muros) {
      if (o === m) continue;
      if (dist({ x: o.x1, y: o.y1 }, { x: ox, y: oy }) <= TOL) { o.x1 = nx; o.y1 = ny; }
      if (dist({ x: o.x2, y: o.y2 }, { x: ox, y: oy }) <= TOL) { o.x2 = nx; o.y2 = ny; }
    }
    m.x2 = nx; m.y2 = ny;
    for (const ab of p.aberturas.filter((a) => a.muro === id)) {
      if (ab.ancho > L) ab.ancho = Math.max(30, Math.floor(L * 0.8));
      ab.pos = clamp(ab.pos, ab.ancho / 2, L - ab.ancho / 2);
    }
  });
  S.pedirClasificar = true;
  pedirClasificarSiHay();
}

function borrar(sel) {
  if (!sel) return;
  modelo.mutar((p) => {
    if (sel.tipo === 'muro') {
      p.muros = p.muros.filter((m) => m.id !== sel.id);
      p.aberturas = p.aberturas.filter((a) => a.muro !== sel.id);
    } else if (sel.tipo === 'abertura') p.aberturas = p.aberturas.filter((a) => a.id !== sel.id);
    else if (sel.tipo === 'punto') p.puntos = p.puntos.filter((q) => q.id !== sel.id);
    else if (sel.tipo === 'mueble') p.muebles = (p.muebles || []).filter((m) => m.id !== sel.id);
    else if (sel.tipo === 'tablero') delete p.tablero;
    else if (sel.tipo === 'seccional') p.seccionales = (p.seccionales || []).filter((s) => s.id !== sel.id);
    else if (sel.tipo === 'caneria') p.canerias = (p.canerias || []).filter((m) => m.id !== sel.id);
    else if (sel.tipo === 'cota') p.cotas = (p.cotas || []).filter((c) => c.id !== sel.id);
  });
  if (S.sel && S.sel.id === sel.id) S.sel = null;
  renderProps();
}

function circuitosDe(tipo) { return P().circuitos.filter((c) => c.tipo === tipo); }
function crearCircuito(p, tipo) {
  const n = p.circuitos.filter((c) => c.tipo === tipo).length + 1;
  const c = { id: uid(p, 'c'), tipo, nombre: `${tipo} ${n}`, color: COLORES_CIRCUITO[p.circuitos.length % COLORES_CIRCUITO.length] };
  p.circuitos.push(c);
  return c;
}

function colocarPunto(q, tolCm) {
  const tipo = S.elecKind;
  if (tipo === 'seccional') {
    const pos = gridSnap(q, 5);
    let id;
    modelo.mutar((p) => { id = uid(p, 's'); (p.seccionales = p.seccionales || []).push({ id, x: pos.x, y: pos.y, rot: 0 }); });
    S.sel = { tipo: 'seccional', id };
    renderProps();
    return;
  }
  if (tipo === 'tablero') {
    const pos = gridSnap(q, 5);
    modelo.mutar((p) => { p.tablero = { x: pos.x, y: pos.y }; });
    S.sel = { tipo: 'tablero', id: 'tablero' };
    renderProps();
    return;
  }
  const tc = TIPOS_PUNTO[tipo].circuito;
  const pos = ubicarPunto(q, tipo, tolCm);
  let nuevoId = null, rotNueva = null;
  if (ES_LLAVE.has(tipo)) {
    // Llaves en el mismo punto (hasta 3): comparten el círculo y cada una abre su palanca en abanico (0°, −45°, −90°), como en el símbolo normalizado.
    const cerca = P().puntos.filter((x) => ES_LLAVE.has(x.tipo) && Math.hypot(x.x - pos.x, x.y - pos.y) < 12);
    if (cerca.length >= 3) { toast('Ya hay 3 llaves en ese punto'); return; }
    if (cerca.length) {
      pos.x = cerca[0].x; pos.y = cerca[0].y;
      rotNueva = (((cerca[0].rot || 0) - 45 * cerca.length) % 360 + 360) % 360;
      toast(`Llave ${cerca.length + 1} de 3 en el mismo punto: abre su palanca en abanico`);
    }
  }
  modelo.mutar((p) => {
    let cid = S.circSel[tc];
    if (cid === '__nuevo' || (!cid && (tc === 'TUE' || tc === 'ACU')) || (tc === 'ACU' && p.puntos.some((x) => x.circuito === cid))) cid = crearCircuito(p, tc).id; // ACU: una sola carga por circuito
    else if (!p.circuitos.some((c) => c.id === cid && c.tipo === tc)) {
      cid = (p.circuitos.find((c) => c.tipo === tc) || crearCircuito(p, tc)).id;
    }
    const pt = { id: uid(p, 'p'), tipo, x: pos.x, y: pos.y, circuito: cid };
    if (TIPOS_PUNTO[tipo].va && (tc === 'TUE' || tc === 'ACU' || tc === 'OCE')) pt.va = TIPOS_PUNTO[tipo].va;
    if (rotNueva != null) pt.rot = rotNueva;
    p.puntos.push(pt);
    nuevoId = pt.id;
  });
  S.sel = { tipo: 'punto', id: nuevoId };
  renderProps(); actualizarPaleta();
}

function colocarAbertura(q, tipo, tolCm) {
  const ancho = clamp(parseFloat($('#anchoNuevo').value) || 80, 30, 400);
  const h = nearestWall(q, P().muros, tolCm);
  if (!h) { toast('Tocá sobre un muro'); return; }
  const m = h.wall;
  const L = wallLength(m);
  if (L < ancho + 10) { toast('El muro es más corto que el ancho elegido'); return; }
  const pos = clamp(Math.round((h.t * L) / 5) * 5, ancho / 2, L - ancho / 2);
  const choca = P().aberturas.some((o) => o.muro === m.id && Math.abs(o.pos - pos) < (o.ancho + ancho) / 2);
  if (choca) { toast('Se superpone con otra abertura'); return; }
  const { n } = dirMuro(m);
  const giro = (q.x - h.x) * n.x + (q.y - h.y) * n.y >= 0 ? 1 : -1;
  let id;
  modelo.mutar((p) => { id = uid(p, 'o'); p.aberturas.push({ id, muro: m.id, pos, ancho, tipo, giro, ...(tipo === 'puerta' && $('#tipoPuerta').value === 'corrediza' ? { corrediza: true } : {}) }); });
  S.sel = { tipo: 'abertura', id };
  renderProps();
}

// ---------- ambientes ----------
function pedirClasificarSiHay() {
  if (!S.pedirClasificar) return;
  const pend = modelo.derivados.find((a) => !a.tipo && !a.omitido);
  if (pend) { S.pedirClasificar = false; abrirAmbiente(pend.id); }
}
function abrirAmbiente(id) {
  const a = modelo.derivados.find((x) => x.id === id);
  if (!a) return;
  S.ambEdit = id; S.ambTipo = a.tipo;
  $('#ambMedidas').textContent = `Superficie ${r1(a.m2)} m² · perímetro ${r1(a.perimetro / 100)} m`;
  $('#ambNombre').value = a.nombre || '';
  $('#ambTipos').innerHTML = TIPOS_AMBIENTE.map((t) => `<button class="btn${t.id === a.tipo ? ' on' : ''}" data-tipo="${t.id}" aria-pressed="${t.id === a.tipo}">${t.nombre}</button>`).join('');
  cerrarDialogos();
  $('#dlgAmbiente').showModal();
}
function nombreSugerido(tipo, idActual) {
  const base = nombreAmbiente(tipo);
  const otros = modelo.derivados.filter((a) => a.tipo === tipo && a.id !== idActual).length;
  return otros ? `${base} ${otros + 1}` : base;
}
$('#ambTipos').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tipo]');
  if (!b) return;
  const prev = S.ambTipo;
  S.ambTipo = b.dataset.tipo;
  $$('#ambTipos button').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
  const nom = $('#ambNombre').value.trim();
  if (!nom || (prev && nom === nombreSugerido(prev, S.ambEdit))) $('#ambNombre').value = nombreSugerido(S.ambTipo, S.ambEdit);
});
$('#ambGuardar').addEventListener('click', () => {
  if (!S.ambTipo) { toast('Elegí qué pieza es'); return; }
  const nombre = $('#ambNombre').value.trim() || nombreSugerido(S.ambTipo, S.ambEdit);
  modelo.mutar((p) => {
    const a = p.ambientes.find((x) => x.id === S.ambEdit);
    if (a) { a.tipo = S.ambTipo; a.nombre = nombre; a.omitido = false; }
  });
  $('#dlgAmbiente').close();
  S.pedirClasificar = true; pedirClasificarSiHay();
  renderProps();
});
$('#ambOmitir').addEventListener('click', () => {
  modelo.aplicar((p) => { const a = p.ambientes.find((x) => x.id === S.ambEdit); if (a) a.omitido = true; });
  $('#dlgAmbiente').close();
  S.pedirClasificar = true; pedirClasificarSiHay();
});

// ---------- herramientas ----------
const AYUDAS = {
  sel: 'Tocá un elemento para editarlo · arrastrá para mover la vista',
  muro: 'Tocá el plano para empezar un muro',
  puerta: 'Tocá un muro para colocar una puerta',
  ventana: 'Tocá un muro para colocar una ventana',
  elec: 'Elegí el punto y tocá el plano para colocarlo',
  mueble: 'Elegí el mueble y tocá el plano para colocarlo',
  borrar: 'Tocá un elemento para borrarlo',
  cota: 'Cota: tocá el primer punto y después el segundo (se pegan a puntos, muros y tablero)',
};
function setTool(t) {
  S.tool = t;
  if (t !== 'muro') { S.start = null; S.preview = null; }
  if (t !== 'cota') S.cotaIni = null;
  if (t !== 'sel' && t !== 'elec' && t !== 'puerta' && t !== 'ventana' && t !== 'mueble' && t !== 'cota') S.sel = null;
  $$('.tool[data-tool]').forEach((b) => {
    const on = b.dataset.tool === t;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
  $('#barraMuro').hidden = t !== 'muro';
  $('#barraAb').hidden = !(t === 'puerta' || t === 'ventana');
  $('#lblTipoPuerta').hidden = t !== 'puerta';
  $('#barraMueble').hidden = t !== 'mueble';
  if (t !== 'elec') S.paletaOculta = false;
  $('#paleta').hidden = t !== 'elec' || !!S.paletaOculta;
  if (t === 'puerta') $('#anchoNuevo').value = $('#anchoNuevo').dataset.p || 80;
  if (t === 'ventana') $('#anchoNuevo').value = $('#anchoNuevo').dataset.v || 100;
  if (t === 'elec') actualizarPaleta();
  actualizarHint(); renderProps(); resizeSoon(); pedir();
  if (cinta) cinta.actualizar();
}
$('#anchoNuevo').addEventListener('change', () => {
  $('#anchoNuevo').dataset[S.tool === 'ventana' ? 'v' : 'p'] = $('#anchoNuevo').value;
});
function actualizarHint() {
  let t = AYUDAS[S.tool];
  if (S.tool === 'muro' && S.start) t = 'Tocá el punto final · o escribí la medida y elegí dirección';
  $('#hint').textContent = t;
}
let resizeT;
function resizeSoon() { clearTimeout(resizeT); resizeT = setTimeout(resize, 30); }
function elegirHerramienta(t) {
  if (t === 'elec' && S.tool === 'elec') { S.paletaOculta = !S.paletaOculta; $('#paleta').hidden = S.paletaOculta; resizeSoon(); pedir(); return; }
  setTool(t);
}
$$('.tool[data-tool]').forEach((b) => b.addEventListener('click', () => {
  elegirHerramienta(b.dataset.tool);
}));

// Paleta eléctrica
function iconoSVG(tipo) {
  const f = (v) => r2(v);
  const body = simbolo(tipo).map((pr) => {
    if (pr.t === 'arc') return `<path d="${arcoSVG(pr)}"/>`;
    if (pr.t === 'line') return `<line x1="${f(pr.x1)}" y1="${f(pr.y1)}" x2="${f(pr.x2)}" y2="${f(pr.y2)}"/>`;
    if (pr.t === 'poly') return `<polygon points="${pr.pts.map(([x, y]) => `${x},${y}`).join(' ')}" fill="currentColor"/>`;
    if (pr.t === 'circle') return `<circle cx="${f(pr.x)}" cy="${f(pr.y)}" r="${f(pr.r)}"/>`;
    return `<text x="0" y="3" font-size="8" text-anchor="middle" fill="currentColor" stroke="none">${pr.s}</text>`;
  }).join('');
  return `<svg viewBox="-22 -22 44 44" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">${body}</svg>`;
}
function claveCirc() { return S.elecKind === 'cano' ? 'CANO' : (S.elecKind === 'tablero' || S.elecKind === 'seccional') ? 'IUG' : TIPOS_PUNTO[S.elecKind].circuito; }
// Paleta de símbolos eléctricos ordenada por grupos (cada uno con su título y botones del mismo tamaño).
const GRUPOS_PALETA = [
  ['Iluminación', ['luz', 'aplique']],
  ['Ventilación', ['ventilador', 'ventiladorluz', 'extractor']],
  ['Comando', ['interruptor', 'combinacion']],
  ['Tomas', ['toma1', 'toma2']],
  ['Artefactos', ['aire', 'cocina']],
  ['Circuitos específicos', ['cargaunica', 'cargaespecifica']],
  ['Tablero', ['tablero', 'seccional']],
  ['Canalización', ['cano']],
];
const ETIQUETA_PALETA = {
  luz: 'Boca de luz', aplique: 'Aplique', ventilador: 'Ventilador', ventiladorluz: 'Vent. con luz', extractor: 'Extractor', interruptor: 'Llave simple', combinacion: 'Combinación',
  toma1: 'Toma simple', toma2: 'Toma doble', cargaunica: 'Carga única', cargaespecifica: 'Carga OCE', aire: 'Aire acond.', cocina: 'Cocina',
  tablero: 'Principal', seccional: 'Seccional', cano: 'Caño',
};
const NOMBRE_COMPLETO = { cargaunica: 'Carga única de conexión fija (ACU)', cargaespecifica: 'Otra carga específica (OCE)', aplique: 'Aplique de pared', combinacion: 'Llave de combinación', aire: 'Aire acondicionado', cocina: 'Cocina / horno', tablero: 'Tablero principal', seccional: 'Tablero seccional' };
const ICONO_CANO = '<svg viewBox="-22 -22 44 44" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="M-16 12 C -6 12, -4 -12, 16 -12"/></svg>';
function actualizarPaleta() {
  const boton = (k) => `<button class="pbtn${k === S.elecKind ? ' on' : ''}" data-k="${k}" aria-pressed="${k === S.elecKind}" title="${esc(NOMBRE_COMPLETO[k] || ETIQUETA_PALETA[k] || (TIPOS_PUNTO[k] && TIPOS_PUNTO[k].nombre) || k)}">${k === 'cano' ? ICONO_CANO : iconoSVG(k)}<span>${esc(ETIQUETA_PALETA[k] || (TIPOS_PUNTO[k] && TIPOS_PUNTO[k].nombre) || k)}</span></button>`;
  const conocidos = new Set(GRUPOS_PALETA.flatMap(([, ks]) => ks));
  const otros = Object.keys(TIPOS_PUNTO).filter((k) => !conocidos.has(k)); // tipos nuevos: no se pierden
  const grupos = otros.length ? [...GRUPOS_PALETA.slice(0, -1), ['Otros', otros], GRUPOS_PALETA.at(-1)] : GRUPOS_PALETA;
  $('#paletaBtns').innerHTML = grupos.map(([titulo, ks]) =>
    `<div class="pgrupo${ks.length === 1 ? ' sola' : ''}" role="group" aria-label="${titulo}"><div class="pgt">${titulo}</div><div class="pgb">${ks.map(boton).join('')}</div></div>`).join('');
  const tc = claveCirc();
  $('#btnTerminarCano').hidden = S.elecKind !== 'cano';
  if (S.elecKind !== 'cano') S.canoTrazo = [];
  const lista = tc === 'CANO' ? P().circuitos : circuitosDe(tc);
  let val = S.circSel[tc];
  if ((tc === 'TUE' || tc === 'ACU') && !val) val = '__nuevo';
  if (tc === 'CANO' && (!val || val === '__nuevo')) val = lista[0] ? lista[0].id : '';
  if (!val || (val !== '__nuevo' && !lista.some((c) => c.id === val))) val = lista[0] ? lista[0].id : '__nuevo';
  S.circSel[tc] = val;
  $('#selCircuito').innerHTML = lista.map((c) => `<option value="${c.id}">${esc(c.nombre)}</option>`).join('') +
    (tc === 'CANO' ? '' : `<option value="__nuevo">+ Nuevo circuito ${tc}</option>`);
  $('#selCircuito').value = val;
}
$('#paletaBtns').addEventListener('click', (e) => {
  const b = e.target.closest('.pbtn');
  if (!b) return;
  S.elecKind = b.dataset.k; actualizarPaleta();
});
$('#selCircuito').addEventListener('change', (e) => {
  S.circSel[claveCirc()] = e.target.value;
});
$('#btnCircuitos').addEventListener('click', () => abrirCircuitos());

// Capas
function abrirCapas() {
  $$('#dlgCapas input[data-capa]').forEach((inp) => {
    inp.checked = P().capas[inp.dataset.capa] !== false;
  });
  cerrarDialogos();
  $('#dlgCapas').showModal();
}
$('#btnCapas').addEventListener('click', abrirCapas);
$('#dlgCapas').addEventListener('change', (e) => {
  const inp = e.target.closest('input[data-capa]');
  if (!inp) return;
  modelo.mutar((p) => { p.capas = p.capas || {}; p.capas[inp.dataset.capa] = inp.checked; });
  pedir();
});

// Barra de muro
$('#btnOrto').addEventListener('click', (e) => {
  S.orto = !S.orto;
  e.currentTarget.classList.toggle('on', S.orto);
  e.currentTarget.setAttribute('aria-pressed', String(S.orto));
});
$('#btnTerminar').addEventListener('click', terminarCadena);
$('#btnTerminarCano').addEventListener('click', () => terminarCano());

function terminarCano() {
  const pts = S.canoTrazo || [];
  S.canoTrazo = [];
  const cid = S.circSel.CANO;
  const enPunto = (q) => [...P().puntos, ...(P().seccionales || []), ...(P().tablero ? [P().tablero] : [])].some((z) => dist(z, q) < 0.5);
  if (pts.length >= 2 && cid && !(enPunto(pts[0]) || enPunto(pts[pts.length - 1]))) {
    toast('El caño debe empezar o terminar en una boca, toma o tablero. Empezá o terminá sobre un punto.');
    pedir(); return;
  }
  if (pts.length >= 2 && cid) {
    let id;
    modelo.mutar((p) => { id = uid(p, 'k'); (p.canerias = p.canerias || []).push({ id, circuito: cid, pts }); });
    S.sel = { tipo: 'caneria', id }; renderProps(); toast('Caño agregado');
  }
  pedir();
}
// Cota libre: se pega a puntos eléctricos, tableros, esquinas de muros o la grilla.
function puntoCota(w, tol) {
  const p = P();
  const cand = [...p.puntos, ...(p.seccionales || []), ...(p.tablero ? [p.tablero] : [])];
  let m = null;
  for (const q of cand) { const d = dist(q, w); if (d <= Math.max(tol, 12) && (!m || d < m.d)) m = { x: q.x, y: q.y, d }; }
  if (m) return { x: m.x, y: m.y };
  const n = nodoCercano(w, Math.max(tol, 12));
  if (n) return { x: n.x, y: n.y };
  return gridSnap(w, 5);
}
function cotaClick(w, tol) {
  const q = puntoCota(w, tol);
  if (!S.cotaIni) { S.cotaIni = q; S.cursor = q; toast('Ahora tocá el segundo punto'); return; }
  if (dist(S.cotaIni, q) < 1) { toast('Elegí otro punto'); return; }
  let id;
  const a = S.cotaIni;
  modelo.mutar((p) => { id = uid(p, 'c'); (p.cotas = p.cotas || []).push({ id, a: { x: a.x, y: a.y }, b: { x: q.x, y: q.y }, off: 30 }); });
  S.cotaIni = null; S.sel = { tipo: 'cota', id };
  renderProps(); toast('Cota agregada · «Elegir» para voltearla de lado o borrarla');
}
function puntoCano(w, tol) {
  const p = P();
  const cand = [...p.puntos, ...(p.seccionales || []), ...(p.tablero ? [p.tablero] : [])];
  let m = null;
  for (const q of cand) { const d = dist(q, w); if (d <= Math.max(tol, 14) && (!m || d < m.d)) m = { x: q.x, y: q.y, d }; }
  const r = m || gridSnap(w, 5);
  return { x: r.x, y: r.y };
}
function terminarCadena() { S.start = null; S.preview = null; actualizarHint(); pedir(); }
const DIRS = { l: { x: -1, y: 0 }, r: { x: 1, y: 0 }, u: { x: 0, y: -1 }, d: { x: 0, y: 1 } };
function leerLargo() { return parseFloat(String($('#largo').value).replace(',', '.')); }
function trazarLargo(dir) {
  const L = leerLargo();
  if (!(L > 0)) { toast('Escribí la medida en cm'); $('#largo').focus(); return; }
  if (!S.start) S.start = S.ultimoFin || gridSnap(centroVista());
  if (dir) S.dir = dir;
  const b = { x: r2(S.start.x + S.dir.x * L), y: r2(S.start.y + S.dir.y * L) };
  if (commitMuro(S.start, b)) { $('#largo').value = ''; }
  actualizarHint(); pedir();
}
$('#btnLargoOk').addEventListener('click', () => trazarLargo());
$$('.flechas button').forEach((b) => b.addEventListener('click', () => trazarLargo(DIRS[b.dataset.dir])));
$('#largo').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); trazarLargo(); } });
$('#largo').addEventListener('input', () => {
  const L = leerLargo();
  if (S.start && L > 0) { S.preview = { a: S.start, b: { x: S.start.x + S.dir.x * L, y: S.start.y + S.dir.y * L } }; pedir(); }
});

// ---------- entrada (puntero) ----------
const posCanvas = (e) => { const r = cv.getBoundingClientRect(); return { sx: e.clientX - r.left, sy: e.clientY - r.top }; };

cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('wheel', (e) => {
  e.preventDefault();
  const { sx, sy } = posCanvas(e);
  zoomEn(sx, sy, Math.pow(1.0018, -e.deltaY));
}, { passive: false });

cv.addEventListener('pointerdown', (e) => {
  cv.setPointerCapture(e.pointerId);
  const { sx, sy } = posCanvas(e);
  S.pointers.set(e.pointerId, { sx, sy });
  if (S.pointers.size === 2) {
    const [a, b] = [...S.pointers.values()];
    const cx = (a.sx + b.sx) / 2, cy = (a.sy + b.sy) / 2;
    S.pinch = { d0: Math.hypot(a.sx - b.sx, a.sy - b.sy) || 1, z0: S.view.z, w0: aMundo(S.view, cx, cy) };
    S.drag = null; S.down = null;
    return;
  }
  if (S.pointers.size > 2) return;
  const w = aMundo(S.view, sx, sy);
  S.down = { id: e.pointerId, sx, sy, w, moved: false, tol: tolPx(e) / S.view.z, pt: e.pointerType };
  const pan = e.button === 1 || e.button === 2 || S.espacio;
  if (pan) { S.drag = { tipo: 'pan', vx: S.view.x, vy: S.view.y }; return; }
  S.drag = null;
  const tol = S.down.tol;
  if (S.tool === 'sel' || S.tool === 'elec') {
    if (S.sel && (S.sel.tipo === 'tramo' || S.sel.tipo === 'caneria')) {
      // Punto medio del caño seleccionado: arrastrarlo para curvarlo.
      const mps = puntosCurvaCano(P(), modelo.derivados, S.sel.id);
      const k = mps ? mps.findIndex((m) => dist(w, m) <= tol * 1.3) : -1;
      if (k >= 0) { S.drag = { tipo: 'via', id: S.sel.id, i: k, par: mps.map((m) => ({ x: m.x, y: m.y })), empezo: false }; return; }
    }
    const hit = elementoEn(P(), modelo.derivados, w.x, w.y, tol);
    if (S.tool === 'sel' && hit && (hit.tipo === 'punto' || hit.tipo === 'abertura' || hit.tipo === 'tablero' || hit.tipo === 'seccional' || hit.tipo === 'mueble')) {
      S.sel = { tipo: hit.tipo, id: hit.id }; renderProps();
      S.drag = { tipo: hit.tipo, id: hit.id, empezo: false };
    } else if (S.tool === 'sel' && S.sel && S.sel.tipo === 'muro') {
      const m = P().muros.find((q) => q.id === S.sel.id);
      if (m) {
        const e1 = dist(w, { x: m.x1, y: m.y1 }), e2 = dist(w, { x: m.x2, y: m.y2 });
        if (Math.min(e1, e2) <= tol * 1.4) S.drag = { tipo: 'extremo', id: m.id, fin: e1 <= e2 ? 1 : 2, empezo: false };
      }
    }
    if (!S.drag && S.tool === 'sel') S.drag = { tipo: 'pan', vx: S.view.x, vy: S.view.y };
  } else if (S.tool === 'muro') {
    const q = snapMuro(w, S.start, tol);
    if (!S.start) { S.start = q; S.inicioAhora = true; }
    S.drag = { tipo: 'muro' };
    S.preview = { a: S.start, b: q }; S.cursor = q;
    actualizarHint();
  }
  pedir();
});

cv.addEventListener('pointermove', (e) => {
  const { sx, sy } = posCanvas(e);
  if (S.pointers.has(e.pointerId)) S.pointers.set(e.pointerId, { sx, sy });
  if (S.pinch && S.pointers.size >= 2) {
    const [a, b] = [...S.pointers.values()];
    const d = Math.hypot(a.sx - b.sx, a.sy - b.sy) || 1;
    const cx = (a.sx + b.sx) / 2, cy = (a.sy + b.sy) / 2;
    S.view.z = clamp(S.pinch.z0 * (d / S.pinch.d0), 0.05, 8);
    S.view.x = S.pinch.w0.x - cx / S.view.z; S.view.y = S.pinch.w0.y - cy / S.view.z;
    pedir(); return;
  }
  const w = aMundo(S.view, sx, sy);
  const tol = tolPx(e) / S.view.z;
  const dn = S.down;
  if (dn && dn.id === e.pointerId) {
    if (!dn.moved && Math.hypot(sx - dn.sx, sy - dn.sy) > (dn.pt === 'touch' ? 9 : 4)) dn.moved = true;
    const d = S.drag;
    if (d) {
      if (d.tipo === 'pan' && dn.moved) {
        S.view.x = d.vx - (sx - dn.sx) / S.view.z; S.view.y = d.vy - (sy - dn.sy) / S.view.z; pedir();
      } else if (d.tipo === 'via' && dn.moved) {
        if (!d.empezo) { modelo.checkpoint(); d.empezo = true; }
        const pos = gridSnap(w, 5);
        d.par[d.i] = { x: pos.x, y: pos.y };
        modelo.aplicar((p) => { p.viasTramo = { ...(p.viasTramo || {}), [d.id]: d.par.map((q) => ({ ...q })) }; });
      } else if (d.tipo === 'tablero' && dn.moved) {
        if (!d.empezo) { modelo.checkpoint(); d.empezo = true; }
        const pos = gridSnap(w, 5);
        modelo.aplicar((p) => { p.tablero = { ...p.tablero, x: pos.x, y: pos.y }; });
      } else if (d.tipo === 'seccional' && dn.moved) {
        if (!d.empezo) { modelo.checkpoint(); d.empezo = true; }
        const pos = gridSnap(w, 5);
        modelo.aplicar((p) => { const s = (p.seccionales || []).find((x) => x.id === d.id); if (s) { s.x = pos.x; s.y = pos.y; } });
      } else if (d.tipo === 'punto' && dn.moved) {
        const q = P().puntos.find((x) => x.id === d.id);
        if (q) {
          if (!d.empezo) { modelo.checkpoint(); d.empezo = true; }
          const pos = ubicarPunto(w, q.tipo, tol);
          modelo.aplicar((p) => { const t = p.puntos.find((x) => x.id === d.id); t.x = pos.x; t.y = pos.y; });
        }
      } else if (d.tipo === 'mueble' && dn.moved) {
        const mu = (P().muebles || []).find((x) => x.id === d.id);
        if (mu) {
          if (!d.empezo) { modelo.checkpoint(); d.empezo = true; }
          const pos = gridSnap(w, 5);
          modelo.aplicar((p) => { const t = (p.muebles || []).find((x) => x.id === d.id); if (t) { t.x = pos.x; t.y = pos.y; } });
        }
      } else if (d.tipo === 'abertura' && dn.moved) {
        const o = P().aberturas.find((x) => x.id === d.id);
        const m = o && P().muros.find((x) => x.id === o.muro);
        if (m) {
          if (!d.empezo) { modelo.checkpoint(); d.empezo = true; }
          const L = wallLength(m);
          const pr = projectOnSegment(w, { x: m.x1, y: m.y1 }, { x: m.x2, y: m.y2 });
          const pos = clamp(Math.round((pr.t * L) / 5) * 5, o.ancho / 2, L - o.ancho / 2);
          modelo.aplicar((p) => { p.aberturas.find((x) => x.id === d.id).pos = pos; });
        }
      } else if (d.tipo === 'extremo' && dn.moved) {
        if (!d.empezo) { modelo.checkpoint(); d.empezo = true; }
        const q = nodoCercano(w, tol) || gridSnap(w);
        modelo.aplicar((p) => {
          const m = p.muros.find((x) => x.id === d.id);
          const ox = d.fin === 1 ? m.x1 : m.x2, oy = d.fin === 1 ? m.y1 : m.y2;
          for (const o of p.muros) {
            if (dist({ x: o.x1, y: o.y1 }, { x: ox, y: oy }) <= TOL) { o.x1 = q.x; o.y1 = q.y; }
            if (dist({ x: o.x2, y: o.y2 }, { x: ox, y: oy }) <= TOL) { o.x2 = q.x; o.y2 = q.y; }
          }
        });
      } else if (d.tipo === 'muro') {
        actualizarPreviewMuro(w, tol);
      }
    }
  } else if (S.tool === 'muro') {
    actualizarPreviewMuro(w, tol);
  } else if (S.tool === 'sel' || S.tool === 'elec' || S.tool === 'borrar' || S.tool === 'mueble' || S.tool === 'cota') {
    if (S.tool === 'elec' && S.elecKind === 'cano') S.cursor = puntoCano(w, tol);
    if (S.tool === 'cota') S.cursor = puntoCota(w, tol);
    pedir();
  }
});

function actualizarPreviewMuro(w, tol) {
  const q = snapMuro(w, S.start, tol);
  S.cursor = q;
  if (S.start) {
    S.preview = { a: S.start, b: q };
    const L = dist(S.start, q);
    if (L > 1) S.dir = { x: (q.x - S.start.x) / L, y: (q.y - S.start.y) / L };
  }
  pedir();
}

function soltar(e) {
  const had = S.pointers.delete(e.pointerId);
  if (S.pinch && S.pointers.size < 2) { S.pinch = null; S.down = null; S.drag = null; return; }
  const dn = S.down;
  if (!had || !dn || dn.id !== e.pointerId) return;
  S.down = null;
  const d = S.drag; S.drag = null;
  const { sx, sy } = posCanvas(e);
  const w = aMundo(S.view, sx, sy);
  const tol = dn.tol;
  if (d && d.empezo) { pedir(); return; }
  if (d && d.tipo === 'pan' && dn.moved) { return; }
  if (S.tool === 'elec' && S.elecKind === 'cano') {
    if (dn.moved) return;
    const h = elementoEn(P(), modelo.derivados, w.x, w.y, tol);
    if (!S.canoTrazo.length && h && h.tipo === 'caneria') { S.sel = { tipo: 'caneria', id: h.id }; renderProps(); }
    else { S.canoTrazo.push(puntoCano(w, tol)); toast('Tocá otro punto · «Terminar caño» al final'); }
    pedir();
    return;
  }
  if (S.tool === 'muro') {
    if (!d) return;
    const fin = snapMuro(w, S.start, tol);
    if (S.inicioAhora) {
      if (dn.moved && dist(S.start, fin) >= 5) commitMuro(S.start, fin);
      else S.inicioAhora = false;
    } else if (S.start) {
      commitMuro(S.start, fin);
    }
    actualizarHint(); pedir();
    return;
  }
  if (dn.moved && S.tool !== 'sel') return;
  const hit = elementoEn(P(), modelo.derivados, w.x, w.y, tol, S.tool === 'borrar');
  if (S.tool === 'sel') {
    S.sel = hit ? { tipo: hit.tipo, id: hit.id } : null;
    renderProps();
  } else if (S.tool === 'puerta' || S.tool === 'ventana') {
    if (hit && hit.tipo === 'abertura') { S.sel = { tipo: 'abertura', id: hit.id }; renderProps(); }
    else colocarAbertura(w, S.tool, Math.max(tol * 1.5, 40));
  } else if (S.tool === 'elec') {
    // Con una llave elegida, tocar otra llave agrega una más en ese punto (hasta 3); con la herramienta Seleccionar se elige la existente.
    const hitLlave = hit && hit.tipo === 'punto' && ES_LLAVE.has(S.elecKind) && ES_LLAVE.has((P().puntos.find((x) => x.id === hit.id) || {}).tipo);
    if (hit && hit.tipo === 'punto' && !hitLlave) { S.sel = { tipo: 'punto', id: hit.id }; renderProps(); }
    else colocarPunto(w, tol);
  } else if (S.tool === 'mueble') {
    if (hit && hit.tipo === 'mueble') { S.sel = { tipo: 'mueble', id: hit.id }; renderProps(); }
    else colocarMueble(w);
  } else if (S.tool === 'cota') {
    cotaClick(w, tol);
  } else if (S.tool === 'borrar') {
    if (hit && hit.tipo !== 'ambiente') { borrar({ tipo: hit.tipo, id: hit.id }); toast('Borrado · podés deshacer'); }
  }
  pedir();
}
cv.addEventListener('pointerup', soltar);
cv.addEventListener('pointercancel', soltar);

// Teclado
document.addEventListener('keydown', (e) => {
  const enCampo = /INPUT|SELECT|TEXTAREA/.test(document.activeElement && document.activeElement.tagName);
  if ((e.ctrlKey || e.metaKey) && !e.altKey) {
    const kk = e.key.toLowerCase();
    if (kk === 's') { e.preventDefault(); if (e.shiftKey) abrirGuardarComo(); else guardar(); return; }
    if (kk === 'o') { e.preventDefault(); abrirProyecto(); return; }
    if (kk === 'n' && !enCampo) { e.preventDefault(); nuevoProyectoVacio(); return; }
  }
  if (e.key === 'Escape' && S.canoTrazo && S.canoTrazo.length) { S.canoTrazo = []; pedir(); return; }
  if (e.key === 'Enter' && S.tool === 'elec' && S.elecKind === 'cano' && !enCampo) { terminarCano(); return; }
  if (e.key === 'Escape') { if (S.start) terminarCadena(); else if (S.sel) { S.sel = null; renderProps(); pedir(); } return; }
  if (enCampo || document.querySelector('dialog[open]')) return;
  if (e.code === 'Space') { S.espacio = true; e.preventDefault(); return; }
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? modelo.rehacer() : modelo.deshacer(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); modelo.rehacer(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const mapa = { v: 'sel', m: 'muro', p: 'puerta', w: 'ventana', e: 'elec', b: 'borrar' };
  if (mapa[k]) setTool(mapa[k]);
  else if (k === 'delete' || k === 'backspace') { if (S.sel && S.sel.tipo !== 'ambiente' && S.sel.tipo !== 'tramo') borrar(S.sel); }
  else if (k === '+' || k === '=') zoomEn(S.W / 2, S.H / 2, 1.25);
  else if (k === '-') zoomEn(S.W / 2, S.H / 2, 0.8);
  else if (k === 'f') encuadrar();
  else if (k === 'r') {
    if (S.sel && ['punto', 'tablero', 'seccional', 'mueble'].includes(S.sel.tipo)) {
      modelo.mutar((p) => {
        const q = S.sel.tipo === 'tablero' ? p.tablero
          : S.sel.tipo === 'seccional' ? (p.seccionales || []).find((x) => x.id === S.sel.id)
          : S.sel.tipo === 'mueble' ? (p.muebles || []).find((x) => x.id === S.sel.id)
          : p.puntos.find((x) => x.id === S.sel.id);
        if (q) q.rot = ((q.rot || 0) + 45) % 360;
      });
      pedir();
    }
  }
  else if (k === 'enter' && S.tool === 'muro') $('#largo').focus();
});
document.addEventListener('keyup', (e) => { if (e.code === 'Space') S.espacio = false; });

$('#zIn').addEventListener('click', () => zoomEn(S.W / 2, S.H / 2, 1.3));
$('#zOut').addEventListener('click', () => zoomEn(S.W / 2, S.H / 2, 1 / 1.3));
$('#zFit').addEventListener('click', () => encuadrar());
$('#btnUndo').addEventListener('click', () => modelo.deshacer());
$('#btnRedo').addEventListener('click', () => modelo.rehacer());
$('#nombre').addEventListener('change', (e) => modelo.mutar((p) => { p.nombre = e.target.value.trim(); }));

// ---------- panel de propiedades ----------
const props = $('#props');
function renderProps() {
  const s = S.sel;
  const p = P();
  if (!s || S.tool === 'muro' || S.tool === 'borrar') { props.hidden = true; resizeSoon(); return; }
  let html = '';
  if (s.tipo === 'muro') {
    const m = p.muros.find((x) => x.id === s.id);
    if (!m) { S.sel = null; props.hidden = true; return; }
    html = `<div class="fila"><label>Largo del muro (cm)<input id="pLargo" type="number" inputmode="decimal" min="1" step="1" value="${r2(wallLength(m))}"></label>
      <button class="btn primario" data-p="largo">Aplicar</button><button class="btn peligro" data-p="borrar">Borrar</button></div>
      <p class="ayuda">Arrastrá los extremos amarillos para moverlos. El largo se aplica desde el punto de inicio.</p>`;
  } else if (s.tipo === 'abertura') {
    const o = p.aberturas.find((x) => x.id === s.id);
    if (!o) { S.sel = null; props.hidden = true; return; }
    html = `<div class="fila"><label>Ancho (cm)<input id="pAncho" type="number" inputmode="numeric" min="30" max="400" step="5" value="${o.ancho}"></label>
      <label>Posición (cm)<input id="pPos" type="number" inputmode="numeric" step="5" value="${r2(o.pos)}"></label></div>
      <div class="fila">${o.tipo === 'puerta' ? `<button class="btn" data-p="corrediza">${o.corrediza ? 'Pasar a puerta común' : 'Pasar a corrediza'}</button><button class="btn" data-p="giro">${o.corrediza ? 'Lado de la hoja' : 'Lado de apertura'}</button><button class="btn" data-p="espejo">${o.corrediza ? 'Invertir deslizamiento' : 'Bisagra opuesta'}</button>` : ''}
      <button class="btn peligro" data-p="borrar">Borrar</button></div>`;
  } else if (s.tipo === 'punto') {
    const q = p.puntos.find((x) => x.id === s.id);
    if (!q) { S.sel = null; props.hidden = true; return; }
    const t = TIPOS_PUNTO[q.tipo];
    const opts = circuitosDe(t.circuito).map((c) => `<option value="${c.id}"${c.id === q.circuito ? ' selected' : ''}>${esc(c.nombre)}</option>`).join('');
    html = `<div class="fila"><strong>${t.nombre}</strong>
      <label>Circuito<select id="pCirc">${opts}${q.circuito && opts.includes(`value="${q.circuito}"`) ? '' : '<option value="" selected>(sin circuito)</option>'}</select></label>
      ${(ES_LUZ.has(q.tipo) || ES_LLAVE.has(q.tipo)) ? `<label>N.º<input id="pNum" type="text" maxlength="3" autocomplete="off" style="max-width:84px" placeholder="${esc(numerosDePuntos(p, modelo.derivados).get(q.id) || 'auto')}" value="${esc(q.num || '')}"></label>` : ''}
      ${(t.circuito === 'ACU' || t.circuito === 'OCE') ? `<label>Carga<input id="pNombre" type="text" list="listaCargas" maxlength="28" placeholder="p. ej. Bomba de agua" value="${esc(q.nombre || '')}" style="max-width:170px"></label><datalist id="listaCargas">${CARGAS_ESPECIFICAS.map(([n]) => `<option value="${esc(n)}"></option>`).join('')}</datalist>` : ''}
      ${(t.circuito === 'TUE' || t.circuito === 'ACU' || t.circuito === 'OCE') ? `<label>Potencia (VA)<input id="pVA" type="number" inputmode="numeric" step="100" value="${q.va ?? t.va}"></label>` : ''}
      <button class="btn" data-p="rotar">Girar 45°</button>
      <button class="btn peligro" data-p="borrar">Borrar</button></div>`;
  } else if (s.tipo === 'cota') {
    const c = (p.cotas || []).find((x) => x.id === s.id);
    if (!c) { S.sel = null; props.hidden = true; return; }
    html = `<div class="fila"><strong>Cota</strong><span class="ayuda">${Math.round(Math.hypot(c.b.x - c.a.x, c.b.y - c.a.y))} cm</span>
      <label>Separación (cm)<input id="pCotaOff" type="number" inputmode="numeric" step="5" value="${Math.round(c.off ?? 30)}" style="max-width:90px"></label>
      <button class="btn" data-p="cotaLado">Cambiar de lado</button>
      <button class="btn peligro" data-p="borrar">Borrar</button></div>`;
  } else if (s.tipo === 'mueble') {
    const mu = (p.muebles || []).find((x) => x.id === s.id);
    if (!mu) { S.sel = null; props.hidden = true; return; }
    const def = mueblePorId(mu.tipo);
    html = `<div class="fila"><strong>${esc(def.nombre)}</strong>
      <span class="ayuda">${mu.ancho}×${mu.alto} cm</span>
      <button class="btn" data-p="rotar">Girar 45°</button>
      <button class="btn peligro" data-p="borrar">Borrar</button></div>`;
  } else if (s.tipo === 'tramo' || s.tipo === 'caneria') {
    const m = s.tipo === 'caneria' ? (p.canerias || []).find((x) => x.id === s.id) : null;
    const q = s.tipo === 'tramo' ? p.puntos.find((x) => x.id === s.id) : null;
    const esAlim = s.id === 'alimentacion';
    const cid = m ? m.circuito : q && q.circuito;
    const c = p.circuitos.find((x) => x.id === cid);
    if (!c && !esAlim) { S.sel = null; props.hidden = true; return; }
    const o = (p.cablesTramo || {})[s.id] || {}, d = esAlim ? cableadoAlimentacion(p) : cableadoCircuito(c);
    html = `<div class="fila"><strong>${esAlim ? 'Alimentación: tablero principal → seccional' : m ? 'Caño manual' : 'Caño a ' + esc(TIPOS_PUNTO[q.tipo].nombre.toLowerCase())}</strong><span class="ayuda">${esAlim ? 'Sugerido según el interruptor general' : 'Circuito ' + esc(c.nombre)}</span></div>
      <div class="fila"><label>Cables<input id="pTCables" type="text" list="listaCables" value="${esc(o.cables || '')}" placeholder="${esc(d.cables)}" maxlength="30"></label>
      <label>Caño<input id="pTCano" type="text" list="listaCanos" value="${esc(o.cano || '')}" placeholder="${esc(d.cano)}" maxlength="12"></label>
      ${m ? '<button class="btn peligro" data-p="borrar">Borrar</button>' : ''}</div>
      ${(!o.cables || !o.cano) ? `<div class="fila"><span class="ayuda">Sugerido, tocá para confirmar:</span>${!o.cables ? `<button class="btn chip" data-p="sug" data-f="cables">✓ ${esc(d.cables)}</button>` : ''}${!o.cano ? `<button class="btn chip" data-p="sug" data-f="cano">✓ ${esc(d.cano)}</button>` : ''}</div>` : ''}
      <div class="fila"><span class="ayuda">Arrastrá los dos puntos (1 y 2) del caño para curvarlo.</span>${(P().viasTramo || {})[s.id] ? '<button class="btn" data-p="enderezar">Enderezar caño</button>' : ''}</div>
      <p class="ayuda">Vacío = usa el del circuito. Solo este caño lleva los cables y el tipo que confirmes o escribas.</p>`;
  } else if (s.tipo === 'seccional') {
    html = '<div class="fila"><strong>Tablero seccional</strong><span class="ayuda">Arrastralo para moverlo.</span><button class="btn" data-p="rotar">Girar 45°</button><button class="btn peligro" data-p="borrar">Borrar</button></div>';
  } else if (s.tipo === 'tablero') {
    html = '<div class="fila"><strong>Tablero principal</strong><span class="ayuda">Los caños salen desde acá. Arrastralo para moverlo.</span><button class="btn" data-p="rotar">Girar 45°</button><button class="btn peligro" data-p="borrar">Borrar</button></div>';
  } else if (s.tipo === 'ambiente') {
    const a = modelo.derivados.find((x) => x.id === s.id);
    if (!a) { S.sel = null; props.hidden = true; return; }
    html = `<div class="fila"><strong>${esc(a.nombre || nombreAmbiente(a.tipo))}</strong>
      <span class="ayuda">${r1(a.m2)} m² · perímetro ${r1(a.perimetro / 100)} m</span>
      <button class="btn primario" data-p="ambiente">¿Qué pieza es?</button></div>`;
  }
  props.innerHTML = html;
  props.hidden = false;
  resizeSoon();
}
props.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-p]');
  if (!b || !S.sel) return;
  const s = S.sel;
  switch (b.dataset.p) {
    case 'sug': {
      const f = b.dataset.f, c = P().circuitos.find((x) => x.id === (s.tipo === 'caneria' ? (P().canerias || []).find((m) => m.id === s.id)?.circuito : (P().puntos.find((x2) => x2.id === s.id) || {}).circuito));
      if ((!c && s.id !== 'alimentacion') || (f !== 'cables' && f !== 'cano')) break;
      const val = (s.id === 'alimentacion' ? cableadoAlimentacion(P()) : cableadoCircuito(c))[f];
      modelo.mutar((p) => { p.cablesTramo = p.cablesTramo || {}; (p.cablesTramo[s.id] = p.cablesTramo[s.id] || {})[f] = val; });
      renderProps(); break;
    }
    case 'borrar': borrar(s); break;
    case 'largo': setLargoMuro(s.id, parseFloat($('#pLargo').value)); break;
    case 'giro': modelo.mutar((p) => { const o = p.aberturas.find((x) => x.id === s.id); o.giro = -(o.giro || 1); }); break;
    case 'corrediza': modelo.mutar((p) => { const o = p.aberturas.find((x) => x.id === s.id); o.corrediza = !o.corrediza; }); break;
    case 'enderezar': modelo.mutar((p) => { const v = { ...(p.viasTramo || {}) }; delete v[s.id]; p.viasTramo = v; }); renderProps(); break;
    case 'espejo': modelo.mutar((p) => { const o = p.aberturas.find((x) => x.id === s.id); o.espejo = !o.espejo; }); break;
    case 'rotar': modelo.mutar((p) => {
      const q = s.tipo === 'tablero' ? p.tablero
        : s.tipo === 'seccional' ? (p.seccionales || []).find((x) => x.id === s.id)
        : s.tipo === 'mueble' ? (p.muebles || []).find((x) => x.id === s.id)
        : p.puntos.find((x) => x.id === s.id);
      if (q) q.rot = ((q.rot || 0) + 45) % 360;
    }); break;
    case 'cotaLado': modelo.mutar((p) => { const c = (p.cotas || []).find((x) => x.id === s.id); if (c) c.off = -(c.off ?? 30); }); renderProps(); break;
    case 'ambiente': abrirAmbiente(s.id); break;
  }
  pedir();
});
props.addEventListener('change', (e) => {
  const s = S.sel;
  if (!s) return;
  const id = e.target.id;
  if (id === 'pLargo') setLargoMuro(s.id, parseFloat(e.target.value));
  else if (id === 'pCotaOff') modelo.mutar((p) => { const c = (p.cotas || []).find((x) => x.id === s.id); const v = parseFloat(e.target.value); if (c && Number.isFinite(v) && v !== 0) c.off = v; });
  else if (id === 'pAncho' || id === 'pPos') {
    modelo.mutar((p) => {
      const o = p.aberturas.find((x) => x.id === s.id);
      const m = p.muros.find((x) => x.id === o.muro);
      const L = wallLength(m);
      if (id === 'pAncho') o.ancho = clamp(parseFloat(e.target.value) || o.ancho, 30, Math.min(400, L));
      else o.pos = parseFloat(e.target.value) || o.pos;
      o.pos = clamp(o.pos, o.ancho / 2, L - o.ancho / 2);
    });
  }   else if (id === 'pTCables' || id === 'pTCano') {
    const v = e.target.value.trim(), f = id === 'pTCables' ? 'cables' : 'cano';
    modelo.mutar((p) => {
      p.cablesTramo = p.cablesTramo || {};
      const o = p.cablesTramo[s.id] = p.cablesTramo[s.id] || {};
      if (v) o[f] = v; else delete o[f];
      if (!o.cables && !o.cano) delete p.cablesTramo[s.id];
    });
  } else if (id === 'pCirc') {
    modelo.mutar((p) => { p.puntos.find((x) => x.id === s.id).circuito = e.target.value || null; });
  } else if (id === 'pNum') {
    // Mismo número = la llave enciende esa luz. Vacío = número automático.
    const v = e.target.value.trim().slice(0, 3);
    modelo.mutar((p) => { const q = p.puntos.find((x) => x.id === s.id); if (v) q.num = v; else delete q.num; });
    renderProps();
  } else if (id === 'pNombre') {
    // Al elegir una carga típica se propone su potencia (se puede cambiar después)
    const v = e.target.value.trim().slice(0, 28), tipico = CARGAS_ESPECIFICAS.find(([n]) => n.toLowerCase() === v.toLowerCase());
    modelo.mutar((p) => { const q = p.puntos.find((x) => x.id === s.id); if (v) q.nombre = v; else delete q.nombre; if (tipico) q.va = tipico[1]; });
    renderProps();
  } else if (id === 'pVA') {
    modelo.mutar((p) => { p.puntos.find((x) => x.id === s.id).va = Math.max(0, parseFloat(e.target.value) || 0); });
  }
});

// ---------- diálogos ----------
function cerrarDialogos() { $$('dialog[open]').forEach((d) => d.close()); }
function abrir(id) { cerrarDialogos(); $(id).showModal(); }
// ---------- exportar 3D ----------
function buscarPisados() {
  return construirModelo3D(P(), { altura: P().config?.altura3d, muros: false, muebles: false, electrico: false, derivados: modelo.derivados }).choques;
}
function revisarCanos() {
  const n = buscarPisados().length;
  $('#m3dRevisionTexto').textContent = n
    ? `Revisión de cañerías: hay ${n} ${n === 1 ? 'lugar donde dos caños se pisan' : 'lugares donde los caños se pisan'}.`
    : 'Revisión de cañerías: no se encontraron caños pisándose. Los cruces no se cuentan.';
  $('#m3dVerChoques').hidden = !n;
}
function marcarChoques(lista) {
  S.choques = lista.length ? lista : null;
  $('#btnQuitarMarcas').hidden = !S.choques;
  pedir();
}
$('#m3dVerChoques').addEventListener('click', () => {
  const lista = buscarPisados();
  $('#dlg3D').close();
  marcarChoques(lista);
  if (!lista.length) return;
  const b = bbox(lista);
  encuadrar({ x1: b.x1 - 150, y1: b.y1 - 150, x2: b.x2 + 150, y2: b.y2 + 150, w: b.w + 300, h: b.h + 300 });
  toast('Marcados en rojo. Acomodá esos caños y las marcas se actualizan solas.');
});
$('#btnQuitarMarcas').addEventListener('click', () => marcarChoques([]));
$('#m3dExportar').addEventListener('click', () => {
  const altura = Math.min(500, Math.max(200, Number($('#m3dAltura').value) || ALTURA_MURO));
  modelo.mutar((p) => { p.config = { ...(p.config || {}), altura3d: altura }; });
  descargar(`${nombreArchivo()}.dae`, generarDAE(P(), { altura, muros: $('#m3dMuros').checked, muebles: $('#m3dMuebles').checked, electrico: $('#m3dElec').checked, canos: $('#m3dCanos').checked, derivados: modelo.derivados }), 'model/vnd.collada+xml');
  $('#dlg3D').close(); toast('Modelo 3D exportado (.dae, en cm). En SketchUp: Archivo ▸ Importar ▸ tipo COLLADA (*.dae).');
});
$('#m3dCerrar').addEventListener('click', () => $('#dlg3D').close());
// ---------- sugerencias ----------
function datosSugerencia() {
  const msg = $('#sugMsg').value.trim();
  if (!msg) { $('#sugEstado').textContent = 'Escribí primero tu mensaje.'; $('#sugMsg').focus(); return null; }
  return armarSugerencia({ tipo: $('#sugTipo').value, mensaje: msg, de: $('#sugDe').value, datos: $('#sugDatos').checked,
    version: '1.4.26', pestana: 'CAD', pantalla: `${innerWidth}x${innerHeight}`, agente: navigator.userAgent });
}
$('#sugGmail').addEventListener('click', () => { const s = datosSugerencia(); if (!s) return; window.open(s.gmail, '_blank', 'noopener'); $('#sugEstado').textContent = 'Se abrió Gmail con el mensaje listo: revisalo y tocá Enviar allá.'; });
$('#sugMailto').addEventListener('click', () => { const s = datosSugerencia(); if (!s) return; window.open(s.mailto, '_blank'); $('#sugEstado').textContent = 'Se abrió tu programa de correo con el mensaje listo. Si no pasó nada, usá «Abrir en Gmail» o «Copiar mensaje» y escribí a tecnica3mdp@gmail.com.'; });
$('#sugCopiar').addEventListener('click', async () => { const s = datosSugerencia(); if (!s) return; try { await navigator.clipboard.writeText(`Para: tecnica3mdp@gmail.com\nAsunto: ${s.asunto}\n\n${s.cuerpo}`); $('#sugEstado').textContent = 'Mensaje copiado. Pegalo en un correo a tecnica3mdp@gmail.com.'; } catch { $('#sugEstado').textContent = 'No se pudo copiar: seleccioná el texto y copialo a mano.'; } });
$('#sugCerrar').addEventListener('click', () => $('#dlgSugerencia').close());
$('#manualCerrar').addEventListener('click', () => $('#dlgManual').close());
$('#btnMenu').addEventListener('click', () => abrir('#dlgMenu'));
$('#btnMaestro').addEventListener('click', () => abrirMaestro());

// ---------- archivo: nuevo, abrir, guardar, guardar como ----------
S.archivo = null; // { handle, nombre } del archivo actual
const contenidoProyecto = () => JSON.stringify(P(), null, 2);
function aplicarProyecto(texto, nombreArchivo, handle = null) {
  modelo.reemplazar(JSON.parse(texto));
  S.sel = null; S.start = null; S.archivo = { handle, nombre: nombreArchivo }; cerrarDialogos(); encuadrar();
  toast(`Abierto: ${nombreArchivo}`);
}
async function abrirProyecto() {
  try {
    const r = await abrirArchivo();
    if (r === undefined) { $('#fileImport').click(); return; } // sin selector del sistema: se usa el campo de archivo
    if (r) aplicarProyecto(r.texto, r.nombre, r.handle);
  } catch (err) { toast(err.message || 'No se pudo abrir el archivo'); }
}
function abrirGuardarComo() {
  const pref = extensionPreferida();
  const conocidas = EXTENSIONES.map((x) => x.valor);
  $('#gExt').innerHTML = EXTENSIONES.map((x) => `<option value="${x.valor}">${x.texto}</option>`).join('') + '<option value="otra">Otra…</option>';
  $('#gExt').value = conocidas.includes(pref) ? pref : 'otra';
  $('#gExtOtra').value = conocidas.includes(pref) ? '' : pref.slice(1);
  $('#lblExtOtra').hidden = $('#gExt').value !== 'otra';
  $('#gNombre').value = (S.archivo && S.archivo.nombre ? S.archivo.nombre.replace(/\.[A-Za-z0-9]{1,8}$/, '') : '') || nombreArchivo();
  abrir('#dlgGuardar');
  $('#gNombre').select();
}
$('#gExt').addEventListener('change', () => { $('#lblExtOtra').hidden = $('#gExt').value !== 'otra'; });
$('#btnGuardarOk').addEventListener('click', async () => {
  const ext = normalizarExtension($('#gExt').value === 'otra' ? $('#gExtOtra').value : $('#gExt').value);
  if ($('#gRecordar').checked) recordarExtension(ext);
  const nombre = $('#gNombre').value;
  cerrarDialogos();
  try {
    const r = await guardarComo({ nombre, ext, contenido: contenidoProyecto() });
    if (r) { S.archivo = r; toast(`Guardado: ${r.nombre}`); }
  } catch (err) { toast(err.message || 'No se pudo guardar'); }
});
async function guardar() {
  if (S.archivo && S.archivo.handle) {
    try { await guardarEn(S.archivo.handle, contenidoProyecto()); toast(`Guardado: ${S.archivo.nombre}`); } catch (err) { toast(err.message || 'No se pudo guardar'); }
  } else abrirGuardarComo();
}
function nuevoProyectoVacio() {
  if (confirm('Se borra el proyecto actual (podés deshacer). ¿Continuar?')) { modelo.reemplazar(nuevoProyecto()); S.sel = null; S.start = null; S.archivo = null; encuadrar(); }
}

async function ejecutarAccion(acc) {
  if (acc === 'abrir' || acc === 'importar') { await abrirProyecto(); return; }
  cerrarDialogos();
  switch (acc) {
    case 'guardar': await guardar(); break;
    case 'guardarComo': case 'json': abrirGuardarComo(); break;
    case 'cuadro': abrirCuadro(); break;
    case 'materiales': abrirMateriales(); break;
    case 'circuitos': abrirCircuitos(); break;
    case 'ajustes': abrirAjustes(); break;
    case 'pdf': abrirPdf(); break;
    case 'modelo3d': $('#m3dAltura').value = P().config?.altura3d || ALTURA_MURO; revisarCanos(); abrir('#dlg3D'); break;
    case 'dxf': descargar(`${nombreArchivo()}.dxf`, generarDXF(P(), modelo.derivados), 'application/dxf'); toast('DXF exportado (unidades: cm)'); break;
    case 'edt': vistaEDT.mostrar('edt'); break;
    case 'sed': { const u = urlSED(P(), modelo.derivados); if (!u) toast('Asigná puntos eléctricos a circuitos antes de abrir el tablero'); else abrirEnSED(u); break; }
    case 'ejemplo':
      if (confirm('Se reemplaza el proyecto actual por el de ejemplo (podés deshacer). ¿Continuar?')) { modelo.reemplazar(ejemploCasa()); S.sel = null; S.archivo = null; encuadrar(); }
      break;
    case 'nuevo': nuevoProyectoVacio(); break;
    case 'maestro': abrirMaestro(); break;
    case 'instalar':
      if (promptInstalar) { promptInstalar.prompt(); promptInstalar = null; }
      else toast('En iPhone/iPad: tocá Compartir y «Agregar a inicio». En PC: ícono de instalar en la barra del navegador.');
      break;
    case 'ayuda': abrir('#dlgAyuda'); break;
    case 'acerca': abrir('#dlgAcerca'); break;
    case 'sugerencia': abrir('#dlgSugerencia'); break;
    case 'manual': { const f = $('#manualFrame'); if (!f.getAttribute('src')) f.setAttribute('src', '../manual.html'); abrir('#dlgManual'); break; }
  }
}
window.__cad = window.__cad || {};
$('#dlgMenu').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-acc]');
  if (b) ejecutarAccion(b.dataset.acc);
});
$('#fileImport').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    aplicarProyecto(await f.text(), f.name);
  } catch (err) { toast(err.message || 'No se pudo importar el archivo'); }
});

// ---------- materiales ----------
// La lista de precios queda en este equipo; lo elegido para cada renglón se guarda con el proyecto.
const CLAVE_PRECIOS = 'cad.precios';
const tituloMateriales = $('#dlgMateriales h2').textContent;
let listaPrecios = null;
try { listaPrecios = JSON.parse(window.localStorage.getItem(CLAVE_PRECIOS)); } catch { /* sin lista */ }
// sin una lista propia se arranca con la de referencia (no se guarda hasta que se cambie algo)
const listaReferencia = () => ({ referencia: true, fecha: FECHA_REFERENCIA, items: leerListaPrecios(CSV_REFERENCIA) });
if (!listaPrecios) listaPrecios = listaReferencia();
// cambiar algunos precios de la de referencia no actualiza la fecha de todos los demás
const listaCon = (items) => (listaPrecios.referencia ? { ...listaPrecios, editada: true, items } : { ...listaPrecios, fecha: hoy(), items });
const AVISO_REFERENCIA = `⚠ <b>Precios de referencia de ${FECHA_REFERENCIA}.</b> Son orientativos: revisalos y corregí los que hagan falta antes de presupuestar.`;
function guardarLista(lista) {
  listaPrecios = lista;
  try {
    if (lista) window.localStorage.setItem(CLAVE_PRECIOS, JSON.stringify(lista));
    else window.localStorage.removeItem(CLAVE_PRECIOS);
  } catch { /* si no se puede guardar, vale mientras esté abierto */ }
}
const datosPres = () => ({ elegidos: {}, extras: [], ...((P().config || {}).presupuesto || {}) });
function presupuestoActual(m = calcularMateriales(P(), modelo.derivados)) {
  const d = datosPres();
  return armarPresupuesto(renglonesDelComputo(m, P()), listaPrecios.items, d.elegidos, d.extras);
}
function guardarPres(cambio) {
  const d = datosPres();
  modelo.mutar((p) => { p.config = { ...(p.config || {}), presupuesto: { ...d, ...cambio(d) } }; });
  renderMateriales();
}
let verLista = false, busqueda = '', altaDe = null; // altaDe: null, o el artículo nuevo que se está cargando
const hoy = () => new Date().toLocaleDateString('es-AR');
const UNIDADES = ['unidad', 'metro', 'rollo', 'barra', 'bolsa', 'kit', 'caja'];
function htmlAlta() {
  // sin renglón de origen, se ofrece elegir a cuál del plano corresponde
  const faltan = altaDe.para ? [] : presupuestoActual().filas.filter((f) => !f.item && !f.excluido);
  return `<div class="params" id="presAlta"><p><b>Material nuevo</b>${altaDe.concepto ? ` para «${esc(altaDe.concepto)}»` : ''}</p><div class="pg">
    <label>Nombre<input type="text" id="altaNombre" value="${esc(altaDe.nombre || '')}"></label>
    <label>Código (opcional)<input type="text" id="altaCodigo" value=""></label>
    <label>Se vende por<select id="altaUnidad">${UNIDADES.map((u) => `<option${u === altaDe.unidad ? ' selected' : ''}>${u}</option>`).join('')}</select></label>
    <label>Precio ($)<input type="text" inputmode="decimal" id="altaPrecio"></label>
    ${altaDe.metros ? '<label>Largo del rollo o barra (m)<input type="text" inputmode="decimal" id="altaLargo" placeholder="vacío si el precio es por metro"></label>' : ''}
    ${faltan.length ? `<label>Usar en el renglón del plano<select id="altaPara"><option value="">— ninguno —</option>${faltan.map((f) => `<option value="${esc(f.clave)}">${esc(f.concepto)}</option>`).join('')}</select></label>` : ''}</div>
    ${altaDe.metros ? '<p class="ayuda">Si el precio es de un rollo o una barra, completá cuántos metros trae.</p>' : ''}
    <p class="ayuda" id="altaError" role="alert" style="color:#d33;font-weight:bold"></p>
    <p><button type="button" class="btn" data-pres-guardar>Guardar material</button> <button type="button" class="btn" data-pres-web="">🔎 Buscar precio</button> <button type="button" class="btn" data-pres-cancelar>Cancelar</button></p></div>`;
}
function htmlLista() {
  const filas = listaPrecios.items.map((i, n) => `<tr><td>${esc(i.nombre)}${i.propio ? ' <small>(cargado en el CAD)</small>' : ''}<br><small>${esc(i.codigo)} ${esc(i.unidad)}</small></td>
    <td><input type="text" inputmode="decimal" data-precio="${n}" value="${String(i.precio).replace('.', ',')}" aria-label="Precio de ${esc(i.nombre)}"></td>
    <td><button type="button" class="btn" data-pres-web="${esc(i.nombre)}" title="Buscar precio en internet" aria-label="Buscar precio en internet">🔎</button>${i.propio ? ` <button type="button" class="btn" data-pres-eliminar="${n}">✕</button>` : ''}</td></tr>`);
  return `<div id="presBarra"><button type="button" class="btn" data-pres-editar>← Volver</button> <input type="search" id="presBuscar" placeholder="Buscar material…" value="${esc(busqueda)}"> <button type="button" class="btn" data-pres-nuevo>➕ Nuevo</button> <button type="button" class="btn" data-pres-bajar>⬇ Descargar</button></div>
    ${altaDe ? htmlAlta() : ''}${listaPrecios.referencia ? `<p class="ayuda">${AVISO_REFERENCIA}</p>` : ''}
    <table class="cc" id="presLista"><thead><tr><th>Material</th><th>Precio ($)</th><th></th></tr></thead><tbody>${filas.join('')}</tbody></table>`;
}
function filtrarLista() {
  if (!$('#presLista')) return;
  const t = busqueda.toLowerCase();
  for (const tr of $('#presLista').querySelectorAll('tbody tr')) tr.hidden = !tr.cells[0].textContent.toLowerCase().includes(t);
}
function htmlSeccionPresupuesto(m) {
  const ref = listaPrecios.referencia;
  const cargar = `<button type="button" class="btn" data-pres-cargar>📄 ${ref ? 'Cargar mi lista' : 'Actualizar desde archivo'} (CSV)</button>`;
  const volver = ref && !listaPrecios.editada ? '' : ' <button type="button" class="btn" data-pres-borrar>Volver a la lista de referencia</button>';
  const items = listaPrecios.items;
  return `<h3>Presupuesto</h3><p class="ayuda">${items.length} artículos. ${ref ? 'Lista de referencia' : 'Última actualización'}: ${esc(listaPrecios.fecha)}.</p>
    ${ref ? `<p class="ayuda" role="alert" style="border:1px solid #d9a400;border-radius:8px;padding:8px 10px">${AVISO_REFERENCIA}</p>` : ''}
    <p>${cargar} <button type="button" class="btn" data-pres-editar>✏️ Ver y editar precios</button> ${volver} <button type="button" class="btn" data-pres-csv>⬇ Descargar presupuesto</button></p>
    ${altaDe ? htmlAlta() : ''}
    <div class="scrollx">${htmlPresupuesto(presupuestoActual(m), items)}</div>
    <p><select id="presExtra" style="max-width:260px">${items.map((i) => `<option value="${esc(i.id)}">${esc(i.nombre)}</option>`).join('')}</select>
    <input type="number" id="presCant" value="1" min="1" step="1" style="width:70px"> <button type="button" class="btn" data-pres-agregar>➕ Agregar</button></p>`;
}
// al redibujar se conserva la posición dentro de la ventana
function redibujarPres() {
  const caja = $('#dlgMateriales .dlg'), y = caja.scrollTop;
  renderMateriales();
  caja.scrollTop = y;
}
const cambiarItems = (items) => { guardarLista(listaCon(items)); redibujarPres(); };
$('#materialesHtml').addEventListener('input', (e) => {
  if (e.target.id !== 'presBuscar') return;
  busqueda = e.target.value;
  filtrarLista();
});
$('#materialesHtml').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const tiene = (x) => b.hasAttribute(`data-pres-${x}`);
  if (b.hasAttribute('data-doc-pdf')) { imprimirPresupuesto(); return; }
  if (b.hasAttribute('data-mo-csv')) { descargar(`${nombreArchivo()}_mano_de_obra.csv`, '\ufeff' + csvManoDeObra(calcularMO()), 'text/csv;charset=utf-8'); toast('Mano de obra descargada (CSV)'); return; }
  if (b.hasAttribute('data-mo-agregar')) {
    const nombre = $('#moNombre').value.trim(), cantidad = Number($('#moCant').value), precio = leerPrecio($('#moPrecio').value);
    if (!nombre || !(cantidad > 0) || !(precio >= 0)) { toast('Completá el trabajo, la cantidad y el precio'); return; }
    guardarMO((d) => ({ extras: [...(d.extras || []), { nombre, cantidad, precio }] })); redibujarPres(); return;
  }
  if (b.hasAttribute('data-mo-quitar')) { const i = Number(b.dataset.moQuitar); guardarMO((d) => ({ extras: (d.extras || []).filter((_, j) => j !== i) })); redibujarPres(); return; }
  if (tiene('cargar')) $('#filePrecios').click();
  else if (tiene('web')) {
    const nombre = b.dataset.presWeb || ($('#altaNombre') || {}).value || '';
    if (nombre.trim()) window.open(urlBusquedaPrecio(nombre), '_blank', 'noopener');
    else toast('Escribí primero el nombre del material');
  } else if (tiene('borrar')) {
    if (!window.confirm('¿Volver a la lista de referencia? Se pierden tus precios y los materiales cargados en el CAD.')) return;
    verLista = false; altaDe = null; guardarLista(null); listaPrecios = listaReferencia(); renderMateriales();
  } else if (tiene('csv')) {
    descargar(`${nombreArchivo()}_presupuesto.csv`, '\ufeff' + csvPresupuesto(presupuestoActual()), 'text/csv;charset=utf-8');
    toast('Presupuesto descargado (CSV)');
  } else if (tiene('bajar')) {
    descargar('lista-de-precios.csv', '\ufeff' + csvLista(listaPrecios.items), 'text/csv;charset=utf-8');
    toast('Lista de precios descargada (CSV)');
  } else if (tiene('editar')) { verLista = !verLista; busqueda = ''; altaDe = null; renderMateriales(); $('#dlgMateriales .dlg').scrollTop = 0; }
  else if (tiene('nuevo') || tiene('falta')) {
    const r = tiene('falta') ? presupuestoActual().filas.find((f) => f.clave === b.dataset.presFalta) : null;
    altaDe = r ? { para: r.clave, concepto: r.concepto, nombre: r.concepto, metros: r.metros !== undefined, unidad: r.metros !== undefined ? 'metro' : 'unidad' } : {};
    renderMateriales();
    $('#presAlta').scrollIntoView({ block: 'nearest' });
    $('#altaPrecio').focus();
  } else if (tiene('cancelar')) { altaDe = null; renderMateriales(); }
  else if (tiene('guardar')) {
    let item;
    const para = altaDe.para || ($('#altaPara') || {}).value || '';
    const fila = para ? presupuestoActual().filas.find((f) => f.clave === para) : null;
    try {
      let nombre = $('#altaNombre').value.trim(), unidad = $('#altaUnidad').value;
      const largo = ($('#altaLargo') || {}).value;
      if (largo && largo.trim()) {
        const m = leerPrecio(largo);
        if (!(m > 0)) throw new Error('El largo tiene que ser un número de metros.');
        nombre = `${nombre} x ${String(m).replace('.', ',')} m`;
        if (unidad === 'metro') unidad = 'rollo';
      }
      item = nuevoArticulo(listaPrecios.items, { nombre, codigo: $('#altaCodigo').value, unidad, precio: $('#altaPrecio').value, para });
      if (fila && cantidadPara(fila, item) === null) throw new Error('Para calcular cuántos comprar falta el largo: completá «Largo del rollo o barra (m)», o elegí «metro» si el precio es por metro.');
    } catch (err) { $('#altaError').textContent = err.message; return; }
    altaDe = null;
    guardarLista(listaCon([...listaPrecios.items, item]));
    if (para) guardarPres((d) => ({ elegidos: { ...d.elegidos, [para]: item.id } }));
    else redibujarPres();
    toast(para ? 'Precio cargado en el presupuesto' : 'Material agregado a la lista');
  } else if (tiene('eliminar')) cambiarItems(listaPrecios.items.filter((_, n) => n !== Number(b.dataset.presEliminar)));
  else if (tiene('agregar')) {
    const id = $('#presExtra').value, cantidad = Number($('#presCant').value);
    if (cantidad > 0) guardarPres((d) => ({ extras: [...d.extras, { id, cantidad }] }));
  } else if (tiene('quitar')) {
    const i = Number(b.dataset.presQuitar);
    guardarPres((d) => ({ extras: d.extras.filter((_, j) => j !== i) }));
  }
});
$('#filePrecios').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const bytes = await f.arrayBuffer();
    let texto = new TextDecoder('utf-8').decode(bytes);
    // Excel en Windows suele guardar el CSV en ANSI
    if (texto.includes('\ufffd')) texto = new TextDecoder('windows-1252').decode(bytes);
    const leidos = leerListaPrecios(texto);
    // tu lista reemplaza a la de referencia; lo que cargaste en el CAD se conserva
    const res = listaPrecios.referencia ? null : combinarListas(listaPrecios.items, leidos);
    const propios = listaPrecios.items.filter((i) => i.propio);
    guardarLista({ fecha: hoy(), items: res ? res.items : combinarListas(propios, leidos).items });
    renderMateriales();
    toast(res ? `${res.actualizados} precios actualizados y ${res.agregados} materiales nuevos` : `${leidos.length} materiales cargados`);
  } catch (err) { toast(err.message || 'No se pudo leer la lista de precios'); }
});
$('#dlgMateriales').addEventListener('close', () => { verLista = false; altaDe = null; });
function renderMateriales() {
  // la lista de precios usa toda la ventana
  $('#dlgMateriales h2').textContent = verLista ? 'Precios de materiales' : tituloMateriales;
  $('#btnMatCsv').hidden = verLista;
  if (verLista) {
    $('#materialesHtml').innerHTML = htmlLista();
    $('#presBarra').style.top = `${$('#dlgMateriales h2').offsetHeight}px`;
    filtrarLista();
    return;
  }
  const m = calcularMateriales(P(), modelo.derivados);
  const par = m.parametros;
  $('#materialesHtml').innerHTML = `<div class="params"><div class="pg">
      <label>Desperdicio (%)<input type="number" data-mat="desperdicio" min="0" max="50" step="1" value="${par.desperdicio}"></label>
      <label>Extra por tramo (cm)<input type="number" data-mat="bajada" min="0" max="500" step="10" value="${par.bajada}"></label></div>
      <label class="chk"><input type="checkbox" data-mat="verticales" ${par.verticales ? 'checked' : ''}>Sumar subidas y bajadas (alturas de tomas, llaves, apliques y tableros)</label></div>` + htmlMateriales(m, true) + htmlSeccionPresupuesto(m) + htmlSeccionManoDeObra(m) + htmlSeccionDocumento();
}
// ---------- presupuesto para el cliente (PDF) ----------
const CLAVE_INSTALADOR = 'cad.instalador';
let instalador = {};
try { instalador = JSON.parse(window.localStorage.getItem(CLAVE_INSTALADOR)) || {}; } catch { /* sin datos */ }
const datosDoc = () => ({ validez: '15', conMat: true, conMO: true, ...((P().config || {}).documento || {}) });
const guardarDoc = (cambio) => modelo.mutar((p) => { p.config = { ...(p.config || {}), documento: { ...((p.config || {}).documento || {}), ...cambio } }; });
function htmlSeccionDocumento() {
  const d = datosDoc();
  const campo = (grupo, [k, rotulo], v) => `<label>${rotulo}${k === 'notas' ? `<textarea rows="3" data-doc-${grupo}="${k}">${esc(v || '')}</textarea>` : `<input type="text" data-doc-${grupo}="${k}" value="${esc(v || '')}">`}</label>`;
  const chk = (k, rotulo, si) => `<label class="chk"><input type="checkbox" data-doc-chk="${k}" ${si ? 'checked' : ''}>${rotulo}</label>`;
  return `<h3>Presupuesto para el cliente (PDF)</h3>
    <details${instalador.nombre ? '' : ' open'}><summary>Datos del instalador (quedan guardados en este equipo)</summary><div class="pg">${CAMPOS_INSTALADOR.map((c) => campo('inst', c, instalador[c[0]])).join('')}</div></details>
    <div class="params"><div class="pg">${CAMPOS_CLIENTE.map((c) => campo('cli', c, d[c[0]])).join('')}</div>
    ${chk('conMO', 'Incluir mano de obra', d.conMO)}${listaPrecios ? chk('conMat', 'Incluir materiales', d.conMat) : '<p class="ayuda">Para incluir materiales, cargá tu lista de precios.</p>'}</div>
    ${listaPrecios.referencia && d.conMat ? `<p class="ayuda">${AVISO_REFERENCIA}</p>` : ''}
    <p><button type="button" class="btn" data-doc-pdf>🖨 Generar PDF del presupuesto</button></p>`;
}
// devuelve true si el cambio era de estos datos; no redibuja para no perder el foco al escribir
function cambioDoc(el) {
  const { docInst, docCli, docChk } = el.dataset;
  if (docInst !== undefined) {
    instalador = { ...instalador, [docInst]: el.value.trim() };
    try { window.localStorage.setItem(CLAVE_INSTALADOR, JSON.stringify(instalador)); } catch { toast('No se pudieron guardar tus datos en este equipo'); }
  } else if (docCli !== undefined) guardarDoc({ [docCli]: el.value.trim() });
  else if (docChk !== undefined) guardarDoc({ [docChk]: el.checked });
  else return false;
  return true;
}
function imprimirPresupuesto() {
  const d = datosDoc();
  const materiales = d.conMat && listaPrecios ? presupuestoActual() : null;
  const manoObra = d.conMO ? calcularMO() : null;
  if (!materiales && !manoObra) { toast('Marcá mano de obra o materiales'); return; }
  $('#printArea').innerHTML = htmlDocumento({ instalador, cliente: d, proyecto: P().nombre, fecha: hoy(), materiales, fechaPrecios: listaPrecios && listaPrecios.fecha, manoObra });
  $('#pageStyle').textContent = '@page { size: A4 portrait; margin: 14mm; }';
  const titulo = document.title;
  document.title = `${nombreArchivo()}_presupuesto`; // nombre sugerido del PDF
  window.addEventListener('afterprint', () => { document.title = titulo; }, { once: true });
  setTimeout(() => window.print(), 150);
}
// ---------- mano de obra ----------
const CLAVE_MO = 'cad.manoobra';
let preciosMO = {};
try { preciosMO = JSON.parse(window.localStorage.getItem(CLAVE_MO)) || {}; } catch { /* precios de la lista */ }
const datosMO = () => (P().config || {}).manoObra || {};
const calcularMO = () => manoDeObra(P(), { trifasico: cuadroDeCargas(P()).trifasico, datos: datosMO(), precios: preciosMO });
function guardarMO(cambio) {
  modelo.mutar((p) => { const d = (p.config || {}).manoObra || {}; p.config = { ...(p.config || {}), manoObra: { ...d, ...cambio(d) } }; });
}
function htmlSeccionManoDeObra(m) {
  const mo = calcularMO();
  const materiales = listaPrecios ? presupuestoActual(m).total : null;
  return `<h3>Mano de obra</h3>${htmlManoDeObra(mo, true)}
    <p><input type="text" id="moNombre" placeholder="Otro trabajo" style="max-width:220px"> <input type="number" id="moCant" value="1" min="1" step="1" style="width:70px"> <input type="text" inputmode="decimal" id="moPrecio" placeholder="Precio" style="width:110px"> <button type="button" class="btn" data-mo-agregar>➕ Agregar</button> <button type="button" class="btn" data-mo-csv>⬇ Descargar mano de obra</button></p>
    ${materiales === null ? '' : `<p><b>Materiales ${pesos(materiales)} + mano de obra ${pesos(mo.total)} = ${pesos(materiales + mo.total)}</b></p>`}`;
}
// devuelve true si el cambio era de mano de obra
function cambioMO(el) {
  const { moOp, moCant, moPrecio } = el.dataset;
  if (moOp === undefined && moCant === undefined && moPrecio === undefined) return false;
  const caja = el.closest('dialog'), y = caja.scrollTop;
  const vacio = el.value.trim() === '';
  if (moOp !== undefined) guardarMO(() => ({ [moOp]: el.value }));
  else if (moCant !== undefined) {
    guardarMO((d) => {
      const cant = { ...(d.cant || {}) };
      if (!vacio && Number(el.value) >= 0) cant[moCant] = Math.round(Number(el.value)); else delete cant[moCant];
      return { cant };
    });
  } else {
    const v = Number(el.value);
    if (!vacio && v >= 0) preciosMO[moPrecio] = v; else delete preciosMO[moPrecio];
    try { window.localStorage.setItem(CLAVE_MO, JSON.stringify(preciosMO)); } catch { toast('No se pudieron guardar los precios en este equipo'); }
  }
  redibujarPres(); caja.scrollTop = y;
  return true;
}
function abrirMateriales() { renderMateriales(); abrir('#dlgMateriales'); }
$('#materialesHtml').addEventListener('change', (e) => {
  if (cambioDoc(e.target) || cambioMO(e.target)) return;
  const acc = e.target.dataset.accMat;
  if (acc !== undefined) {
    const v = e.target.value.trim() === '' ? NaN : Number(e.target.value);
    const caja = e.target.closest('dialog'), y = caja.scrollTop;
    modelo.mutar((p) => {
      const mat = (p.config || {}).materiales || {}, accesorios = { ...(mat.accesorios || {}) };
      if (v >= 0) accesorios[acc] = Math.round(v); else delete accesorios[acc]; // vacío: vuelve a la estimada
      p.config = { ...(p.config || {}), materiales: { ...mat, accesorios } };
    });
    redibujarPres(); caja.scrollTop = y;
    return;
  }
  const n = e.target.dataset.precio;
  if (n !== undefined) {
    const precio = leerPrecio(e.target.value);
    if (!(precio > 0)) { toast('El precio tiene que ser mayor que cero'); redibujarPres(); return; }
    // se guarda sin redibujar: así no se pierde el lugar ni el campo que sigue
    guardarLista(listaCon(listaPrecios.items.map((i, j) => (j === Number(n) ? { ...i, precio } : i))));
    return;
  }
  if (e.target.id === 'presBuscar' || e.target.closest('#presAlta') || e.target.id === 'presExtra' || e.target.id === 'presCant') return;
  const clave = e.target.dataset.pres;
  if (clave !== undefined) { const v = e.target.value; guardarPres((d) => ({ elegidos: { ...d.elegidos, [clave]: v } })); return; }
  const k = e.target.dataset.mat; if (!k) return;
  const v = e.target.type === 'checkbox' ? Number(e.target.checked) : Number(String(e.target.value).replace(',', '.'));
  if (!Number.isFinite(v) || v < 0) { renderMateriales(); return; }
  modelo.mutar((p) => { p.config = { ...(p.config || {}), materiales: { ...((p.config || {}).materiales || {}), [k]: v } }; });
  renderMateriales();
});
$('#btnMatCsv').addEventListener('click', () => {
  descargar(`${nombreArchivo()}_materiales.csv`, '\ufeff' + aCSV(calcularMateriales(P(), modelo.derivados)), 'text/csv;charset=utf-8');
  toast('Lista de materiales descargada (CSV)');
});

// ---------- cuadro de cargas editable ----------
const CAMPOS_CFG = [
  ['tensionMono', 'Tensión monofásica (V)', 100, 250, 1],
  ['tensionTri', 'Tensión trifásica entre fases (V)', 200, 500, 1],
  ['vaBocaIUG', 'VA por boca de iluminación', 10, 300, 1],
  ['factorIUG', 'Factor de demanda IUG', 0.1, 1, 0.01],
  ['vaTUG', 'VA por circuito TUG', 500, 8000, 50],
  ['vaTUEMin', 'VA mínimo por circuito TUE', 500, 12000, 50],
  ['limiteMonoVA', 'Límite monofásico (VA)', 1000, 20000, 100],
];
function renderCuadro() {
  const cu = cuadroDeCargas(P()), c = cu.config;
  const num = (k, t, mn, mx, st) => `<label>${t}<input type="number" data-cfg="${k}" min="${mn}" max="${mx}" step="${st}" value="${+Number(c[k]).toFixed(3)}"></label>`;
  const opt = (v, txt) => `<option value="${v}"${c.sistema === v ? ' selected' : ''}>${txt}</option>`;
  $('#cuadroHtml').innerHTML = `<div class="params">
    <label>Tipo de instalación<select data-cfg="sistema">${opt('auto', 'Automática (según la demanda)')}${opt('mono', 'Monofásica (220 V)')}${opt('tri', 'Trifásica (3×380/220 V)')}</select></label>
    <p class="ayuda">${cu.trifasico ? 'Trifásica' : 'Monofásica'}${c.sistema === 'auto' ? ' (elegida automáticamente: ' + (cu.sugiereTri ? 'la demanda supera' : 'la demanda no supera') + ' ' + Math.round(c.limiteMonoVA) + ' VA)' : ''}. Los circuitos terminales siempre son monofásicos; en trifásica se reparten entre las fases R, S y T.</p>
    <details><summary>⚙ Parámetros de cálculo</summary><div class="pg">${CAMPOS_CFG.map((x) => num(...x)).join('')}
      <label>Simultaneidad<input type="number" data-cfg="simultaneidad" min="0.1" max="1" step="0.05" value="${c.simultaneidad != null ? c.simultaneidad : ''}" placeholder="Auto (${cu.coefAuto})"></label></div>
      <button class="btn" data-cfgreset>Restablecer valores por defecto</button></details></div>` + htmlCuadroCargas(cu, true, caidasDeTension(P(), cu, modelo.derivados));
}
function abrirCuadro() { renderCuadro(); abrir('#dlgCuadro'); }
$('#cuadroHtml').addEventListener('click', (e) => {
  if (!e.target.closest('[data-cfgreset]')) return;
  modelo.mutar((p) => { p.config = { sistema: parametros(p).sistema }; });
  renderCuadro();
});
$('#cuadroHtml').addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.cfg) {
    const k = el.dataset.cfg;
    let v;
    if (k === 'sistema') v = el.value;
    else if (el.value === '') v = null;
    else {
      v = Number(String(el.value).replace(',', '.'));
      const campo = CAMPOS_CFG.find((x) => x[0] === k);
      const [mn, mx] = campo ? [campo[2], campo[3]] : k === 'simultaneidad' ? [0.1, 1] : [0, Infinity];
      if (!Number.isFinite(v) || v < mn || v > mx) { toast(`Valor fuera de rango (${mn} a ${mx})`); renderCuadro(); return; }
    }
    modelo.mutar((p) => { p.config = { ...(p.config || {}), [k]: v }; });
  } else if (el.dataset.k) {
    const id = el.dataset.id, k = el.dataset.k, v = el.value === '' ? null : (k === 'fase' ? el.value : Number(el.value));
    const campo = { prot: 'proteccion', sec: 'seccion', fase: 'fase' }[k];
    modelo.mutar((p) => { const c = p.circuitos.find((x) => x.id === id); if (!c) return; if (v == null) delete c[campo]; else c[campo] = v; });
  } else return;
  renderCuadro();
});
function abrirAjustes() {
  const p = P();
  $('#ajDif').checked = p.ajustes.diferencial; $('#ajPat').checked = p.ajustes.pat; $('#ajPaso').value = String(p.paso || 10);
  abrir('#dlgAjustes');
}
$('#ajDif').addEventListener('change', (e) => modelo.mutar((p) => { p.ajustes.diferencial = e.target.checked; }));
$('#ajPat').addEventListener('change', (e) => modelo.mutar((p) => { p.ajustes.pat = e.target.checked; }));
$('#ajPaso').addEventListener('change', (e) => modelo.mutar((p) => { p.paso = parseInt(e.target.value, 10) || 10; }));

function abrirCircuitos() {
  renderCircuitos();
  abrir('#dlgCircuitos');
}
function renderCircuitos() {
  const p = P();
  $('#circuitosHtml').innerHTML = p.circuitos.map((c) => {
    const n = p.puntos.filter((q) => q.circuito === c.id).length;
    return `<div class="circ" data-id="${c.id}"><input type="color" value="${c.color}" data-f="color" aria-label="Color">
      <input type="text" value="${esc(c.nombre)}" data-f="nombre" maxlength="30" aria-label="Nombre">
      <span class="ayuda">${c.tipo} · ${n} pt.</span><button class="btn peligro" data-f="borrar" aria-label="Borrar circuito">✕</button>
      <label class="cab">Cables<input type="text" list="listaCables" value="${esc(c.cables || '')}" placeholder="${esc(CABLEADO_DEFECTO[c.tipo].cables)}" data-f="cables" maxlength="30">${c.cables ? '' : `<button class="btn chip" data-f="sug" data-c="cables">✓ Confirmar</button>`}</label>
      <label class="cab">Caño<input type="text" list="listaCanos" value="${esc(c.cano || '')}" placeholder="${esc(CABLEADO_DEFECTO[c.tipo].cano)}" data-f="cano" maxlength="12">${c.cano ? '' : `<button class="btn chip" data-f="sug" data-c="cano">✓ Confirmar</button>`}</label></div>`;
  }).join('') + (p.circuitos.length ? '' : '<p class="ayuda">Sin circuitos.</p>');
}
$('#circuitosHtml').addEventListener('change', (e) => {
  const row = e.target.closest('.circ'); if (!row) return;
  const f = e.target.dataset.f;
  modelo.mutar((p) => { const c = p.circuitos.find((x) => x.id === row.dataset.id); if (!c) return; if (f === 'color' || f === 'nombre') c[f] = e.target.value.trim() || c[f]; else if (f === 'cables' || f === 'cano') { const v = e.target.value.trim(); if (v) c[f] = v; else delete c[f]; } });
});
$('#circuitosHtml').addEventListener('click', (e) => {
  const sug = e.target.closest('button[data-f="sug"]');
  if (sug) {
    const id = sug.closest('.circ').dataset.id, f = sug.dataset.c;
    modelo.mutar((p) => { const c = p.circuitos.find((x) => x.id === id); if (c) c[f] = cableadoCircuito(c)[f]; });
    renderCircuitos(); return;
  }
  const b = e.target.closest('button[data-f="borrar"]'); if (!b) return;
  const id = b.closest('.circ').dataset.id;
  modelo.mutar((p) => { p.circuitos = p.circuitos.filter((c) => c.id !== id); p.puntos.forEach((q) => { if (q.circuito === id) q.circuito = null; }); });
  renderCircuitos(); toast('Circuito borrado: sus puntos quedaron sin circuito');
});
$('#dlgCircuitos').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-nuevo]'); if (!b) return;
  modelo.mutar((p) => crearCircuito(p, b.dataset.nuevo));
  renderCircuitos();
});
$('#dlgCircuitos').addEventListener('close', () => { actualizarPaleta(); renderProps(); });

// ---------- Maestro ----------
function abrirMaestro() {
  const rev = revisarProyecto(P(), modelo.derivados);
  const faltas = rev.issues.filter((i) => i.severidad === 'falta');
  const avisos = rev.issues.filter((i) => i.severidad === 'aviso' && !i.revisado);
  const revisadas = rev.issues.filter((i) => i.severidad === 'aviso' && i.revisado);
  const item = (i, idx) => `<div class="issue ${i.severidad}${i.revisado ? ' revisado' : ''}"><div class="txt">${i.revisado ? '✔ ' : ''}${esc(i.texto)}<small>${esc(i.ref || '')}${i.revisado ? ' · marcado como revisado' : ''}</small></div><div class="acc">${i.enfocar ? `<button class="btn" data-i="${idx}">${i.clave ? 'Ver' : 'Corregir'}</button>` : ''}${i.clave ? (i.revisado ? `<button class="btn" data-pend="${idx}">Volver a pendiente</button>` : `<button class="btn primario" data-rev="${idx}">✔ Ya revisé</button>`) : ''}</div></div>`;
  let h = rev.grado ? `<p class="resumen">Superficie cubierta ${r1(rev.m2Total)} m² · grado de electrificación <b>${rev.grado.nombre}</b></p>` : '';
  h += rev.conforme ? '<div class="maestro-ok">✅ Proyecto conforme</div>' : `<h3>Faltantes (${faltas.length})</h3>${faltas.map((i) => item(i, rev.issues.indexOf(i))).join('')}`;
  if (avisos.length) h += `<h3>Recomendaciones (${avisos.length})</h3>${avisos.map((i) => item(i, rev.issues.indexOf(i))).join('')}`;
  if (revisadas.length) h += `<details class="revisadas"><summary>Ya revisadas (${revisadas.length})</summary>${revisadas.map((i) => item(i, rev.issues.indexOf(i))).join('')}</details>`;
  $('#maestroHtml').innerHTML = h;
  $('#maestroHtml').__issues = rev.issues;
  abrir('#dlgMaestro');
}
$('#maestroHtml').addEventListener('click', (e) => {
  const marca = e.target.closest('button[data-rev], button[data-pend]');
  if (marca) {
    const clave = $('#maestroHtml').__issues[+(marca.dataset.rev ?? marca.dataset.pend)].clave;
    const revisado = marca.dataset.rev !== undefined;
    modelo.mutar((p) => { const r = { ...(p.revisados || {}) }; if (revisado) r[clave] = true; else delete r[clave]; p.revisados = r; });
    abrirMaestro();
    return;
  }
  const b = e.target.closest('button[data-i]'); if (!b) return;
  const i = $('#maestroHtml').__issues[+b.dataset.i];
  cerrarDialogos();
  corregir(i.enfocar);
});
function corregir(f) {
  if (f.tipo === 'ajustes') { abrirAjustes(); return; }
  if (f.tipo === 'circuitos' || f.tipo === 'circuito') { abrirCircuitos(); return; }
  if (f.tipo === 'ambiente') {
    const a = modelo.derivados.find((x) => x.id === f.id);
    if (a) {
      if (f.abrirDialogo) { encuadrar(bbox(a.poly)); abrirAmbiente(a.id); return; }
      encuadrar(bbox(a.poly));
      S.resalte = a.id; setTimeout(() => { S.resalte = null; pedir(); }, 3500);
    }
  }
  if (f.tipo === 'punto') {
    const q = P().puntos.find((x) => x.id === f.id);
    if (q) { S.sel = { tipo: 'punto', id: q.id }; setTool('sel'); S.sel = { tipo: 'punto', id: q.id }; renderProps(); }
  }
  if (f.herramienta) {
    if (f.herramienta === 'cano') { const q = f.id && P().puntos.find((x) => x.id === f.id); if (q && q.circuito) S.circSel.CANO = q.circuito; S.elecKind = 'cano'; setTool('elec'); }
    else if (f.herramienta === 'tablero' || f.herramienta === 'seccional') { S.elecKind = f.herramienta; setTool('elec'); }
    else if (TIPOS_PUNTO[f.herramienta]) { S.elecKind = f.herramienta; setTool('elec'); } else setTool(f.herramienta);
  }
  pedir();
}

// ---------- PDF ----------
function abrirPdf() {
  const sug = escalaSugerida(P());
  $('#pdfEscala').innerHTML = ESCALAS.map((e) => `<option value="${e}"${e === sug ? ' selected' : ''}>1:${e}</option>`).join('');
  actualizarAvisoPdf();
  abrir('#dlgPdf');
}
function actualizarAvisoPdf() {
  const e = +$('#pdfEscala').value;
  const aj = ajusteEscala(P(), e);
  $('#pdfAviso').textContent = aj.entra ? `A 1:${e} el plano entra en una hoja A4 (${aj.orient === 'portrait' ? 'vertical' : 'horizontal'}).` : `⚠ A 1:${e} el plano no entra en A4: elegí una escala menor.`;
}
$('#pdfEscala').addEventListener('change', actualizarAvisoPdf);
$('#pdfCancelar').addEventListener('click', () => $('#dlgPdf').close());
$('#pdfOk').addEventListener('click', () => {
  const e = +$('#pdfEscala').value;
  $('#dlgPdf').close();
  prepararImpresion(e);
  setTimeout(() => window.print(), 150);
});
export function prepararImpresion(escala) {
  const pag = generarSVGPagina(P(), modelo.derivados, escala);
  const portrait = pag.orient === 'portrait';
  const w = portrait ? 210 : 297, h = portrait ? 297 : 210;
  const cargas = cuadroDeCargas(P());
  const cuadro = htmlCuadroCargas(cargas, false, caidasDeTension(P(), cargas, modelo.derivados));
  $('#printArea').innerHTML =
    `<div class="pagina${portrait ? ' portrait' : ''}" style="height:${h - 1}mm;overflow:hidden">${pag.svg}</div>` +
    `<div class="pagina cargas${portrait ? ' portrait' : ''}" style="height:${h - 1}mm;width:${w}mm"><h2>${esc(P().nombre || 'Proyecto')} — Cuadro de cargas</h2>${cuadro}<p style="font-size:9pt">Herramienta de aprendizaje: no reemplaza el proyecto de un instalador matriculado.</p></div>` +
    `<div class="pagina cargas${portrait ? ' portrait' : ''}" style="min-height:${h - 1}mm;width:${w}mm"><h2>${esc(P().nombre || 'Proyecto')} — Lista de materiales</h2>${htmlMateriales(calcularMateriales(P(), modelo.derivados))}</div>` +
    `<div class="pagina cargas${portrait ? ' portrait' : ''}" style="height:${h - 1}mm;width:${w}mm"><h2>${esc(P().nombre || 'Proyecto')} — Esquema de tablero (EDT)</h2><div style="height:calc(100% - 16mm)">${generarEDT(P(), { fit: true }).svg}</div></div>`;
  $('#pageStyle').textContent = `@page { size: A4 ${portrait ? 'portrait' : 'landscape'}; margin: 0; }`;
  return pag;
}
window.addEventListener('afterprint', () => { $('#printArea').innerHTML = ''; });

// ---------- EDT: esquema de tablero ----------
const vistaEDT = montarEDT({ modelo, descargar });

// ---------- ciclo de vida ----------
// Dentro del sitio con pestañas, Deshacer/Rehacer viven arriba junto a las pestañas (siempre visibles) y la vista Plano/EDT se elige con las pestañas.
const embebido = window.parent !== window;
if (embebido) document.body.classList.add('embebido');
function avisarHistorial() {
  if (embebido) window.parent.postMessage({ tipo: 'historial-estado', deshacer: modelo.puedeDeshacer(), rehacer: modelo.puedeRehacer() }, location.origin);
}
let revT;
modelo.suscribir((razon) => {
  if (razon === 'reemplazo') { S.sel = null; }
  $('#btnUndo').disabled = !modelo.puedeDeshacer();
  $('#btnRedo').disabled = !modelo.puedeRehacer();
  avisarHistorial();
  if (document.activeElement !== $('#nombre')) $('#nombre').value = P().nombre || '';
  clearTimeout(revT);
  revT = setTimeout(() => { actualizarBadge(); if (S.choques) marcarChoques(buscarPisados()); }, 120);
  if (cinta) cinta.actualizar();
  if (S.sel && S.sel.tipo !== 'ambiente' && !(document.activeElement && props.contains(document.activeElement))) renderProps();
  if (S.tool === 'elec') actualizarPaleta();
  pedirClasificarSiHay();
  pedir();
});
function actualizarBadge() {
  const rev = revisarProyecto(P(), modelo.derivados);
  const n = rev.issues.filter((i) => i.severidad === 'falta').length;
  const b = $('#badge');
  b.hidden = false;
  b.textContent = n ? String(n) : '✓';
  b.classList.toggle('ok', !n);
}

function bucle() {
  if (S.dirty) {
    S.dirty = false;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    dibujar(ctx, S.W, S.H, {
      p: P(), derivados: modelo.derivados, v: S.view, sel: S.sel, preview: S.preview, canoTrazo: S.canoTrazo,
      cursor: S.tool === 'muro' || S.tool === 'elec' || S.tool === 'cota' ? S.cursor : null, cotaIni: S.cotaIni, resalte: S.resalte, choques: S.choques,
    });
  }
  requestAnimationFrame(bucle);
}

new ResizeObserver(resize).observe($('#stage'));
window.addEventListener('resize', resize);
if (!modelo.cargarGuardado()) modelo.reemplazar(ejemploCasa(), { historial: false });
$('#nombre').value = P().nombre || '';
$('#btnUndo').disabled = true; $('#btnRedo').disabled = true;
// Catálogo de muebles
$('#selMueble').innerHTML = [...new Set(CATALOGO_MUEBLES.map((m) => m.grupo))].map((g) =>
  `<optgroup label="${g}">${CATALOGO_MUEBLES.filter((m) => m.grupo === g).map((m) => `<option value="${m.id}">${m.nombre} (${m.ancho}×${m.alto})</option>`).join('')}</optgroup>`).join('');
resize();
encuadrar();
setTool('sel');
$('#btnOrto').setAttribute('aria-pressed', String(S.orto));
actualizarBadge();
requestAnimationFrame(bucle);

// Gancho para pruebas automáticas
// ---------- barra superior (cinta) ----------
const CAPAS_TODAS = ['muros', 'cotas', 'ambientes', 'electrico', 'canos', 'muebles'];
cinta = montarCinta({
  ejecutar: ejecutarAccion,
  herramienta: () => S.tool,
  setHerramienta: (h) => elegirHerramienta(h),
  capas: () => ({ ...Object.fromEntries(CAPAS_TODAS.map((c) => [c, true])), ...(P().capas || {}) }),
  setCapa: (id, v) => modelo.mutar((p) => { p.capas = { ...(p.capas || {}), [id]: v }; }),
  mostrarTodasLasCapas: () => modelo.mutar((p) => { p.capas = { ...(p.capas || {}), ...Object.fromEntries(CAPAS_TODAS.map((c) => [c, true])) }; }),
  zoom: (k) => $(k === 'in' ? '#zIn' : k === 'out' ? '#zOut' : '#zFit').click(),
  numeros: () => P().ajustes?.numeros !== false,
  setNumeros: (v) => modelo.mutar((p) => { p.ajustes = { ...(p.ajustes || {}), numeros: v }; }),
  textoRecto: () => P().ajustes?.textoRecto !== false,
  setTextoRecto: (v) => modelo.mutar((p) => { p.ajustes = { ...(p.ajustes || {}), textoRecto: v }; }),
});
window.__cad = { modelo, S, encuadrar, setTool, prepararImpresion, abrirMaestro, abrirCuadro, ejecutarAccion, GRADOS, TIPOS_CIRCUITO };

// Dentro del sitio con pestañas, SED se abre en su pestaña; solo si el CAD se usa suelto se abre en otra ventana.
// El contenedor pide el proyecto actual cada vez que se entra a la pestaña SED.
window.addEventListener('message', (e) => {
  if (e.origin !== location.origin || e.source !== window.parent || window.parent === window) return;
  if (e.data && e.data.tipo === 'historial') {
    if (e.data.accion === 'deshacer') modelo.deshacer(); else if (e.data.accion === 'rehacer') modelo.rehacer();
    return;
  }
  if (e.data && e.data.tipo === 'pedir-historial') { avisarHistorial(); return; }
  if (!e.data || e.data.tipo !== 'pedir-sed') return;
  const u = urlSED(P(), modelo.derivados);
  if (u) window.parent.postMessage({ tipo: 'abrir-sed', hash: new URL(u).hash, auto: true }, location.origin);
  else window.parent.postMessage({ tipo: 'sin-sed' }, location.origin);
});

function abrirEnSED(u) {
  if (window.parent !== window) window.parent.postMessage({ tipo: 'abrir-sed', hash: new URL(u).hash }, location.origin);
  else window.open(u, '_blank', 'noopener');
}

// ---------- instalación como app (PWA) ----------
let promptInstalar = null;
const yaInstalada = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); promptInstalar = e; $('#btnInstalar').hidden = false; });
window.addEventListener('appinstalled', () => { promptInstalar = null; $('#btnInstalar').hidden = true; toast('App instalada'); });
if (/iphone|ipad|ipod/i.test(navigator.userAgent) && !yaInstalada()) $('#btnInstalar').hidden = false;

// listas de sugerencias para los campos de cables y caño
document.body.insertAdjacentHTML('beforeend',
  `<datalist id="listaCanos">${CATALOGO_CANOS.map((t) => `<option value="${t.id}" label="${t.desc}">`).join('')}</datalist><datalist id="listaCables">${TIPOS_CABLES.map((t) => `<option value="${t}">`).join('')}</datalist>`);
