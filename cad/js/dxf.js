// Generador de DXF (ASCII, formato R12/AC1009) escrito a mano. Unidades: cm.
// El eje Y se invierte (en pantalla crece hacia abajo; en CAD hacia arriba).
import { canos, canosConectores, dirMuro, tramosMuro, primitivasAbertura, simbolo, cotaMuro, geometriaCota, puntoEnMuro, ESPESOR, numerosDePuntos, posicionNumero, posicionNumeroLlave } from './plano.js';
import { nombreAmbiente } from './rules.js';
import { primitivasMuebleMundo } from './muebles.js';
import { primitivasEDT } from './edt.js';
import { bbox } from './geometry.js';

export const CAPAS = [
  { nombre: 'MUROS', color: 7 },
  { nombre: 'PUERTAS', color: 3 },
  { nombre: 'VENTANAS', color: 5 },
  { nombre: 'MUEBLES', color: 9 },
  { nombre: 'ELECTRICO', color: 2 },
  { nombre: 'COTAS', color: 1 },
  { nombre: 'TEXTO', color: 8 },
  { nombre: 'EDT', color: 7 },
  { nombre: 'EDT_PE', color: 3 },
];

const f = (n) => (Math.abs(n) < 1e-9 ? 0 : Math.round(n * 1000) / 1000).toString();
const norm360 = (d) => ((d % 360) + 360) % 360;

class Escritor {
  constructor() { this.l = []; }
  par(code, val) { this.l.push(String(code), String(val)); }
  linea(capa, x1, y1, x2, y2) {
    this.par(0, 'LINE'); this.par(8, capa);
    this.par(10, f(x1)); this.par(20, f(-y1)); this.par(30, 0);
    this.par(11, f(x2)); this.par(21, f(-y2)); this.par(31, 0);
  }
  circulo(capa, x, y, r) {
    this.par(0, 'CIRCLE'); this.par(8, capa);
    this.par(10, f(x)); this.par(20, f(-y)); this.par(30, 0); this.par(40, f(r));
  }
  solido(capa, pts) {
    const q = pts.length === 3 ? [pts[0], pts[1], pts[2], pts[2]] : pts;
    this.par(0, 'SOLID'); this.par(8, capa);
    [q[0], q[1], q[3], q[2]].forEach(([x, y], i) => { this.par(10 + i, f(x)); this.par(20 + i, f(-y)); this.par(30 + i, 0); });
  }
  arco(capa, cx, cy, r, a0, delta) {
    const d0 = (-a0 * 180) / Math.PI, d1 = (-(a0 + delta) * 180) / Math.PI;
    const [ini, fin] = delta > 0 ? [d1, d0] : [d0, d1];
    this.par(0, 'ARC'); this.par(8, capa);
    this.par(10, f(cx)); this.par(20, f(-cy)); this.par(30, 0); this.par(40, f(r));
    this.par(50, f(norm360(ini))); this.par(51, f(norm360(fin)));
  }
  texto(capa, x, y, h, s, rotGrados = 0, centrado = true) {
    this.par(0, 'TEXT'); this.par(8, capa);
    this.par(10, f(x)); this.par(20, f(-y)); this.par(30, 0);
    this.par(40, f(h)); this.par(1, limpiar(s));
    if (rotGrados) this.par(50, f(norm360(rotGrados)));
    if (centrado) {
      this.par(72, 1); this.par(11, f(x)); this.par(21, f(-y)); this.par(31, 0); // alineación horizontal centrada
    }
  }
}

const limpiar = (s) => String(s).replace(/[\r\n]+/g, ' ');

function emitirPrimitiva(w, capa, pr, tx = 0, ty = 0) {
  if (pr.t === 'line') w.linea(capa, pr.x1 + tx, pr.y1 + ty, pr.x2 + tx, pr.y2 + ty);
  else if (pr.t === 'circle') w.circulo(capa, pr.x + tx, pr.y + ty, pr.r);
  else if (pr.t === 'poly') w.solido(capa, pr.pts.map(([x, y]) => [x + tx, y + ty]));
  else if (pr.t === 'arc') w.arco(capa, pr.cx + tx, pr.cy + ty, pr.r, pr.a0, pr.delta);
  else if (pr.t === 'text') w.texto(capa, pr.x + tx, pr.y + ty, pr.h, pr.s);
}

export function generarDXF(p, derivados = []) {
  const w = new Escritor();
  // HEADER
  w.par(0, 'SECTION'); w.par(2, 'HEADER');
  w.par(9, '$ACADVER'); w.par(1, 'AC1009');
  w.par(9, '$INSUNITS'); w.par(70, 5); // 5 = centímetros
  w.par(0, 'ENDSEC');
  // TABLES
  w.par(0, 'SECTION'); w.par(2, 'TABLES');
  w.par(0, 'TABLE'); w.par(2, 'LTYPE'); w.par(70, 1);
  w.par(0, 'LTYPE'); w.par(2, 'CONTINUOUS'); w.par(70, 0); w.par(3, 'Solid line'); w.par(72, 65); w.par(73, 0); w.par(40, 0);
  w.par(0, 'ENDTAB');
  w.par(0, 'TABLE'); w.par(2, 'LAYER'); w.par(70, CAPAS.length);
  for (const c of CAPAS) {
    w.par(0, 'LAYER'); w.par(2, c.nombre); w.par(70, 0); w.par(62, c.color); w.par(6, 'CONTINUOUS');
  }
  w.par(0, 'ENDTAB');
  w.par(0, 'ENDSEC');
  // ENTITIES
  w.par(0, 'SECTION'); w.par(2, 'ENTITIES');

  for (const m of p.muros) {
    const { u, n } = dirMuro(m);
    const e = (m.esp || ESPESOR) / 2;
    const L = dirMuro(m).L;
    for (const [s0, s1] of tramosMuro(m, p.aberturas)) {
      const A = puntoEnMuro(m, s0), B = puntoEnMuro(m, s1);
      for (const k of [-e, e]) w.linea('MUROS', A.x + n.x * k, A.y + n.y * k, B.x + n.x * k, B.y + n.y * k);
      if (s0 > 0.01) w.linea('MUROS', A.x - n.x * e, A.y - n.y * e, A.x + n.x * e, A.y + n.y * e);
      if (s1 < L - 0.01) w.linea('MUROS', B.x - n.x * e, B.y - n.y * e, B.x + n.x * e, B.y + n.y * e);
    }
    const c = cotaMuro(m, 28 + e);
    if (p.ajustes?.textoRecto !== false) {
      const mx = (m.x1 + m.x2) / 2, my = (m.y1 + m.y2) / 2, dl = Math.hypot(c.x - mx, c.y - my) || 1;
      const nx = (c.x - mx) / dl, ny = (c.y - my) / dl;
      const kk = Math.max(0, Math.abs(nx) * c.texto.length * 9 * 0.6 / 2 + Math.abs(ny) * 9 / 2 - 9 / 2);
      w.texto('COTAS', c.x + nx * kk, c.y + ny * kk, 9, c.texto, 0);
    } else w.texto('COTAS', c.x, c.y, 9, c.texto, (-c.angulo * 180) / Math.PI);
  }
  // Cotas libres entre puntos
  for (const c of p.cotas || []) {
    const g = geometriaCota(c);
    w.linea('COTAS', g.A.x, g.A.y, g.B.x, g.B.y);
    for (const q of [...g.refs, ...g.marcas]) w.linea('COTAS', q.x1, q.y1, q.x2, q.y2);
    const tx = g.mid.x + g.n.x * g.sg * 8, ty = g.mid.y + g.n.y * g.sg * 8;
    w.texto('COTAS', tx, ty, 9, g.texto, p.ajustes?.textoRecto !== false ? 0 : (-g.ang * 180) / Math.PI);
  }
  for (const o of p.aberturas) {
    const m = p.muros.find((q) => q.id === o.muro);
    if (!m) continue;
    const capa = o.tipo === 'ventana' ? 'VENTANAS' : 'PUERTAS';
    for (const pr of primitivasAbertura(m, o)) emitirPrimitiva(w, capa, pr);
  }
  for (const mu of p.muebles || []) for (const pr of primitivasMuebleMundo(mu)) emitirPrimitiva(w, 'MUEBLES', pr);
  for (const k of canosConectores(p, derivados)) {
    for (const tr of k.tramos) for (let i = 1; i < tr.length; i++) w.linea('ELECTRICO', tr[i - 1].x, tr[i - 1].y, tr[i].x, tr[i].y);
    for (const e of k.etiquetas || []) {
      const recto = p.ajustes?.textoRecto !== false;
      const grados = recto ? 0 : -(e.ang * 180) / Math.PI;
      const dd = (txt) => 7 + (recto ? Math.max(0, Math.abs(e.up.x) * txt.length * 5 * 0.6 / 2 + Math.abs(e.up.y) * 2.5 - 2.5) : 0);
      w.texto('ELECTRICO', e.x + e.up.x * dd(e.cables), e.y + e.up.y * dd(e.cables), 5, e.cables, grados);
      w.texto('ELECTRICO', e.x - e.up.x * dd(e.cano), e.y - e.up.y * dd(e.cano), 5, e.cano, grados);
    }
  }
  if (p.tablero) for (const pr of simbolo('tablero', p.tablero.rot)) emitirPrimitiva(w, 'ELECTRICO', pr, p.tablero.x, p.tablero.y);
  for (const s of p.seccionales || []) for (const pr of simbolo('seccional', s.rot)) emitirPrimitiva(w, 'ELECTRICO', pr, s.x, s.y);
  for (const q of p.puntos) {
    for (const pr of simbolo(q.tipo, q.rot)) emitirPrimitiva(w, 'ELECTRICO', pr, q.x, q.y);
    const c = p.circuitos.find((k) => k.id === q.circuito);
    if (c) w.texto('ELECTRICO', q.x, q.y + 22, 6, c.nombre);
  }
  if (p.ajustes?.numeros !== false) {
    const nums = numerosDePuntos(p, derivados);
    for (const q of p.puntos) {
      const n = nums.get(q.id);
      if (n) { const o = posicionNumeroLlave(p, q); w.texto('ELECTRICO', q.x + o.dx, q.y + o.dy, 7, n); }
    }
  }
  for (const a of derivados) {
    const nombre = a.nombre || nombreAmbiente(a.tipo);
    w.texto('TEXTO', a.anchor.x, a.anchor.y - 12, 14, nombre.toUpperCase());
    w.texto('TEXTO', a.anchor.x, a.anchor.y + 8, 10, `${a.m2.toFixed(2)} m2`.replace('.', ','));
  }
  // EDT: esquema de tablero a la derecha del plano (1 px = 0.6 cm).
  try {
    const caja = p.muros.length ? bbox(p.muros.flatMap((m) => [{ x: m.x1, y: m.y1 }, { x: m.x2, y: m.y2 }])) : null;
    const tx = (caja ? caja.x2 : 0) + 300, ty = caja ? caja.y1 : 0, k = 0.6;
    for (const q of primitivasEDT(p).prims) {
      if (q.t === 'line') w.linea(q.capa, tx + q.x1 * k, ty + q.y1 * k, tx + q.x2 * k, ty + q.y2 * k);
      else w.texto(q.capa, tx + q.x * k, ty + q.y * k, q.h * k, q.s, 0, q.a === 'middle');
    }
  } catch { /* el plano se exporta igual si el esquema no se pudo armar */ }
  w.par(0, 'ENDSEC');
  w.par(0, 'EOF');
  return w.l.join('\r\n') + '\r\n';
}
