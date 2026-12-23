// Geometría de dibujo compartida por el lienzo, el DXF y la impresión.
// Todo en centímetros, sistema de pantalla (y hacia abajo).
import { wallLength } from './geometry.js';
import { ambienteDe, lucesDeLlave, analizarIluminacion } from './iluminacion.js';
export { ambienteDe, lucesDeLlave, analizarIluminacion };
import { CABLEADO_DEFECTO, SECCIONES } from './rules.js';
import { cuadroDeCargas } from './loads.js';

export const ESPESOR = 15;

export function dirMuro(m) {
  const L = wallLength(m) || 1;
  const u = { x: (m.x2 - m.x1) / L, y: (m.y2 - m.y1) / L };
  return { L, u, n: { x: -u.y, y: u.x } };
}
export const puntoEnMuro = (m, s) => {
  const { u } = dirMuro(m);
  return { x: m.x1 + u.x * s, y: m.y1 + u.y * s };
};

/** Intervalo [s0,s1] ocupado por una abertura sobre su muro (recortado). */
export function intervaloAbertura(m, o) {
  const { L } = dirMuro(m);
  const s0 = Math.max(0, o.pos - o.ancho / 2);
  const s1 = Math.min(L, o.pos + o.ancho / 2);
  return [s0, s1];
}

/** Tramos macizos del muro (sin aberturas). */
export function tramosMuro(m, aberturas) {
  const { L } = dirMuro(m);
  const huecos = aberturas
    .filter((o) => o.muro === m.id)
    .map((o) => intervaloAbertura(m, o))
    .filter(([a, b]) => b > a)
    .sort((p, q) => p[0] - q[0]);
  const tramos = [];
  let cur = 0;
  for (const [a, b] of huecos) {
    if (a > cur) tramos.push([cur, a]);
    cur = Math.max(cur, b);
  }
  if (cur < L) tramos.push([cur, L]);
  return tramos;
}

/** Primitivas de una puerta o ventana: líneas y arco de giro. */
export function primitivasAbertura(m, o) {
  const { u, n } = dirMuro(m);
  const [s0, s1] = intervaloAbertura(m, o);
  const A = puntoEnMuro(m, s0), B = puntoEnMuro(m, s1);
  const esp = m.esp || ESPESOR;
  const prims = [];
  if (o.tipo === 'ventana') {
    for (const k of [-esp / 2, 0, esp / 2]) {
      prims.push({ t: 'line', x1: A.x + n.x * k, y1: A.y + n.y * k, x2: B.x + n.x * k, y2: B.y + n.y * k });
    }
    return prims;
  }
  const ancho = s1 - s0;
  const g = o.giro === -1 ? -1 : 1; // lado hacia donde abre la hoja
  if (o.corrediza) {
    // Puerta corrediza: hoja fina sobre el vano y guía que se prolonga hacia donde se desliza (flecha).
    const dir = o.espejo ? -1 : 1;
    const kA = esp * 0.12 * g, kB = esp * 0.38 * g, kG = esp * 0.5 * g;
    const at = (P, k) => ({ x: P.x + n.x * k, y: P.y + n.y * k });
    const seg = (a, b) => ({ t: 'line', x1: a.x, y1: a.y, x2: b.x, y2: b.y });
    prims.push(seg(at(A, kA), at(B, kA)), seg(at(A, kB), at(B, kB)), seg(at(A, kA), at(A, kB)), seg(at(B, kA), at(B, kB)));
    const ini = at(dir === 1 ? A : B, kG), fin = at(dir === 1 ? B : A, kG);
    prims.push(seg(ini, { x: fin.x + u.x * ancho * dir, y: fin.y + u.y * ancho * dir }));
    const m = at({ x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 }, esp * 0.25 * g);
    prims.push(seg(m, { x: m.x + u.x * ancho * 0.3 * dir, y: m.y + u.y * ancho * 0.3 * dir }));
    for (const P of [A, B]) prims.push(seg(at(P, -esp / 2), at(P, esp / 2)));
    return prims;
  }
  const hingeAtA = !o.espejo;
  const H = hingeAtA ? A : B;
  const closed = hingeAtA ? u : { x: -u.x, y: -u.y };
  const open = { x: n.x * g, y: n.y * g };
  const tip = { x: H.x + open.x * ancho, y: H.y + open.y * ancho };
  prims.push({ t: 'line', x1: H.x, y1: H.y, x2: tip.x, y2: tip.y });
  const a0 = Math.atan2(closed.y, closed.x);
  let delta = Math.atan2(open.y, open.x) - a0;
  while (delta > Math.PI) delta -= 2 * Math.PI;
  while (delta < -Math.PI) delta += 2 * Math.PI;
  prims.push({ t: 'arc', cx: H.x, cy: H.y, r: ancho, a0, delta });
  // Jambas
  for (const P of [A, B]) {
    prims.push({ t: 'line', x1: P.x - n.x * esp / 2, y1: P.y - n.y * esp / 2, x2: P.x + n.x * esp / 2, y2: P.y + n.y * esp / 2 });
  }
  return prims;
}

/** Primitivas del símbolo eléctrico, centradas en (0,0). */
/** Simbolo de tomacorriente: arco tipo Omega con patas. */
/** Camino SVG (d) de una primitiva arc, escalada por k. */
export function arcoSVG(pr, k = 1) {
  const x1 = pr.cx + pr.r * Math.cos(pr.a0), y1 = pr.cy + pr.r * Math.sin(pr.a0);
  const a1 = pr.a0 + pr.delta;
  const x2 = pr.cx + pr.r * Math.cos(a1), y2 = pr.cy + pr.r * Math.sin(a1);
  const n = (v) => Math.round(v * k * 100) / 100;
  return `M ${n(x1)} ${n(y1)} A ${n(pr.r)} ${n(pr.r)} 0 ${Math.abs(pr.delta) > Math.PI ? 1 : 0} ${pr.delta > 0 ? 1 : 0} ${n(x2)} ${n(y2)}`;
}

const LANE = 3.5; // separacion entre carriles de circuitos distintos (cm)

function grafoParedes(muros, puntos) {
  const nodos = [], idx = new Map();
  const nodo = (x, y) => {
    const k = `${Math.round(x * 2)},${Math.round(y * 2)}`;
    if (!idx.has(k)) { idx.set(k, nodos.length); nodos.push({ x, y, ady: [] }); }
    return idx.get(k);
  };
  const proy = (m, q) => {
    const { L, u } = dirMuro(m);
    const s = Math.max(0, Math.min(L, (q.x - m.x1) * u.x + (q.y - m.y1) * u.y));
    const x = m.x1 + u.x * s, y = m.y1 + u.y * s;
    return { s, x, y, d: Math.hypot(q.x - x, q.y - y) };
  };
  const sobre = muros.map(() => []);
  muros.forEach((m, i) => {
    const { L } = dirMuro(m);
    sobre[i].push({ s: 0, n: nodo(m.x1, m.y1) }, { s: L, n: nodo(m.x2, m.y2) });
  });
  // Encuentros en T: el extremo de un muro apoyado en el medio de otro.
  muros.forEach((m, i) => muros.forEach((o, j) => {
    if (i === j) return;
    for (const [x, y] of [[o.x1, o.y1], [o.x2, o.y2]]) {
      const r = proy(m, { x, y });
      if (r.d < 1.5 && r.s > 1.5 && r.s < dirMuro(m).L - 1.5) sobre[i].push({ s: r.s, n: nodo(x, y) });
    }
  }));
  const asign = new Map();
  for (const q of puntos) {
    let b = null;
    muros.forEach((m, i) => { const r = proy(m, q); if (!b || r.d < b.r.d) b = { i, r }; });
    const n = nodo(b.r.x, b.r.y);
    sobre[b.i].push({ s: b.r.s, n });
    asign.set(q, n);
  }
  sobre.forEach((lst) => {
    lst.sort((a, b) => a.s - b.s);
    for (let k = 1; k < lst.length; k++) {
      const a = lst[k - 1].n, b = lst[k].n;
      if (a === b) continue;
      const d = Math.hypot(nodos[a].x - nodos[b].x, nodos[a].y - nodos[b].y);
      nodos[a].ady.push([b, d]); nodos[b].ady.push([a, d]);
    }
  });
  return { nodos, asign };
}

/** Camino minimo por las paredes desde cualquier nodo de `fuentes` hasta `destino`. */
function caminoPared(g, fuentes, destino) {
  const n = g.nodos.length;
  const dist = new Array(n).fill(Infinity), prev = new Array(n).fill(-1), hecho = new Array(n).fill(false);
  fuentes.forEach((s) => { dist[s] = 0; });
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!hecho[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0) return null;
    if (u === destino) break;
    hecho[u] = true;
    for (const [v, d] of g.nodos[u].ady) if (dist[u] + d < dist[v]) { dist[v] = dist[u] + d; prev[v] = u; }
  }
  const path = [];
  for (let v = destino; v !== -1; v = prev[v]) path.push(v);
  return { path: path.reverse(), d: dist[destino] };
}

/** Desplaza una poligonal lateralmente `off` cm (esquinas con inglete). */
function desplazar(pts, off) {
  if (pts.length < 2 || !off) return pts.map((q) => ({ x: q.x, y: q.y }));
  const nor = [];
  for (let i = 1; i < pts.length; i++) {
    const dx = pts[i].x - pts[i - 1].x, dy = pts[i].y - pts[i - 1].y, l = Math.hypot(dx, dy) || 1;
    nor.push({ x: -dy / l, y: dx / l });
  }
  return pts.map((q, i) => {
    const a = nor[Math.max(0, i - 1)], b = nor[Math.min(nor.length - 1, i)];
    const den = 1 + a.x * b.x + a.y * b.y;
    const m = den > 0.2 ? { x: (a.x + b.x) / den, y: (a.y + b.y) / den } : a;
    return { x: q.x + m.x * off, y: q.y + m.y * off };
  });
}

/** Redondea las esquinas de una poligonal con curvas suaves de radio r. */
function redondear(pts, r = 14) {
  if (pts.length < 3) return pts;
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1], b = pts[i], c = pts[i + 1];
    const d1 = Math.hypot(a.x - b.x, a.y - b.y) || 1, d2 = Math.hypot(c.x - b.x, c.y - b.y) || 1;
    const r1 = Math.min(r, d1 / 2), r2 = Math.min(r, d2 / 2);
    const p1 = { x: b.x + (a.x - b.x) / d1 * r1, y: b.y + (a.y - b.y) / d1 * r1 };
    const p2 = { x: b.x + (c.x - b.x) / d2 * r2, y: b.y + (c.y - b.y) / d2 * r2 };
    for (let k = 0; k <= 6; k++) {
      const u = k / 6, w = 1 - u;
      out.push({ x: w * w * p1.x + 2 * w * u * b.x + u * u * p2.x, y: w * w * p1.y + 2 * w * u * b.y + u * u * p2.y });
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

const largoPoli = (pts) => pts.reduce((s, q, i) => (i ? s + Math.hypot(q.x - pts[i - 1].x, q.y - pts[i - 1].y) : 0), 0);

/** Punto a distancia `s` a lo largo de la poligonal. */
function puntoA(pts, s) {
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (acc + l >= s && l > 0) { const f = (s - acc) / l; return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f }; }
    acc += l;
  }
  return pts[pts.length - 1];
}

/** Cableado del circuito: texto de conductores y tipo de cano (editables, con valores por defecto). */
export function cableadoCircuito(c) {
  let d = CABLEADO_DEFECTO[c.tipo] || CABLEADO_DEFECTO.IUG;
  // ACU / OCE: el calibre lo elige el proyectista; si fijó la protección, la sección acompaña (la mínima que la soporta)
  if ((c.tipo === 'ACU' || c.tipo === 'OCE') && c.proteccion > 0) {
    const s = SECCIONES.find((x) => x.iz >= c.proteccion) || SECCIONES[SECCIONES.length - 1];
    d = { ...d, cables: `2 x ${String(s.mm2).replace('.', ',')} + PE` };
  }
  return { cables: (c.cables || '').trim() || d.cables, cano: (c.cano || '').trim() || d.cano };
}


/** Puntos de curvatura guardados de un caño: lista de 0, 1 o 2 puntos (un solo punto {x,y} es el formato anterior). */
export function viasDeCano(p, id) {
  const v = (p.viasTramo || {})[id];
  const ok = (q) => q && Number.isFinite(q.x) && Number.isFinite(q.y);
  if (Array.isArray(v)) return v.filter(ok).slice(0, 2);
  return ok(v) ? [v] : [];
}

/**
 * Los dos puntos con los que se curva un caño (se arrastran): los ya definidos o, si no hay, los que dividen el
 * recorrido en tres partes. Devuelve null si el caño no admite puntos propios (caño manual con varios puntos).
 */
export function puntosCurvaCano(p, derivados, id) {
  for (const k of canos(p, derivados)) {
    const i = k.claves.indexOf(id);
    if (i < 0) continue;
    const manual = (p.canerias || []).find((m) => m.id === id);
    if (manual && manual.pts.length > 2) return null;
    const vs = viasDeCano(p, id), t = k.tramos[i], n = t[t.length - 1];
    if (vs.length >= 2) return [{ x: vs[0].x, y: vs[0].y, definido: true }, { x: vs[1].x, y: vs[1].y, definido: true }];
    if (vs.length === 1) return [{ x: vs[0].x, y: vs[0].y, definido: true }, { x: (vs[0].x + n.x) / 2, y: (vs[0].y + n.y) / 2, definido: false }];
    const L = largoPoli(t), a1 = puntoA(t, L / 3), a2 = puntoA(t, (2 * L) / 3);
    return [{ x: a1.x, y: a1.y, definido: false }, { x: a2.x, y: a2.y, definido: false }];
  }
  return null;
}

/**
 * Números chicos que identifican qué llave enciende qué luz: Map(id del punto → texto). La llave y las luces que enciende
 * llevan el mismo número. Solo incluye los puntos que tienen número.
 */
export function numerosDePuntos(p, derivados = []) {
  const a = analizarIluminacion(p, derivados), m = new Map();
  for (const [id, x] of a.llaves) if (x.num) m.set(id, x.num);
  for (const [id, x] of a.luces) if (x.num) m.set(id, x.num);
  return m;
}
/** Dónde va el número chico respecto del símbolo (cm): las llaves lo llevan abajo a la izquierda y las luces arriba a la derecha. */
/**
 * Posición del número de una llave dentro de un grupo de llaves juntas: cada número va sobre su propia llave,
 * perpendicular a la fila (del lado del número por defecto), para que no se superpongan.
 */
export function posicionNumeroLlave(p, q) {
  const base = posicionNumero(q.tipo);
  // Llaves en el mismo punto: el número va en la punta de su propia palanca (la base apunta a −45°).
  if (p.puntos.some((x) => x !== q && (x.tipo === 'interruptor' || x.tipo === 'combinacion') && Math.hypot(x.x - q.x, x.y - q.y) < 1)) {
    const a0 = -Math.PI / 4 + ((q.rot || 0) * Math.PI) / 180;
    const otras = p.puntos.filter((x) => x !== q && Math.hypot(x.x - q.x, x.y - q.y) >= 1 && Math.hypot(x.x - q.x, x.y - q.y) < 90);
    // Se prefiere la punta de la palanca; si hay otra boca de por medio, el número se corre hacia el lado libre.
    let mejor = null;
    for (const a of [a0, a0 + Math.PI, a0 + Math.PI / 2, a0 - Math.PI / 2]) {
      const c = { dx: Math.cos(a) * 31, dy: Math.sin(a) * 31 };
      const d = otras.reduce((m, x) => Math.min(m, Math.hypot(x.x - (q.x + c.dx), x.y - (q.y + c.dy))), Infinity);
      if (d >= 26) return c;
      if (!mejor || d > mejor.d) mejor = { c, d };
    }
    return mejor.c;
  }
  const grupo = p.puntos.filter((x) => (x.tipo === 'interruptor' || x.tipo === 'combinacion') && Math.hypot(x.x - q.x, x.y - q.y) < CERCA_LLAVES);
  if (grupo.length < 2) return base;
  // eje de la fila (de las dos llaves más alejadas) y su normal
  let a = grupo[0], b = grupo[1], mx = -1;
  for (const i of grupo) for (const j of grupo) { const d = Math.hypot(i.x - j.x, i.y - j.y); if (d > mx) { mx = d; a = i; b = j; } }
  const L = mx || 1, u = { x: (b.x - a.x) / L, y: (b.y - a.y) / L }, n = { x: -u.y, y: u.x };
  const sg = n.x * base.dx + n.y * base.dy >= 0 ? 1 : -1;
  return { dx: n.x * sg * 22, dy: n.y * sg * 22 };
}
export const posicionNumero = (tipo) => (tipo === 'interruptor' || tipo === 'combinacion' ? { dx: -15, dy: 15 } : { dx: 15, dy: -15 });

/** Cuánto hay que correr un texto horizontal para que no pise la línea a la que acompaña (up = perpendicular unitaria). */
export function corrimientoTexto(up, anchoTexto, altoTexto) {
  return Math.abs(up.x) * anchoTexto / 2 + Math.abs(up.y) * altoTexto / 2;
}

/** Cableado sugerido de la alimentación tablero principal → seccional (según el interruptor general). [aproximado] */
export function cableadoAlimentacion(p) {
  const cg = cuadroDeCargas(p);
  const sec = SECCIONES.find((s) => s.mm2 >= 4 && s.iz >= cg.general) || SECCIONES[SECCIONES.length - 1];
  return {
    cables: `${cg.trifasico ? 4 : 2} x ${String(sec.mm2).replace('.', ',')} + PE`,
    cano: sec.mm2 <= 4 ? 'RS22' : sec.mm2 <= 6 ? 'RS25' : 'RS32',
  };
}

/**
 * Canos (conductos) por circuito, con curvas suaves y un carril propio por circuito.
 *  - IUG: primero se conectan los centros (bocas de luz) entre si y desde cada centro se baja a las llaves.
 *  - TUG/TUE (tomas): van por las paredes (no por el centro ni por el techo), siguiendo los muros desde el tablero.
 * Devuelve [{circuito, color, nombre, tramos:[[{x,y},...]], largo, etiqueta}] (largo en cm).
 * etiqueta = {x, y, ang, up, cables, cano}: punto medio del tramo mas largo, angulo legible y normal "hacia arriba".
 */
/** Llaves a menos de esta distancia (cm) están en la misma boca y comparten caja: un solo caño las alimenta. */
export const CERCA_LLAVES = 12;
export function canos(p, derivados = []) {
  const out = [];
  const nc = p.circuitos.length;
  const curva = (a, e, n) => {
    const hacia = (from, to, r) => { const d = Math.hypot(to.x - from.x, to.y - from.y) || 1; const f = Math.min(0.5, r / d); return { x: from.x + (to.x - from.x) * f, y: from.y + (to.y - from.y) * f }; };
    const m1 = hacia(e, a, 45), m2 = hacia(e, n, 45);
    const pts = [a];
    const S = 10;
    for (let i = 0; i <= S; i++) { const u = i / S, w = 1 - u; pts.push({ x: w * w * m1.x + 2 * w * u * e.x + u * u * m2.x, y: w * w * m1.y + 2 * w * u * e.y + u * u * m2.y }); }
    pts.push(n);
    return pts;
  };
  const todos = p.puntos.filter((q) => q.circuito && p.circuitos.some((c) => c.id === q.circuito));
  const porPared = (p.muros || []).length > 0;
  const raiz0 = raizCanos(p);
  const g = porPared ? grafoParedes(p.muros, [...todos.filter((q) => (p.circuitos.find((c) => c.id === q.circuito) || {}).tipo !== 'IUG'), ...(raiz0 ? [raiz0] : [])]) : null;
  const usadas = [];
  let carrilPared = 0;
  p.circuitos.forEach((c, idx) => {
    const pts = p.puntos.filter((q) => q.circuito === c.id);
    const manuales = (p.canerias || []).filter((m) => m.circuito === c.id && m.pts && m.pts.length > 1);
    if (!pts.length && !manuales.length) return;
    const off = (idx - (nc - 1) / 2) * LANE;
    const man = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    const tramos = [], claves = [];
    let largo = 0;
    if (!pts.length) {
      // solo canos manuales
    } else if (c.tipo !== 'IUG' && g) {
      // Contorno de las paredes por el lado donde estan las bocas (a la altura de la cara del muro).
      const ref = { x: pts.reduce((s, q) => s + q.x, 0) / pts.length, y: pts.reduce((s, q) => s + q.y, 0) / pts.length };
      const dist0 = ESPESOR / 2 + 3 + carrilPared * 22;
      let kTramo = 0;
      carrilPared++;
      const resto = [...pts];
      const arbol = new Set();
      const dueno = new Map();
      if (raiz0) { arbol.add(g.asign.get(raiz0)); dueno.set(g.asign.get(raiz0), raiz0); }
      else { const q0 = resto.shift(); arbol.add(g.asign.get(q0)); dueno.set(g.asign.get(q0), q0); }
      while (resto.length) {
        let mejor = null;
        resto.forEach((q, i) => { const r = caminoPared(g, arbol, g.asign.get(q)); if (r && (!mejor || r.d < mejor.r.d)) mejor = { i, r }; });
        if (!mejor) break; // sin muros que lleguen: queda sin conectar (se avisa y se agrega un cano manual)
        const q = resto.splice(mejor.i, 1)[0];
        const pa = mejor.r.path.map((k) => g.nodos[k]);
        const ult = pa[pa.length - 1];
        if (Math.hypot(ult.x - q.x, ult.y - q.y) > 250) continue; // demasiado lejos de un muro: se avisa
        const org = dueno.get(mejor.r.path[0]);
        const dist = dist0 + (kTramo++ % 5) * 4; // cada caño en su propio carril: se superponen en la pared sin fundirse en uno solo
        const poli = [{ x: org.x, y: org.y }, ...contornoPared(pa, dist, ref), { x: q.x, y: q.y }];
        tramos.push(redondear(poli)); claves.push(q.id);
        largo += largoPoli(poli);
        arbol.add(g.asign.get(q)); dueno.set(g.asign.get(q), q); // solo se deriva desde bocas, nunca desde el medio de un cano
      }
    } else {
      const esLlave = (q) => q.tipo === 'interruptor' || q.tipo === 'combinacion';
      const centros = pts.filter((q) => !esLlave(q)), llaves = pts.filter(esLlave);
      const analisis = analizarIluminacion(p, derivados);
      const porCentros = c.tipo === 'IUG' && centros.length > 0;
      const nodos = (porCentros ? centros : pts).map((q) => ({ x: q.x, y: q.y, id: q.id }));
      const raiz = raiz0 ? { x: raiz0.x, y: raiz0.y } : nodos.shift();
      const dentro = [raiz];
      while (nodos.length) {
        let mejor = null;
        nodos.forEach((n, i) => dentro.forEach((d) => { const m = man(n, d); if (!mejor || m < mejor.m) mejor = { i, d, m }; }));
        const n = nodos.splice(mejor.i, 1)[0];
        const a = mejor.d;
        const esquina = idx % 2 ? { x: a.x + off * 2, y: n.y + off * 2 } : { x: n.x + off * 2, y: a.y + off * 2 };
        tramos.push(curva(a, esquina, n)); claves.push(n.id);
        largo += mejor.m;
        dentro.push(n);
      }
      if (porCentros) {
        const hechas = new Set();
        const zDe = (l) => {
          const ids = (analisis.llaves.get(l.id) || { luces: [] }).luces;
          return centros.filter((c) => ids.includes(c.id)).reduce((m, c) => (!m || man(l, c) < man(l, m) ? c : m), null);
        };
        for (const l of llaves) {
          // La llave va al centro de su habitación (no al más cercano), sin necesidad de un caño dibujado a mano.
          const z = zDe(l);
          if (!z) continue;
          // Llaves juntas que van al mismo centro (hasta 3 en el mismo punto): comparten caja y caño, que llega a la primera del grupo.
          const ancla = llaves.find((x) => Math.hypot(x.x - l.x, x.y - l.y) < CERCA_LLAVES && zDe(x) === z) || l;
          const clave = `${z.id}|${ancla.id}`;
          if (hechas.has(clave)) continue;
          hechas.add(clave);
          const b = { z, m: man(ancla, z) };
          const esquina = idx % 2 ? { x: b.z.x + off * 2, y: ancla.y } : { x: ancla.x, y: b.z.y + off * 2 };
          tramos.push(curva({ x: b.z.x, y: b.z.y }, esquina, { x: ancla.x, y: ancla.y })); claves.push(ancla.id);
          largo += b.m;
        }
      }
    }
    for (const m of manuales) { tramos.push(redondear(m.pts.map((q) => ({ x: q.x, y: q.y })))); claves.push(m.id); largo += largoPoli(m.pts); }
    // Punto medio: el usuario puede arrastrar un punto intermedio para curvar el caño (p.viasTramo[idDelCaño]).
    claves.forEach((id, i) => {
      const vs = viasDeCano(p, id);
      if (!vs.length || tramos[i].length < 2) return;
      const t = tramos[i], a = t[0], n = t[t.length - 1];
      largo -= largoPoli(t);
      tramos[i] = redondear([{ x: a.x, y: a.y }, ...vs.map((v) => ({ x: v.x, y: v.y })), { x: n.x, y: n.y }], 30);
      largo += largoPoli(tramos[i]);
    });
    const base = cableadoCircuito(c);
    const cabl = (i) => { const o = (p.cablesTramo || {})[claves[i]] || {}; return { cables: (o.cables || '').trim() || base.cables, cano: (o.cano || '').trim() || base.cano }; };
    const mkEtq = (t, L, f, i) => {
      const pos = puntoA(t, L * f);
      const a = puntoA(t, Math.max(0, L * f - 20)), b = puntoA(t, Math.min(L, L * f + 20));
      let ang = Math.atan2(b.y - a.y, b.x - a.x);
      if (ang > Math.PI / 2 || ang <= -Math.PI / 2) ang += Math.PI;
      ang = Math.atan2(Math.sin(ang), Math.cos(ang));
      return { x: pos.x, y: pos.y, ang, up: { x: Math.sin(ang), y: -Math.cos(ang) }, ...cabl(i) };
    };
    // Etiqueta: sobre el tramo mas largo que no choque con etiquetas de otros circuitos.
    let etiqueta = null, ppal = -1;
    const cand = tramos.map((t, i) => ({ t, i, L: largoPoli(t) })).filter((o) => o.L > 25).sort((a, b) => b.L - a.L);
    let mejorOpc = null;
    for (const o of cand) {
      for (const f of [0.5, 0.35, 0.65, 0.25, 0.75]) {
        const pos = puntoA(o.t, o.L * f);
        const malo = (usadas.some((u) => Math.hypot(u.x - pos.x, u.y - pos.y) < 110) ? 2 : 0)
          + (p.puntos.some((q) => Math.hypot(q.x - pos.x, q.y - pos.y) < 40) || (raiz0 && Math.hypot(raiz0.x - pos.x, raiz0.y - pos.y) < 40) ? 1 : 0);
        if (!mejorOpc || malo < mejorOpc.malo || (malo === mejorOpc.malo && o.L > mejorOpc.o.L)) mejorOpc = { o, f, pos, malo };
      }
    }
    const etiquetas = [];
    if (mejorOpc) {
      const { o, f, pos } = mejorOpc;
      etiqueta = mkEtq(o.t, o.L, f, o.i); ppal = o.i;
      etiquetas.push(etiqueta);
      usadas.push(pos);
    }
    // Tramos con cables/cano propios: llevan su propia etiqueta.
    tramos.forEach((t, i) => {
      const o = (p.cablesTramo || {})[claves[i]];
      const L = largoPoli(t);
      // Un caño al que se le confirmó o escribió un dato se rotula siempre, aunque coincida con el del circuito.
      if (i !== ppal && o && ((o.cables || '').trim() || (o.cano || '').trim()) && L > 25) etiquetas.push(mkEtq(t, L, 0.5, i));
    });
    out.push({ circuito: c.id, color: c.color, nombre: c.nombre, tramos, claves, largo, etiqueta, etiquetas });  });
  // Alimentacion: del tablero principal (afuera) al seccional (adentro).
  const seccional = (p.seccionales || [])[0];
  if (p.tablero && seccional) {
    const a = { x: p.tablero.x, y: p.tablero.y }, b = { x: seccional.x, y: seccional.y };
    const vas = viasDeCano(p, 'alimentacion');
    const t = vas.length ? redondear([a, ...vas.map((v) => ({ x: v.x, y: v.y })), b], 30) : [a, b], L = largoPoli(t);
    const d = cableadoAlimentacion(p), o = (p.cablesTramo || {}).alimentacion || {};
    const pos = puntoA(t, L / 2), ang0 = Math.atan2(b.y - a.y, b.x - a.x);
    const ang = Math.atan2(Math.sin(ang0 > Math.PI / 2 || ang0 <= -Math.PI / 2 ? ang0 + Math.PI : ang0), Math.cos(ang0 > Math.PI / 2 || ang0 <= -Math.PI / 2 ? ang0 + Math.PI : ang0));
    const et = { x: pos.x, y: pos.y, ang, up: { x: Math.sin(ang), y: -Math.cos(ang) }, cables: (o.cables || '').trim() || d.cables, cano: (o.cano || '').trim() || d.cano };
    out.push({ circuito: null, color: '#9aa4ad', nombre: 'Alimentación', tramos: [t], claves: ['alimentacion'], largo: L, etiqueta: L > 25 ? et : null, etiquetas: L > 25 ? [et] : [] });
  }
  return out;
}

/** Cada caja tiene 5 conectores (bocas de entrada) a 72°: cada caño que llega usa el suyo y no se juntan. */
export const CONECTORES = 5;
export const RADIO_CONECTOR = 10;
export const anguloConector = (k) => -Math.PI / 2 + (k * 2 * Math.PI) / CONECTORES;

/**
 * Igual que canos(), pero los extremos que llegan a una caja se reparten entre sus 5 conectores (radio RADIO_CONECTOR).
 * Cada extremo repartido lleva `punto` (id de la caja), `slot` (0–4) y `ang`. Es solo para dibujar y exportar:
 * la edición de caños sigue usando canos().
 */
export function canosConectores(p, derivados = []) {
  const clon = canos(p, derivados).map((k) => ({ ...k, tramos: k.tramos.map((t) => t.map((q) => ({ ...q }))) }));
  const porPunto = new Map();
  for (const k of clon) {
    if (!k.circuito) continue;
    const pts = p.puntos.filter((q) => q.circuito === k.circuito);
    for (const t of k.tramos) {
      if (t.length < 2) continue;
      for (const fin of [0, t.length - 1]) {
        const e = t[fin];
        let mejor = null;
        for (const q of pts) { const d = Math.hypot(e.x - q.x, e.y - q.y); if (!mejor || d < mejor.d) mejor = { d, q }; }
        if (!mejor || mejor.d > 30) continue;
        const vecino = t[fin === 0 ? Math.min(3, t.length - 1) : Math.max(t.length - 4, 0)];
        const lista = porPunto.get(mejor.q.id) || [];
        lista.push({ t, fin, q: mejor.q, ang: Math.atan2(vecino.y - mejor.q.y, vecino.x - mejor.q.x) });
        porPunto.set(mejor.q.id, lista);
      }
    }
  }
  const dif = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  for (const lista of porPunto.values()) {
    lista.sort((a, b) => a.ang - b.ang);
    const libres = new Set([0, 1, 2, 3, 4]);
    for (const it of lista) {
      if (!libres.size) for (let k = 0; k < CONECTORES; k++) libres.add(k);
      let k0 = null;
      for (const k of libres) if (k0 === null || dif(anguloConector(k), it.ang) < dif(anguloConector(k0), it.ang)) k0 = k;
      libres.delete(k0);
      const a = anguloConector(k0);
      it.t[it.fin] = { ...it.t[it.fin], x: it.q.x + RADIO_CONECTOR * Math.cos(a), y: it.q.y + RADIO_CONECTOR * Math.sin(a), punto: it.q.id, slot: k0, ang: a };
    }
  }
  return clon;
}

/** Origen de los circuitos: el primer tablero seccional (adentro de la casa) o, si no hay, el principal. */
export function raizCanos(p) {
  return (p.seccionales || [])[0] || p.tablero || null;
}

/** Desplaza el camino de paredes hasta la cara del muro, del lado de `ref` (esquinas con inglete). */
function contornoPared(pa, dist, ref) {
  if (pa.length < 2) return pa.map((q) => ({ x: q.x, y: q.y }));
  const rs = [];
  for (let i = 1; i < pa.length; i++) {
    const a = pa[i - 1], b = pa[i];
    const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1;
    let nx = -dy / l, ny = dx / l;
    if (nx * (ref.x - (a.x + b.x) / 2) + ny * (ref.y - (a.y + b.y) / 2) < 0) { nx = -nx; ny = -ny; }
    rs.push({ a: { x: a.x + nx * dist, y: a.y + ny * dist }, b: { x: b.x + nx * dist, y: b.y + ny * dist }, d: { x: dx / l, y: dy / l } });
  }
  const out = [rs[0].a];
  for (let i = 1; i < rs.length; i++) {
    const r1 = rs[i - 1], r2 = rs[i];
    const cr = r1.d.x * r2.d.y - r1.d.y * r2.d.x;
    let pt = null;
    if (Math.abs(cr) > 1e-3) {
      const t = ((r2.a.x - r1.a.x) * r2.d.y - (r2.a.y - r1.a.y) * r2.d.x) / cr;
      pt = { x: r1.a.x + r1.d.x * t, y: r1.a.y + r1.d.y * t };
      if (Math.hypot(pt.x - pa[i].x, pt.y - pa[i].y) > dist * 4) pt = null;
    }
    out.push(pt || r1.b);
  }
  out.push(rs[rs.length - 1].b);
  return out;
}

function distPoli(q, pts) {
  let m = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / l2));
    m = Math.min(m, Math.hypot(q.x - a.x - dx * t, q.y - a.y - dy * t));
  }
  return pts.length === 1 ? Math.hypot(q.x - pts[0].x, q.y - pts[0].y) : m;
}

/**
 * Verifica que todas las bocas de un circuito esten unidas al tablero por canos (automaticos o manuales).
 * Devuelve { sinTablero, sinSeccional, sueltos:[{id, circuito}] }.
 */
export function verificarCanos(p, derivados = []) {
  const raiz = raizCanos(p);
  const res = { sinTablero: !p.tablero, sinSeccional: !(p.seccionales || []).length, sueltos: [] };
  if (!raiz) return res;
  const TOL = 30;
  for (const k of canos(p, derivados)) {
    if (!k.circuito) continue;
    const tr = k.tramos, n = tr.length;
    const padre = tr.map((_, i) => i);
    const raizDe = (i) => { while (padre[i] !== i) { padre[i] = padre[padre[i]]; i = padre[i]; } return i; };
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const ext = (t) => [t[0], t[t.length - 1]];
      if (ext(tr[i]).some((e) => distPoli(e, tr[j]) <= TOL) || ext(tr[j]).some((e) => distPoli(e, tr[i]) <= TOL)) padre[raizDe(i)] = raizDe(j);
    }
    const conectados = new Set(tr.map((t, i) => (distPoli(raiz, t) <= 45 ? raizDe(i) : -1)).filter((x) => x >= 0));
    for (const q of p.puntos.filter((x) => x.circuito === k.circuito)) {
      if (!tr.some((t, i) => conectados.has(raizDe(i)) && distPoli(q, t) <= 15)) {
        // Una llave junto a otra del mismo circuito comparte su caja (y su caño).
        const esLl = (x) => x.tipo === 'interruptor' || x.tipo === 'combinacion';
        const vecinaConectada = esLl(q) && p.puntos.some((x) => x !== q && x.circuito === k.circuito && esLl(x) && Math.hypot(x.x - q.x, x.y - q.y) < CERCA_LLAVES
          && tr.some((t, i) => conectados.has(raizDe(i)) && distPoli(x, t) <= 15));
        if (!vecinaConectada) res.sueltos.push({ id: q.id, circuito: k.circuito, tipo: q.tipo });
      }
    }
  }
  return res;
}

/** Boca de toma (IRAM 2010): arco abierto abajo, con patas horizontales (como una omega); TUE = con la mitad izquierda pintada. */
function bocaToma(cx, r, y, lleno) {
  const a0 = (140 * Math.PI) / 180, delta = (260 * Math.PI) / 180;
  const px = r * Math.cos(a0), py = y + r * Math.sin(a0);
  const out = [
    { t: 'arc', cx, cy: y, r, a0, delta },
    { t: 'line', x1: cx + px, y1: py, x2: cx + px - r * 0.55, y2: py },
    { t: 'line', x1: cx - px, y1: py, x2: cx - px + r * 0.55, y2: py },
  ];
  // OJO: px es negativo (lado izquierdo): la pata izquierda va hacia afuera (x menor) y la derecha hacia afuera (x mayor)
  out[1].x2 = cx + px - r * 0.55; out[2].x2 = cx - px + r * 0.55;
  if (lleno) {
    const pts = [[cx, y - r]];
    for (let i = 0; i <= 10; i++) { const a = (3 * Math.PI) / 2 - ((3 * Math.PI) / 2 - a0) * (i / 10); pts.push([cx + r * Math.cos(a), y + r * Math.sin(a)]); }
    pts.push([cx, py]);
    out.push({ t: 'poly', pts });
  }
  return out;
}

/** Ventilador de techo: tres aspas (elipses) a 120° unidas en un cubo central; con luz, el cubo lleva el símbolo de la lámpara. */
function ventilador(conLuz = false, k = 1) {
  const hub = (conLuz ? 4.6 : 1.6) * k;
  const prims = [{ t: 'circle', x: 0, y: 0, r: hub }];
  if (conLuz) prims.push({ t: 'line', x1: -3.2, y1: -3.2, x2: 3.2, y2: 3.2 }, { t: 'line', x1: -3.2, y1: 3.2, x2: 3.2, y2: -3.2 });
  const N = 18, a = 6.4 * k, b = 2.5 * k, d = (conLuz ? 10.6 : 7.2) * k;
  for (const th of [-0.35, -0.35 + (2 * Math.PI) / 3, -0.35 + (4 * Math.PI) / 3]) {
    const pts = [];
    for (let i = 0; i < N; i++) {
      const t = (2 * Math.PI * i) / N, ex = a * Math.cos(t), ey = b * Math.sin(t);
      pts.push([d * Math.cos(th) + ex * Math.cos(th) - ey * Math.sin(th), d * Math.sin(th) + ex * Math.sin(th) + ey * Math.cos(th)]);
    }
    for (let i = 0; i < N; i++) { const p = pts[i], q = pts[(i + 1) % N]; prims.push({ t: 'line', x1: p[0], y1: p[1], x2: q[0], y2: q[1] }); }
  }
  return prims;
}

function simboloBase(tipo) {
  const sq = (h) => [
    { t: 'line', x1: -h, y1: -h, x2: h, y2: -h }, { t: 'line', x1: h, y1: -h, x2: h, y2: h },
    { t: 'line', x1: h, y1: h, x2: -h, y2: h }, { t: 'line', x1: -h, y1: h, x2: -h, y2: -h },
  ];
  const rect = () => [
    { t: 'line', x1: -14, y1: -8, x2: 14, y2: -8 }, { t: 'line', x1: 14, y1: -8, x2: 14, y2: 8 },
    { t: 'line', x1: 14, y1: 8, x2: -14, y2: 8 }, { t: 'line', x1: -14, y1: 8, x2: -14, y2: -8 },
  ];
  switch (tipo) {
    case 'luz':
      return [{ t: 'circle', x: 0, y: 0, r: 10 }, { t: 'line', x1: -7, y1: -7, x2: 7, y2: 7 }, { t: 'line', x1: -7, y1: 7, x2: 7, y2: -7 }];
    case 'aplique':
      // aplique de pared (IRAM 2010): lámpara (círculo con cruz) unida por un trazo a una marca perpendicular que representa la pared (abajo)
      return [{ t: 'circle', x: 0, y: -4, r: 8 }, { t: 'line', x1: -5.7, y1: -9.7, x2: 5.7, y2: 1.7 }, { t: 'line', x1: -5.7, y1: 1.7, x2: 5.7, y2: -9.7 },
        { t: 'line', x1: 0, y1: 4, x2: 0, y2: 13 }, { t: 'line', x1: -8, y1: 13, x2: 8, y2: 13 }];
    case 'interruptor':
      return [{ t: 'circle', x: 0, y: 0, r: 5 }, { t: 'line', x1: 4, y1: -4, x2: 15, y2: -15 }, { t: 'line', x1: 15, y1: -15, x2: 20, y2: -12 }];
    case 'combinacion':
      return [{ t: 'circle', x: 0, y: 0, r: 5 }, { t: 'line', x1: 4, y1: -4, x2: 15, y2: -15 }, { t: 'line', x1: 15, y1: -15, x2: 20, y2: -12 }, { t: 'line', x1: -4, y1: 4, x2: -15, y2: 15 }, { t: 'line', x1: -15, y1: 15, x2: -20, y2: 12 }];
    case 'toma1':
      // TUG (IRAM 2010): arco abierto abajo con patas (omega)
      return bocaToma(0, 8, 1, false);
    case 'toma2':
      return [...bocaToma(-8.5, 6.5, 1, false), ...bocaToma(8.5, 6.5, 1, false)];
    case 'ventilador':
      return ventilador();
    case 'ventiladorluz':
      return ventilador(true);
    case 'extractor':
      // extractor de aire (cocina/baño): ventilador dentro de un círculo
      return [{ t: 'circle', x: 0, y: 0, r: 11 }, ...ventilador(false, 0.68)];
    case 'tablero':
      // IRAM 2010: tablero de distribución principal (rectángulo con dos triángulos rellenos)
      return [...rect(), { t: 'poly', pts: [[-14, -8], [14, -8], [0, 0]] }, { t: 'poly', pts: [[-14, 8], [14, 8], [0, 0]] }];
    case 'seccional':
      // tablero de distribución secundaria (rectángulo con triángulo relleno)
      return [...rect(), { t: 'line', x1: -14, y1: 8, x2: 14, y2: -8 }, { t: 'poly', pts: [[-14, 8], [14, 8], [14, -8]] }];
    case 'aire':
      // TUE (IRAM 2010): igual que la TUG con la mitad pintada; «AA» debajo
      return [...bocaToma(0, 8, 1, true), { t: 'text', x: 0, y: 14, h: 5.5, s: 'AA' }];
    case 'cargaunica':
      // ACU (771): carga única de conexión fija — cuadrado con «M» (motor/bomba/ascensor/aire)
      return [...sq(10), { t: 'circle', x: 0, y: 0, r: 5.5 }, { t: 'line', x1: -3, y1: 2.5, x2: 0, y2: -2.5 }, { t: 'line', x1: 0, y1: -2.5, x2: 3, y2: 2.5 }]; // «M» estilizada dentro del cuadrado
    case 'cargaespecifica':
      // OCE (771): otras cargas específicas de conexión fija
      return [...sq(10), { t: 'line', x1: -10, y1: 10, x2: 10, y2: -10 }];
    case 'cocina':
      return [...bocaToma(0, 8, 1, true), { t: 'text', x: 0, y: 14, h: 5.5, s: 'CO' }];
    default:
      return [{ t: 'circle', x: 0, y: 0, r: 8 }];
  }
}

/**
 * Cota libre entre dos puntos: línea paralela desplazada `off` cm, con líneas de referencia y marcas a 45°.
 * Devuelve las puntas de la línea de cota (A, B), los segmentos de referencia y el texto (cm, entero).
 */
export function geometriaCota(c) {
  const dx = c.b.x - c.a.x, dy = c.b.y - c.a.y, L = Math.hypot(dx, dy) || 1;
  const u = { x: dx / L, y: dy / L }, n = { x: -u.y, y: u.x };
  const off = Number.isFinite(c.off) ? c.off : 30, sg = off < 0 ? -1 : 1;
  const A = { x: c.a.x + n.x * off, y: c.a.y + n.y * off }, B = { x: c.b.x + n.x * off, y: c.b.y + n.y * off };
  const ext = (P, Q) => ({ x1: P.x + n.x * 3 * sg, y1: P.y + n.y * 3 * sg, x2: Q.x + n.x * 4 * sg, y2: Q.y + n.y * 4 * sg });
  const t = 4; // media longitud de la marca a 45°
  const marca = (Q) => ({ x1: Q.x - (u.x + n.x) * t, y1: Q.y - (u.y + n.y) * t, x2: Q.x + (u.x + n.x) * t, y2: Q.y + (u.y + n.y) * t });
  let ang = Math.atan2(u.y, u.x);
  if (ang > Math.PI / 2 || ang <= -Math.PI / 2) ang += Math.PI;
  ang = Math.atan2(Math.sin(ang), Math.cos(ang));
  const mid = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
  return { A, B, refs: [ext(c.a, A), ext(c.b, B)], marcas: [marca(A), marca(B)], texto: String(Math.round(L)), L, ang, mid, n, sg };
}

/** Posición de la cota de un muro (a un lado, desplazada). */
export function cotaMuro(m, desplaz = 28) {
  const { L, u, n } = dirMuro(m);
  const mid = puntoEnMuro(m, L / 2);
  return {
    texto: String(Math.round(L)),
    x: mid.x + n.x * desplaz, y: mid.y + n.y * desplaz,
    angulo: Math.atan2(u.y, u.x),
    a: { x: m.x1 + n.x * desplaz * 0.6, y: m.y1 + n.y * desplaz * 0.6 },
    b: { x: m.x2 + n.x * desplaz * 0.6, y: m.y2 + n.y * desplaz * 0.6 },
  };
}

/** Símbolo girado rot grados (cualquier ángulo, p. ej. de a 45°); el texto no gira. */
export function simbolo(tipo, rot = 0) {
  const base = simboloBase(tipo);
  const g = ((rot % 360) + 360) % 360;
  if (!g) return base;
  const a = (g * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a);
  const R = (x, y) => [x * c - y * sn, x * sn + y * c];
  return base.map((pr) => {
    if (pr.t === 'line') { const [x1, y1] = R(pr.x1, pr.y1), [x2, y2] = R(pr.x2, pr.y2); return { ...pr, x1, y1, x2, y2 }; }
    if (pr.t === 'circle') { const [x, y] = R(pr.x, pr.y); return { ...pr, x, y }; }
    if (pr.t === 'poly') return { ...pr, pts: pr.pts.map(([x, y]) => R(x, y)) };
    if (pr.t === 'arc') { const [cx, cy] = R(pr.cx, pr.cy); return { ...pr, cx, cy, a0: pr.a0 + a }; }
    return pr;
  });
}
