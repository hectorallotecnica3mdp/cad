// Exportación 3D (COLLADA .dae) para SketchUp. Unidades: cm, eje Z hacia arriba.
// En pantalla Y crece hacia abajo: se invierte (y → -y) para que el modelo no salga espejado.
import { detectRooms } from './geometry.js';
import { dirMuro, intervaloAbertura, ESPESOR, canosConectores, anguloConector } from './plano.js';
import { TIPOS_PUNTO } from './rules.js';

export const ALTURA_MURO = 260;
// Alturas (cm) de los muebles y de los puntos de la instalación (valores usuales, a verificar en obra).
const ALTO_MUEBLE = { cama1: 50, cama2: 50, mesaLuz: 50, placard: 200, comoda: 85, sofa: 85, sofa2: 85, sillon: 85, mesaRatona: 40, muebleTV: 55,
  biblioteca: 180, mesa: 75, mesa6: 75, mesaRedonda: 75, silla: 90, escritorio: 75, heladera: 180, cocina: 90, mesada: 90, mesadaPileta: 90,
  lavarropas: 85, termotanque: 100, bano: 40, bidet: 40, pileta: 85, ducha: 8, banera: 55 };
const TECHO = new Set(['luz', 'ventilador', 'ventiladorluz', 'extractor']);
const ALTO_PUNTO = { aplique: 200, interruptor: 110, combinacion: 110, toma1: 30, toma2: 30, aire: 220, cocina: 60, cargaunica: 120, cargaespecifica: 120 };
const PUERTA = { desde: 0, hasta: 205 };
const VENTANA = { desde: 90, hasta: 210 };

class Malla {
  constructor(nombre, material) { this.nombre = nombre; this.material = material; this.v = []; this.t = []; }
  tri(a, b, c) { const i = this.v.length / 3; this.v.push(...a, ...b, ...c); this.t.push(i, i + 1, i + 2); }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  /** Prisma recto sobre un polígono convexo `pts` [[x,y],…] (coordenadas de mundo), entre z0 y z1. */
  prisma(pts, z0, z1) {
    if (z1 - z0 < 0.01) return;
    let area = 0;
    pts.forEach(([x, y], i) => { const [x2, y2] = pts[(i + 1) % pts.length]; area += x * y2 - x2 * y; });
    const P = area < 0 ? pts.slice().reverse() : pts; // antihorario visto desde arriba
    const lo = P.map(([x, y]) => [x, y, z0]), hi = P.map(([x, y]) => [x, y, z1]);
    for (let i = 1; i < P.length - 1; i++) { this.tri(hi[0], hi[i], hi[i + 1]); this.tri(lo[0], lo[i + 1], lo[i]); }
    P.forEach((_, i) => { const j = (i + 1) % P.length; this.quad(lo[i], lo[j], hi[j], hi[i]); });
  }
  get vacia() { return this.t.length === 0; }
}

const mundo = (x, y) => [x, -y];

/** Triangulación por recorte de orejas (polígono simple, cualquier orientación; tolera puntos alineados). */
export function triangular(poly) {
  let P = poly.map((p) => [p.x, -p.y]);
  const a2 = P.reduce((s, [x, y], i) => { const [x2, y2] = P[(i + 1) % P.length]; return s + x * y2 - x2 * y; }, 0);
  if (a2 < 0) P.reverse();
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const dentro = (p, a, b, c) => cross(a, b, p) >= -1e-9 && cross(b, c, p) >= -1e-9 && cross(c, a, p) >= -1e-9;
  const out = [];
  let guard = 0;
  while (P.length > 3 && guard++ < 10000) {
    let cortada = false;
    for (let i = 0; i < P.length; i++) {
      const a = P[(i + P.length - 1) % P.length], b = P[i], c = P[(i + 1) % P.length];
      if (cross(a, b, c) <= 1e-9) continue;
      if (P.some((q) => q !== a && q !== b && q !== c && dentro(q, a, b, c))) continue;
      out.push([a, b, c]); P.splice(i, 1); cortada = true; break;
    }
    if (!cortada) { P.splice(1, 1); } // polígono degenerado: se descarta un vértice y se sigue
  }
  if (P.length === 3 && cross(P[0], P[1], P[2]) > 1e-9) out.push([P[0], P[1], P[2]]);
  return out;
}

function rect(m, s0, s1, esp) {
  const { u, n } = dirMuro(m);
  const A = [m.x1 + u.x * s0, m.y1 + u.y * s0], B = [m.x1 + u.x * s1, m.y1 + u.y * s1], h = esp / 2;
  return [[A[0] + n.x * h, A[1] + n.y * h], [B[0] + n.x * h, B[1] + n.y * h], [B[0] - n.x * h, B[1] - n.y * h], [A[0] - n.x * h, A[1] - n.y * h]].map(([x, y]) => mundo(x, y));
}

/** Arma las mallas del modelo. opciones: { altura, muros, muebles, electrico, canos, derivados } */
export function construirModelo3D(p, opciones = {}) {
  const H = Number(opciones.altura) > 100 ? Number(opciones.altura) : ALTURA_MURO;
  const mallas = [];
  const nueva = (nombre, material) => { const m = new Malla(nombre, material); mallas.push(m); return m; };

  // Muros: tramos llenos, y dintel / antepecho sobre cada abertura. Los extremos se alargan medio espesor para cerrar las esquinas.
  // Con opciones.muros === false no se generan muros ni vidrios (el resto del modelo no cambia de lugar).
  const conMuros = opciones.muros !== false;
  const muros = conMuros ? nueva('MUROS', 'muro') : null, vidrio = conMuros ? nueva('VENTANAS (vidrio)', 'vidrio') : null;
  for (const m of conMuros ? p.muros : []) {
    const { L } = dirMuro(m);
    const esp = m.esp || ESPESOR, ext = esp / 2;
    const caja = (s0, s1, z0, z1) => {
      const a = s0 <= 0.01 ? -ext : s0, b = s1 >= L - 0.01 ? L + ext : s1;
      muros.prisma(rect(m, a, b, esp), z0, z1);
    };
    const huecos = (p.aberturas || []).filter((o) => o.muro === m.id).map((o) => ({ o, iv: intervaloAbertura(m, o) })).filter(({ iv }) => iv[1] > iv[0]).sort((x, y) => x.iv[0] - y.iv[0]);
    let cur = 0;
    for (const { o, iv } of huecos) {
      if (iv[0] > cur) caja(cur, iv[0], 0, H);
      const lim = o.tipo === 'ventana' ? VENTANA : PUERTA;
      if (lim.desde > 0) caja(iv[0], iv[1], 0, lim.desde);
      if (lim.hasta < H) caja(iv[0], iv[1], lim.hasta, H);
      if (o.tipo === 'ventana') vidrio.prisma(rect(m, iv[0], iv[1], 2), lim.desde, Math.min(lim.hasta, H));
      cur = Math.max(cur, iv[1]);
    }
    if (cur < L) caja(cur, L, 0, H);
  }

  // Pisos: un plano de 2 cm por ambiente.
  const pisos = nueva('PISOS', 'piso');
  for (const r of detectRooms(p.muros)) {
    for (const [a, b, c] of triangular(r.poly)) { pisos.tri([...a, 0], [...b, 0], [...c, 0]); pisos.tri([...a, -2], [...c, -2], [...b, -2]); }
  }

  if (opciones.muebles !== false) {
    const mu = nueva('MUEBLES', 'mueble');
    for (const q of p.muebles || []) {
      const a = ((q.rot || 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), w = q.ancho / 2, d = q.alto / 2;
      const pts = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, y]) => mundo(q.x + x * c - y * s, q.y + x * s + y * c));
      mu.prisma(pts, 0, ALTO_MUEBLE[q.tipo] || 80);
    }
  }

  const puntoPorId = new Map((p.puntos || []).map((q) => [q.id, q]));
  const zPunto = (q) => (TECHO.has(q.tipo) ? H - 2.5 : ALTO_PUNTO[q.tipo] || 110);
  const mallaCirc = (c, prefijo) => {
    const clave = c ? c.id : '_sin';
    const k = `${prefijo}${clave}`;
    if (!mallaCirc.mapa.has(k)) mallaCirc.mapa.set(k, nueva(`${prefijo === 'cano_' ? 'CANOS' : 'ELECTRICO'} ${c ? c.nombre : 'sin circuito'}`, `elec_${clave}`));
    return mallaCirc.mapa.get(k);
  };
  mallaCirc.mapa = new Map();

  if (opciones.electrico !== false) {
    for (const q of p.puntos || []) {
      const def = TIPOS_PUNTO[q.tipo];
      if (!def) continue;
      const malla = mallaCirc((p.circuitos || []).find((c) => c.id === q.circuito), 'pto_');
      if (TECHO.has(q.tipo)) {
        // Caja octogonal de techo: 12 cm entre caras planas, 4,5 cm de alto.
        const [x, y] = mundo(q.x, q.y), R = 6 / Math.cos(Math.PI / 8);
        malla.prisma(Array.from({ length: 8 }, (_, k) => [x + R * Math.cos(Math.PI / 8 + (k * Math.PI) / 4 + Math.PI / 8), y + R * Math.sin(Math.PI / 8 + (k * Math.PI) / 4 + Math.PI / 8)]), H - 4.5, H);
        continue;
      }
      // Caja rectangular en el muro, del lado del ambiente donde está el punto, apoyada sobre la cara del muro.
      let mejor = null;
      for (const m of p.muros) {
        const { L, u, n } = dirMuro(m);
        const t = Math.max(0, Math.min(L, (q.x - m.x1) * u.x + (q.y - m.y1) * u.y));
        const cx = m.x1 + u.x * t, cy = m.y1 + u.y * t, d = Math.hypot(q.x - cx, q.y - cy);
        if (!mejor || d < mejor.d) mejor = { d, m, t, lado: (q.x - cx) * n.x + (q.y - cy) * n.y >= 0 ? 1 : -1 };
      }
      const z = ALTO_PUNTO[q.tipo] || 110;
      if (mejor && mejor.d < 40) {
        const { m, t, lado } = mejor, { u, n } = dirMuro(m), cara = (m.esp || ESPESOR) / 2, fondo = 4;
        const pt = (s, o) => mundo(m.x1 + u.x * s + n.x * lado * o, m.y1 + u.y * s + n.y * lado * o);
        malla.prisma([pt(t - 7.5, cara), pt(t + 7.5, cara), pt(t + 7.5, cara + fondo), pt(t - 7.5, cara + fondo)], z - 3.5, z + 3.5);
      } else {
        const [x, y] = mundo(q.x, q.y);
        malla.prisma([[x - 5, y - 5], [x + 5, y - 5], [x + 5, y + 5], [x - 5, y + 5]], z - 3.5, z + 3.5);
      }
    }
  }

  // Muro más cercano a un punto: lado del ambiente (+1/-1), posición sobre el muro y distancia.
  const muroCercano = (pt) => {
    let mejor = null;
    for (const m of p.muros) {
      const { L, u, n } = dirMuro(m);
      const t = Math.max(0, Math.min(L, (pt.x - m.x1) * u.x + (pt.y - m.y1) * u.y));
      const cx = m.x1 + u.x * t, cy = m.y1 + u.y * t, d = Math.hypot(pt.x - cx, pt.y - cy);
      if (!mejor || d < mejor.d) mejor = { d, m, t, u, n, cx, cy, lado: (pt.x - cx) * n.x + (pt.y - cy) * n.y >= 0 ? 1 : -1 };
    }
    return mejor;
  };
  /** Punto del plano sobre la cara del muro (a `o` cm hacia el ambiente), desplazado `desp` cm a lo largo del muro. */
  const enCara = (info, o, desp = 0) => ({ x: info.cx + info.u.x * desp + info.n.x * info.lado * (((info.m.esp || ESPESOR) / 2) + o), y: info.cy + info.u.y * desp + info.n.y * info.lado * (((info.m.esp || ESPESOR) / 2) + o) });

  // Tableros: el seccional va en el muro (1,30 a 1,80 m); el principal, afuera, en un pilar.
  const tableros = nueva('TABLEROS', 'tablero');
  const secc = (p.seccionales || [])[0] || null;
  let zTab = null; // { pos, base, tope }
  if (secc) {
    const info = muroCercano(secc);
    if (info && info.d < 80) {
      const pt = (d, o) => { const q = enCara(info, o, d); return mundo(q.x, q.y); };
      tableros.prisma([pt(-20, 0), pt(20, 0), pt(20, 12), pt(-20, 12)], 130, 180);
      zTab = { info, base: 130, tope: 180 };
    } else {
      const [x, y] = mundo(secc.x, secc.y);
      tableros.prisma([[x - 20, y - 6], [x + 20, y - 6], [x + 20, y + 6], [x - 20, y + 6]], 130, 180);
      zTab = { fijo: { x: secc.x, y: secc.y }, base: 130, tope: 180 };
    }
  }
  const prin = p.tablero;
  if (prin && Number.isFinite(prin.x)) {
    const [x, y] = mundo(prin.x, prin.y);
    tableros.prisma([[x - 10, y - 10], [x + 10, y - 10], [x + 10, y + 10], [x - 10, y + 10]], 0, 100); // pilar
    tableros.prisma([[x - 25, y - 12], [x + 25, y - 12], [x + 25, y + 12], [x - 25, y + 12]], 100, 160); // gabinete
  }

  // Cañerías: iluminación por el techo; tomas pegadas al muro, cada circuito a su altura. Cada caño termina en su caja y en el tablero.
  if (opciones.canos !== false) {
    const W = 1.2; // semilado de la sección (cañería de unos 2,4 cm)
    const tubo = (malla, a, b, z) => {
      const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy);
      if (L < 0.05) return;
      const ux = dx / L, uy = dy / L, nx = -uy * W, ny = ux * W, e = W;
      const A = [a.x - ux * e, a.y - uy * e], B = [b.x + ux * e, b.y + uy * e];
      malla.prisma([[A[0] + nx, A[1] + ny], [B[0] + nx, B[1] + ny], [B[0] - nx, B[1] - ny], [A[0] - nx, A[1] - ny]].map(([x, y]) => mundo(x, y)), z - W, z + W);
    };
    const baja = (malla, pt, z0, z1) => {
      if (Math.abs(z1 - z0) < 0.5) return;
      const [x, y] = mundo(pt.x, pt.y);
      malla.prisma([[x - W, y - W], [x + W, y - W], [x + W, y + W], [x - W, y + W]], Math.min(z0, z1) - W, Math.max(z0, z1) + W);
    };
    const sobreMuro = (pt) => {
      const info = muroCercano(pt);
      return !info || info.d > 45 ? pt : { ...pt, ...enCara(info, W) };
    };
    const circs = p.circuitos || [];
    const noIUG = circs.filter((c) => c.tipo !== 'IUG');
    const todos = canosConectores(p, opciones.derivados || []);
    const conCirc = todos.filter((k) => circs.some((c) => c.id === k.circuito));
    conCirc.forEach((k, idx) => {
      const c = circs.find((x) => x.id === k.circuito);
      const malla = mallaCirc(c, 'cano_');
      const techo = c.tipo === 'IUG';
      const zRun = techo ? H - 8 : 40 + 5 * Math.max(0, noIUG.indexOf(c));
      const tramos = k.tramos.map((tr) => (techo ? tr : tr.map(sobreMuro)));
      const vertices = tramos.flat();
      for (const tr of tramos) for (let i = 1; i < tr.length; i++) tubo(malla, tr[i - 1], tr[i], zRun);
      // Cada boca del circuito se une al vértice más cercano de su cañería: tramo horizontal hasta la caja y bajada hasta su altura.
      for (const q of p.puntos || []) {
        if (q.circuito !== c.id || !TIPOS_PUNTO[q.tipo]) continue;
        // Cada caño que llega usa uno de los 5 conectores de la caja: sube o baja por el suyo y no se superponen.
        const llegadas = vertices.filter((w) => w.punto === q.id);
        const info = TECHO.has(q.tipo) ? null : muroCercano(q);
        const enMuro = info && info.d < 40;
        const conectores = llegadas.length ? llegadas : [null];
        for (const w of conectores) {
          const k = w ? w.slot : 2;
          let destino;
          if (TECHO.has(q.tipo)) { const a = anguloConector(k); destino = { x: q.x + 4.2 * Math.cos(a), y: q.y + 4.2 * Math.sin(a) }; }
          else if (enMuro) destino = enCara(info, W, (k - 2) * 2.8);
          else destino = { x: q.x + (k - 2) * 2.8, y: q.y };
          let origen = w;
          if (!origen) { for (const v of vertices) { const d = Math.hypot(v.x - q.x, v.y - q.y); if (!origen || d < origen.d) origen = { d, ...v }; } if (!origen || origen.d > 90) continue; }
          tubo(malla, origen, destino, zRun);
          baja(malla, destino, zRun, zPunto(q));
        }
      }
      // Salida del tablero: el caño sube o baja hasta el tablero; cada circuito a su costado para no superponerse.
      if (zTab && vertices.length) {
        const desp = (idx - (conCirc.length - 1) / 2) * 3.2;
        const base = zTab.fijo ? { x: zTab.fijo.x + desp, y: zTab.fijo.y } : enCara(zTab.info, W + 12, desp);
        const v0 = tramos[0][0];
        tubo(malla, v0, base, zRun);
        baja(malla, base, zRun, techo ? zTab.tope : zTab.base);
      }
    });
    // Alimentación: del tablero principal al seccional, por encima de las puertas.
    const alim = todos.find((k) => !circs.some((c) => c.id === k.circuito));
    if (alim && alim.tramos.length && prin) {
      const m = nueva('CANOS alimentación', 'alim');
      const zA = H - 30;
      const tr = alim.tramos[0];
      for (let i = 1; i < tr.length; i++) tubo(m, tr[i - 1], tr[i], zA);
      baja(m, { x: prin.x, y: prin.y }, zA, 160);
      if (zTab) {
        const fin = zTab.fijo ? zTab.fijo : enCara(zTab.info, W + 12, 0);
        tubo(m, tr[tr.length - 1], fin, zA);
        baja(m, fin, zA, zTab.tope);
      }
    }
  }

  const materiales = {
    muro: { color: [0.86, 0.84, 0.8], alfa: 1 }, vidrio: { color: [0.6, 0.8, 0.95], alfa: 0.35 }, piso: { color: [0.72, 0.62, 0.5], alfa: 1 },
    mueble: { color: [0.55, 0.45, 0.38], alfa: 1 }, tablero: { color: [0.3, 0.33, 0.38], alfa: 1 }, alim: { color: [0.2, 0.2, 0.2], alfa: 1 }, elec__sin: { color: [0.6, 0.6, 0.6], alfa: 1 },
  };
  for (const c of p.circuitos || []) {
    const h = /^#?([0-9a-f]{6})$/i.exec(c.color || '');
    materiales[`elec_${c.id}`] = { color: h ? [0, 2, 4].map((i) => parseInt(h[1].slice(i, i + 2), 16) / 255) : [1, 0.85, 0], alfa: 1 };
  }
  return { mallas: mallas.filter((m) => !m.vacia), materiales, altura: H };
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (n) => (Math.round(n * 100) / 100).toString();
const idSeguro = (s) => String(s).replace(/[^A-Za-z0-9_]/g, '_');

export function generarDAE(p, opciones = {}) {
  const { mallas, materiales } = construirModelo3D(p, opciones);
  const usados = [...new Set(mallas.map((m) => m.material))];
  const L = [];
  L.push('<?xml version="1.0" encoding="utf-8"?>');
  L.push('<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">');
  L.push(`<asset><contributor><authoring_tool>CAD Eléctrico y SED</authoring_tool></contributor><unit name="centimeter" meter="0.01"/><up_axis>Z_UP</up_axis></asset>`);
  L.push('<library_effects>');
  for (const k of usados) {
    const m = materiales[k] || materiales.muro;
    L.push(`<effect id="fx_${idSeguro(k)}"><profile_COMMON><technique sid="common"><lambert><diffuse><color>${m.color.map(num).join(' ')} 1</color></diffuse>`
      + (m.alfa < 1 ? `<transparent opaque="A_ONE"><color>1 1 1 1</color></transparent><transparency><float>${m.alfa}</float></transparency>` : '')
      + '</lambert></technique></profile_COMMON></effect>');
  }
  L.push('</library_effects><library_materials>');
  for (const k of usados) L.push(`<material id="mat_${idSeguro(k)}" name="${esc(k)}"><instance_effect url="#fx_${idSeguro(k)}"/></material>`);
  L.push('</library_materials><library_geometries>');
  mallas.forEach((m, i) => {
    const g = `g${i}`;
    L.push(`<geometry id="${g}" name="${esc(m.nombre)}"><mesh><source id="${g}-pos"><float_array id="${g}-arr" count="${m.v.length}">${m.v.map(num).join(' ')}</float_array>`
      + `<technique_common><accessor source="#${g}-arr" count="${m.v.length / 3}" stride="3"><param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common></source>`
      + `<vertices id="${g}-v"><input semantic="POSITION" source="#${g}-pos"/></vertices>`
      + `<triangles material="m" count="${m.t.length / 3}"><input semantic="VERTEX" source="#${g}-v" offset="0"/><p>${m.t.join(' ')}</p></triangles></mesh></geometry>`);
  });
  L.push('</library_geometries><library_visual_scenes><visual_scene id="escena" name="escena">');
  mallas.forEach((m, i) => {
    L.push(`<node id="n${i}" name="${esc(m.nombre)}"><instance_geometry url="#g${i}"><bind_material><technique_common><instance_material symbol="m" target="#mat_${idSeguro(m.material)}"/></technique_common></bind_material></instance_geometry></node>`);
  });
  L.push('</visual_scene></library_visual_scenes><scene><instance_visual_scene url="#escena"/></scene></COLLADA>');
  return L.join('\n');
}
