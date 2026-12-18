// Modelo del proyecto: estado, historial (deshacer/rehacer), persistencia y ejemplo.
import { detectRooms, pointInPolygon, cm2ToM2 } from './geometry.js';

export const STORAGE_KEY = 'cadelec.proyecto.v1';
export const VERSION = 1;

export function nuevoProyecto(nombre = 'Proyecto nuevo') {
  const p = {
    version: VERSION,
    nombre,
    escala: 50,
    paso: 10,
    ajustes: { diferencial: false, pat: false, textoRecto: true, numeros: true },
    revisados: {}, // avisos del maestro que se verifican a mano y el usuario marcó como «ya revisado»
    config: {},
    muros: [],
    aberturas: [],
    puntos: [],
    muebles: [],
    capas: { muros: true, electrico: true, canos: true, cotas: true, muebles: false, ambientes: true },
    circuitos: [
      { id: 'c1', tipo: 'IUG', nombre: 'IUG 1', color: '#ffd400' },
      { id: 'c2', tipo: 'TUG', nombre: 'TUG 1', color: '#4fc3f7' },
    ],
    ambientes: [],
    seq: 10,
  };
  return p;
}

export const uid = (p, prefijo) => `${prefijo}${p.seq++}`;

/** Normaliza datos importados / cargados. Lanza Error si no es un proyecto válido. */
export function validarProyecto(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.muros) || !Array.isArray(d.puntos)) {
    throw new Error('El archivo no es un proyecto válido.');
  }
  const base = nuevoProyecto();
  const p = { ...base, ...d };
  p.ajustes = { ...base.ajustes, ...(d.ajustes || {}) };
  p.revisados = Object.fromEntries(Object.entries(d.revisados && typeof d.revisados === 'object' ? d.revisados : {}).filter(([k, v]) => v === true && typeof k === 'string').slice(0, 500));
  p.config = { ...base.config, ...(d.config && typeof d.config === 'object' ? d.config : {}) };
  p.capas = { ...base.capas, ...(d.capas || {}) };
  p.aberturas = Array.isArray(d.aberturas) ? d.aberturas : [];
  p.muebles = Array.isArray(d.muebles) ? d.muebles : [];
  p.circuitos = Array.isArray(d.circuitos) ? d.circuitos : base.circuitos;
  p.ambientes = Array.isArray(d.ambientes) ? d.ambientes : [];
  p.seq = Number.isFinite(d.seq) ? d.seq : 1000;
  const num = (v) => Number.isFinite(v);
  p.muros = p.muros.filter((m) => [m.x1, m.y1, m.x2, m.y2].every(num));
  p.puntos = p.puntos.filter((m) => num(m.x) && num(m.y));
  p.cotas = (Array.isArray(d.cotas) ? d.cotas : []).filter((c) => c && c.a && c.b && [c.a.x, c.a.y, c.b.x, c.b.y].every(num)).map((c) => ({ ...c, off: num(c.off) && c.off !== 0 ? c.off : 30 }));
  p.muebles = p.muebles.filter((m) => num(m.x) && num(m.y) && num(m.ancho) && num(m.alto));
  return p;
}

/** Sincroniza `ambientes` con los recintos detectados; conserva tipo/nombre. */
export function sincronizarAmbientes(p) {
  const detectados = detectRooms(p.muros);
  const previos = p.ambientes.slice();
  const usados = new Set();
  const nuevos = [];
  const derivados = detectados.map((d) => {
    let prev = previos.find((a) => !usados.has(a.id) && a.ancla && pointInPolygon(a.ancla, d.poly));
    if (prev) usados.add(prev.id);
    else prev = { id: uid(p, 'a'), tipo: null, nombre: '', omitido: false };
    prev.ancla = d.anchor;
    nuevos.push(prev);
    return {
      id: prev.id, tipo: prev.tipo, nombre: prev.nombre, omitido: !!prev.omitido,
      poly: d.poly, area: d.area, m2: cm2ToM2(d.area), perimetro: d.perimeter,
      anchor: d.anchor,
    };
  });
  p.ambientes = nuevos;
  return derivados;
}

export class Modelo {
  constructor(storage = null) {
    this.storage = storage;
    this.p = nuevoProyecto();
    this.derivados = [];
    this.pasado = [];
    this.futuro = [];
    this.oyentes = new Set();
    this._t = null;
    this.recalcular();
  }

  suscribir(fn) { this.oyentes.add(fn); return () => this.oyentes.delete(fn); }
  _avisar(razon) { for (const fn of this.oyentes) fn(razon); }

  recalcular() { this.derivados = sincronizarAmbientes(this.p); }

  _snap() { return JSON.stringify(this.p); }

  checkpoint() {
    this.pasado.push(this._snap());
    if (this.pasado.length > 120) this.pasado.shift();
    this.futuro.length = 0;
  }

  aplicar(fn) {
    fn(this.p);
    this.recalcular();
    this._guardarLuego();
    this._avisar('cambio');
  }

  mutar(fn) { this.checkpoint(); this.aplicar(fn); }

  puedeDeshacer() { return this.pasado.length > 0; }
  puedeRehacer() { return this.futuro.length > 0; }

  deshacer() {
    if (!this.pasado.length) return;
    this.futuro.push(this._snap());
    this.p = JSON.parse(this.pasado.pop());
    this.recalcular(); this._guardarLuego(); this._avisar('cambio');
  }
  rehacer() {
    if (!this.futuro.length) return;
    this.pasado.push(this._snap());
    this.p = JSON.parse(this.futuro.pop());
    this.recalcular(); this._guardarLuego(); this._avisar('cambio');
  }

  reemplazar(proyecto, { historial = true } = {}) {
    if (historial) this.checkpoint(); else { this.pasado = []; this.futuro = []; }
    this.p = validarProyecto(proyecto);
    this.recalcular(); this._guardarLuego(); this._avisar('reemplazo');
  }

  _guardarLuego() {
    if (!this.storage) return;
    clearTimeout(this._t);
    this._t = setTimeout(() => this.guardar(), 300);
  }
  guardar() {
    if (!this.storage) return;
    try { this.storage.setItem(STORAGE_KEY, JSON.stringify(this.p)); } catch { /* sin espacio */ }
  }
  cargarGuardado() {
    if (!this.storage) return false;
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return false;
      this.p = validarProyecto(JSON.parse(raw));
      this.recalcular();
      return true;
    } catch { return false; }
  }
}

/** Proyecto de ejemplo: departamento de 54 m² (grado mínimo). Medidas en cm. */
export function proyectoEjemplo() {
  const p = nuevoProyecto('Departamento de ejemplo');
  p.escala = 50;
  p.ajustes = { diferencial: true, pat: true };
  p.tablero = { x: 470, y: -60 };
  p.seccionales = [{ id: uid(p, 's'), x: 470, y: 25, rot: 0 }];
  const w = (x1, y1, x2, y2) => p.muros.push({ id: uid(p, 'm'), x1, y1, x2, y2, esp: 15 });
  w(0, 0, 900, 0); w(900, 0, 900, 600); w(900, 600, 0, 600); w(0, 600, 0, 0);
  w(500, 0, 500, 360); w(0, 360, 900, 360);
  w(400, 360, 400, 600); w(650, 360, 650, 600);
  const mid = (i) => p.muros[i].id;
  const ab = (m, pos, ancho, tipo, giro = 1) =>
    p.aberturas.push({ id: uid(p, 'o'), muro: mid(m), pos, ancho, tipo, giro });
  ab(5, 140, 80, 'puerta');
  ab(5, 450, 70, 'puerta');
  ab(5, 775, 80, 'puerta');
  ab(4, 180, 80, 'puerta');
  ab(0, 250, 150, 'ventana');
  ab(0, 700, 120, 'ventana');
  ab(3, 120, 120, 'ventana');
  ab(2, 375, 60, 'ventana');
  ab(2, 125, 100, 'ventana');

  p.circuitos = [
    { id: 'c1', tipo: 'IUG', nombre: 'IUG 1', color: '#ffd400' },
    { id: 'c2', tipo: 'TUG', nombre: 'TUG 1', color: '#4fc3f7' },
    { id: 'c3', tipo: 'TUG', nombre: 'TUG 2', color: '#81c784' },
    { id: 'c4', tipo: 'TUE', nombre: 'TUE 1 (A/A)', color: '#ff7043' },
    { id: 'c5', tipo: 'TUE', nombre: 'TUE 2 (Cocina)', color: '#ba68c8' },
  ];
  const pt = (tipo, x, y, circuito, extra = {}) =>
    p.puntos.push({ id: uid(p, 'p'), tipo, x, y, circuito, ...extra });
  pt('luz', 250, 180, 'c1'); pt('interruptor', 480, 335, 'c1'); pt('combinacion', 20, 335, 'c1');
  pt('toma2', 15, 120, 'c2'); pt('toma2', 250, 345, 'c2'); pt('toma1', 485, 100, 'c2');
  pt('aire', 250, 15, 'c4');
  pt('luz', 700, 180, 'c1'); pt('interruptor', 515, 335, 'c1');
  pt('toma2', 885, 120, 'c3'); pt('toma1', 600, 15, 'c3'); pt('toma1', 800, 15, 'c3');
  pt('cocina', 885, 250, 'c5');
  pt('luz', 200, 480, 'c1'); pt('interruptor', 385, 375, 'c1');
  pt('toma2', 15, 480, 'c2'); pt('toma1', 200, 585, 'c2');
  pt('luz', 525, 480, 'c1'); pt('interruptor', 560, 375, 'c1'); pt('toma1', 635, 480, 'c3');
  pt('luz', 775, 480, 'c1'); pt('interruptor', 665, 375, 'c1'); pt('toma1', 885, 480, 'c3');
  p.ambientes = [
    { id: 'a1', tipo: 'living-comedor', nombre: 'Living-comedor', ancla: { x: 250, y: 180 } },
    { id: 'a2', tipo: 'cocina', nombre: 'Cocina', ancla: { x: 700, y: 180 } },
    { id: 'a3', tipo: 'dormitorio', nombre: 'Dormitorio', ancla: { x: 200, y: 480 } },
    { id: 'a4', tipo: 'bano', nombre: 'Baño', ancla: { x: 525, y: 480 } },
    { id: 'a5', tipo: 'lavadero', nombre: 'Lavadero', ancla: { x: 775, y: 480 } },
  ];
  return p;
}