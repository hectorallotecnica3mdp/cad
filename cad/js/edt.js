// EDT · Esquema de tablero: esquema unifilar con la simbología normalizada (termomagnética, diferencial, PE).
// Función pura: arma el SVG a partir del proyecto. [aproximado: símbolos según IRAM 2010 / AEA 90364, a verificar con la norma]
import { cuadroDeCargas, TIPOS_DIF } from './loads.js';
import { cableadoCircuito, cableadoAlimentacion } from './plano.js';

export const PDC_DEFECTO = { general: 6, circuitos: 4.5, diferencial: 6, sensibilidadMA: 30 };
export const PDC_OPCIONES = [3, 4.5, 6, 10, 15, 25];
export const CURVAS = ['B', 'C', 'D'];

const num = (v, def, min = 0.5, max = 100) => (Number.isFinite(v) && v >= min && v <= max ? v : def);
export const kA = (v) => String(v).replace('.', ',');

/** Valores de poder de corte y sensibilidad vigentes (con los del proyecto sobre los de defecto). */
export function valoresEDT(p) {
  const c = (p && p.config) || {};
  return {
    general: num(c.pdcGeneral, PDC_DEFECTO.general),
    circuitos: num(c.pdcCircuito, PDC_DEFECTO.circuitos),
    diferencial: num(c.pdcDif, PDC_DEFECTO.diferencial),
    sensibilidadMA: num(c.difMA, PDC_DEFECTO.sensibilidadMA, 10, 500),
    dps: c.dps !== false, // protector contra sobretensiones: se dibuja salvo que se quite
    dpsA: num(c.dpsA, 20, 6, 125),
    dpsKA: num(c.dpsKA, 10),
    curva: CURVAS.includes(c.curvaITM) ? c.curvaITM : 'C',
  };
}
export const pdcDeCircuito = (p, c) => num(c && c.pdc, valoresEDT(p).circuitos);

const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const caño = (id) => String(id || '').replace(/^([A-Za-z]+)\s*(\d+)$/, '$1 $2');
const K = '#111', G = '#19b819';

export function generarEDT(p, { fit = false } = {}) {
  const cg = cuadroDeCargas(p);
  const v = valoresEDT(p);
  const filas = cg.filas.filter((f) => f.bocas > 0 || true);
  const n = Math.max(filas.length, 1);
  const S = 220;
  const W = Math.max(1000, n * S + 160);
  const dTop = 150; // lugar para el medidor arriba
  // Cada tierra dobla hacia la barra de PAT a su propia altura: DPS, alimentación y un nivel por circuito.
  const PASO = 16, yPe = 816, yTP = yPe + PASO, yCirc = (i) => yTP + PASO * (n - i); // el de más a la derecha, más arriba: no se cruzan
  const yBus = yCirc(0) + 28, baja = yBus - 844; // lo que está bajo la barra de fases se corre hacia abajo
  const H = 1215 + dTop + baja;
  const cx = W / 2;
  const x0 = (W - n * S) / 2 + S / 2;
  const prims = []; // {t:'line'|'ellipse'|'rect'|'text', ...} en px de pantalla (y hacia abajo)
  const ln = (x1, y1, x2, y2, w = 2, c = K, d = '') => prims.push({ t: 'line', x1, y1, x2, y2, w, c, d });
  const pl = (pts, w = 2) => { for (let i = 0; i < pts.length - 1; i++) ln(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w); };
  const t = (x, y, s, sz = 16, w = 400, a = 'middle') => prims.push({ t: 'text', x, y, s: String(s), sz, w, a });
  const rect = (x, y, w, h, c = K) => prims.push({ t: 'rect', x, y, w, h, c });
  const elipse = (cx, cy, rx, ry) => prims.push({ t: 'ellipse', cx, cy, rx, ry });
  const marca = (x, y) => { ln(x - 6, y - 6, x + 6, y + 6, 1.8); ln(x + 6, y - 6, x - 6, y + 6, 1.8); };
  const cablesN = (x, y, n) => {
    for (let i = 0; i < n; i++) ln(x - 8, y + 5 + i * 6, x + 8, y - 5 + i * 6, 1.8);
    // el último trazo es el neutro: lleva un punto
    prims.push({ t: 'dot', cx: x + 12, cy: y - 5 + (n - 1) * 6 - 2, r: 3 });
  };

  // Termomagnética: borne con barra, cuchilla, relé térmico (escalón) y magnético (flecha). Devuelve el y final.
  const itm = (x, y, s) => {
    const P = (ix, iy) => [Math.round((x + (ix - 658) * s) * 10) / 10, Math.round((y + (iy - 300) * s) * 10) / 10];
    const L = (a, b, w = 2) => { const [x1, y1] = P(...a), [x2, y2] = P(...b); ln(x1, y1, x2, y2, w); };
    L([658, 300], [658, 600]); L([600, 600], [718, 600], 2.4);
    L([595, 415], [720, 525], 1.8); L([720, 415], [595, 525], 1.8);
    L([500, 600], [660, 1160], 2.2); L([660, 1160], [660, 1390]);
    pl([P(556, 843), P(490, 858), P(463, 755), P(335, 790), P(375, 885), P(290, 910)]);
    L([590, 960], [325, 1035]); pl([P(405, 940), P(325, 1035), P(445, 1080)]);
    return P(660, 1390)[1];
  };
  // Diferencial (una rama): polo, caja con cruz, enlace de trazos y toroide.
  const dif = (x, y) => {
    ln(x, y, x, y + 44); marca(x, y + 44);
    ln(x - 14, y + 52, x, y + 86, 2.2); ln(x, y + 86, x, y + 150);
    const bx = x - 84;
    rect(bx, y + 52, 34, 34);
    ln(bx + 17, y + 52, bx + 17, y + 86, 1.5); ln(bx, y + 69, bx + 34, y + 69, 1.5);
    ln(bx + 34, y + 69, x - 5, y + 69, 1.6, K, '6 4');
    ln(bx + 17, y + 86, bx + 17, y + 130, 1.6, K, '6 4'); ln(bx + 17, y + 130, x - 26, y + 130, 1.6, K, '6 4');
    elipse(x, y + 130, 24, 9);
  };

  const cajaTableros = (x, y, w, h) => { ln(x, y, x + w, y, 2, K, '14 8'); ln(x + w, y, x + w, y + h, 2, K, '14 8'); ln(x + w, y + h, x, y + h, 2, K, '14 8'); ln(x, y + h, x, y, 2, K, '14 8'); };
  const patJabalina = (x, y) => {
    ln(x - 18, y, x + 18, y, 3); ln(x - 12, y + 8, x + 12, y + 8, 3); ln(x - 6, y + 16, x + 6, y + 16, 3);
    ln(x, y + 16, x, y + 70, 4); ln(x - 6, y + 70, x, y + 86, 3); ln(x + 6, y + 70, x, y + 86, 3);
  };
  const polos = cg.trifasico ? 4 : 2;
  // Tablero principal
  cajaTableros(cx - 180, 40, 360, 280);
  t(cx - 168, 66, 'TP', 15, 700, 'start');
  const yb = itm(cx, 70, 0.13);
  const dp = cg.difPrin;
  if (!dp) ln(cx, yb, cx, 320);
  t(cx + 58, 130, `${polos} x ${cg.general} A`, 20, 400, 'start'); t(cx + 58, 158, `${v.curva} ${kA(v.general)} kA`, 20, 400, 'start');
  ln(cx + 32, 40, cx + 32, 430, 3, G, '16 10');
  // Alimentación seccional
  const al = cableadoAlimentacion(p);
  ln(cx, 320, cx, 470); cablesN(cx, 370, polos);
  t(cx + 58, 365, al.cables.replace(/^2 x/, `${polos} x`).replace(/^4 x/, `${polos} x`), 19, 400, 'start'); t(cx + 58, 391, caño(al.cano), 19, 400, 'start');
  // Tablero seccional
  cajaTableros(40, 420, W - 80, 1130 + baja - 420);
  t(54, 446, 'TS', 15, 700, 'start');
  ln(cx, 470, cx, 480);
  const yc = itm(cx, 480, 0.115);
  t(cx + 58, 545, `${polos} x ${cg.general} A`, 20, 400, 'start'); t(cx + 58, 573, `${v.curva} ${kA(v.general)} kA`, 20, 400, 'start');
  ln(cx, yc, cx, 630);
  dif(cx, 630);
  t(cx + 80, 694, `${polos} x ${cg.diferencial} A`, 20, 400, 'start'); t(cx + 80, 722, `${v.sensibilidadMA} mA`, 20, 400, 'start');
  t(cx + 80, 748, `Icn ${kA(v.diferencial)} kA`, 16, 400, 'start');
  ln(cx, 780, cx, 844); cablesN(cx, 809 - 6 * polos, polos);
  // DPS (protector contra sobretensiones): derivación aguas arriba del diferencial, con su termomagnética y descarga a la barra de PAT
  let dpsX = null;
  if (v.dps) {
    const dx = cx - 300, yd = 618;
    ln(cx, yd, dx, yd); prims.push({ t: 'dot', cx, cy: yd, r: 3.5 });
    ln(dx, yd, dx, 636);
    const ye = itm(dx, 636, 0.1);
    t(dx + 34, 678, `${polos} x ${v.dpsA} A`, 16, 400, 'start'); t(dx + 34, 698, `${v.curva} ${kA(v.dpsKA)} kA`, 16, 400, 'start');
    ln(dx, ye, dx, 758);
    rect(dx - 18, 758, 36, 44, G);
    rect(dx - 6, 766, 12, 22, G);
    ln(dx - 12, 796, dx + 12, 770, 2, G); ln(dx + 12, 770, dx + 3, 771, 2, G); ln(dx + 12, 770, dx + 11, 779, 2, G);
    t(dx + 26, 784, 'DPS', 18, 700, 'start');
    dpsX = dx;
  }
  // Barra y PE
  const xa = x0 - 40, xb = x0 + (n - 1) * S + 40;
  ln(Math.min(xa, cx - 20), yBus, Math.max(xb, cx + 20), yBus, 3.5);
  ln(cx, 844, cx, yBus);
  // Barra de PAT vertical, a un costado: cada conductor de tierra dobla y llega a su borne.
  const xPat = 84, C = 9;
  // tramo vertical desde yDesde, codo a 45° y tramo horizontal hasta la barra
  const tierra = (x, yDesde, y, d = '') => {
    const s = yDesde < y ? -1 : 1;
    ln(x, yDesde, x, y + s * C, 3, G, d); ln(x, y + s * C, x - C, y, 3, G); ln(x - C, y, xPat, y, 3, G, d);
    prims.push({ t: 'dot', cx: xPat, cy: y, r: 6, c: G });
  };
  ln(xPat, yPe - 18, xPat, yCirc(0) + 18, 7, G);
  t(xPat + 12, yPe - 30, 'Barra de PAT', 14, 700, 'start');
  t(xPat + 12, yPe - 14, 'PE mín. 2,5 mm²', 12, 400, 'start');
  // Puesta a tierra hacia afuera, hasta la jabalina
  ln(xPat, yTP, -90, yTP, 3, G); ln(-90, yTP, -90, 880, 3, G);
  patJabalina(-90, 880);
  t(-90, 990, 'PAT · jabalina', 14, 700); t(-90, 1008, 'Cu-Fe Ø 5/8" × 1,5 m', 13); t(-90, 1026, 'Rpat ≤ 40 Ω', 13);
  tierra(cx + 32, 430, yTP, '16 10');
  if (dpsX !== null) tierra(dpsX, 802, yPe);
  filas.forEach((f, i) => {
    const c = p.circuitos.find((q) => q.id === f.id) || {};
    const x = x0 + i * S;
    ln(x, yBus, x, yBus + 15);
    const yEnd = itm(x, yBus + 15, 0.115);
    ln(x, yEnd, x, 999 + baja);
    tierra(x + 34, 1014 + baja, yCirc(i), '16 10');
    t(x + 50, 944 + baja, `2 x ${f.proteccion} A`, 16, 400, 'start'); t(x + 50, 966 + baja, `${v.curva} ${kA(pdcDeCircuito(p, c))} kA`, 16, 400, 'start');
    const cab = cableadoCircuito(c);
    t(x, 1049 + baja, cab.cables, 16); t(x, 1071 + baja, caño(cab.cano), 16);
    const nom = String(f.nombre || f.tipo); t(x, 1093 + baja, nom.length > 22 ? nom.slice(0, 21) + '…' : nom, 16, 700);
  });
  // Diferencial en el tablero principal (opcional): se abre lugar dentro del TP corriendo hacia abajo todo lo demás.
  let extra = 0;
  if (dp) {
    extra = 190;
    prims.forEach((q) => { for (const k of ['y', 'y1', 'y2', 'cy']) if (typeof q[k] === 'number' && q[k] > yb) q[k] += extra; });
    ln(cx, yb, cx, 230); dif(cx, 230); ln(cx, 380, cx, 320 + extra);
    t(cx + 80, 294, `${polos} x ${dp.a} A`, 20, 400, 'start'); t(cx + 80, 322, `${dp.mA} mA ${TIPOS_DIF[dp.tipo]}`, 18, 400, 'start');
    t(cx + 80, 348, `Icn ${kA(v.diferencial)} kA`, 16, 400, 'start');
  }
  // Corrimiento hacia abajo y medidor de energía en la cabecera.
  prims.forEach((q) => { for (const k of ['y', 'y1', 'y2', 'cy']) if (typeof q[k] === 'number') q[k] += dTop; });
  const mL = 230;
  prims.forEach((q) => { for (const k of ['x', 'x1', 'x2', 'cx']) if (typeof q[k] === 'number') q[k] += mL; });
  const R = 34;
  ln(cx + mL, 24, cx + mL, 95 - R); cablesN(cx + mL, 36, polos);
  prims.push({ t: 'ellipse', cx: cx + mL, cy: 95, rx: R, ry: R });
  t(cx + mL, 101, 'kWh', 17, 700);
  t(cx + mL + 58, 90, 'Medidor de energía', 17, 700, 'start'); t(cx + mL + 58, 112, cg.trifasico ? '3 x 380 V ~ 50 Hz' : '1 x 220 V ~ 50 Hz', 15, 400, 'start');
  ln(cx + mL, 95 + R, cx + mL, 40 + dTop + 30);
  return { svg: aSVG(prims, W + mL, H + extra, fit), ancho: W + mL, alto: H + extra, prims };
}

/** Dibuja las primitivas como SVG. */
function aSVG(prims, W, H, fit) {
  const o = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"${fit ? ' style="width:100%;height:100%"' : ` width="${W}" height="${H}"`} font-family="Arial, Helvetica, sans-serif" role="img" aria-label="Esquema de tablero">`, `<rect width="${W}" height="${H}" fill="#fff"/>`];
  for (const q of prims) {
    if (q.t === 'line') o.push(`<line x1="${q.x1}" y1="${q.y1}" x2="${q.x2}" y2="${q.y2}" stroke="${q.c}" stroke-width="${q.w}" stroke-linecap="round"${q.d ? ` stroke-dasharray="${q.d}"` : ''}/>`);
    else if (q.t === 'rect') o.push(`<rect x="${q.x}" y="${q.y}" width="${q.w}" height="${q.h}" fill="#fff" stroke="${q.c || K}" stroke-width="2"/>`);
    else if (q.t === 'dot') o.push(`<circle cx="${q.cx}" cy="${q.cy}" r="${q.r}" fill="${q.c || K}"/>`);
    else if (q.t === 'ellipse') o.push(`<ellipse cx="${q.cx}" cy="${q.cy}" rx="${q.rx}" ry="${q.ry}" fill="none" stroke="${K}" stroke-width="2"/>`);
    else if (q.t === 'text') o.push(`<text x="${q.x}" y="${q.y}" font-size="${q.sz}" font-weight="${q.w}" fill="${K}" text-anchor="${q.a}">${esc(q.s)}</text>`);
  }
  o.push('</svg>');
  return o.join('\n');
}

/** Primitivas del EDT para el DXF: rectas, textos y elipses ya partidas en segmentos. */
export function primitivasEDT(p) {
  const { prims, ancho, alto } = generarEDT(p);
  const out = [];
  for (const q of prims) {
    if (q.t === 'line') out.push({ t: 'line', capa: q.c === G ? 'EDT_PE' : 'EDT', x1: q.x1, y1: q.y1, x2: q.x2, y2: q.y2 });
    else if (q.t === 'rect') [[q.x, q.y, q.x + q.w, q.y], [q.x + q.w, q.y, q.x + q.w, q.y + q.h], [q.x + q.w, q.y + q.h, q.x, q.y + q.h], [q.x, q.y + q.h, q.x, q.y]].forEach(([x1, y1, x2, y2]) => out.push({ t: 'line', capa: 'EDT', x1, y1, x2, y2 }));
    else if (q.t === 'dot') [0.5, 1].forEach((f) => { for (let i = 0; i < 8; i++) { const a0 = (i / 8) * 2 * Math.PI, a1 = ((i + 1) / 8) * 2 * Math.PI; out.push({ t: 'line', capa: q.c === G ? 'EDT_PE' : 'EDT', x1: q.cx + q.r * f * Math.cos(a0), y1: q.cy + q.r * f * Math.sin(a0), x2: q.cx + q.r * f * Math.cos(a1), y2: q.cy + q.r * f * Math.sin(a1) }); } });
    else if (q.t === 'ellipse') {
      const N = 24;
      for (let i = 0; i < N; i++) {
        const a0 = (i / N) * 2 * Math.PI, a1 = ((i + 1) / N) * 2 * Math.PI;
        out.push({ t: 'line', capa: 'EDT', x1: q.cx + q.rx * Math.cos(a0), y1: q.cy + q.ry * Math.sin(a0), x2: q.cx + q.rx * Math.cos(a1), y2: q.cy + q.ry * Math.sin(a1) });
      }
    } else if (q.t === 'text') out.push({ t: 'text', capa: 'EDT', x: q.x, y: q.y, h: q.sz * 0.75, s: q.s, a: q.a });
  }
  return { prims: out, ancho, alto };
}
