// EDT · Esquema de tablero: esquema unifilar con la simbología normalizada (termomagnética, diferencial, PE).
// Función pura: arma el SVG a partir del proyecto. [aproximado: símbolos según IRAM 2010 / AEA 90364, a verificar con la norma]
import { cuadroDeCargas } from './loads.js';
import { cableadoCircuito, cableadoAlimentacion } from './plano.js';

export const PDC_DEFECTO = { general: 6, circuitos: 4.5, diferencial: 6, sensibilidadMA: 30 };
export const PDC_OPCIONES = [3, 4.5, 6, 10, 15, 25];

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
  const H = 1040;
  const cx = W / 2;
  const x0 = (W - n * S) / 2 + S / 2;
  const prims = []; // {t:'line'|'ellipse'|'rect'|'text', ...} en px de pantalla (y hacia abajo)
  const ln = (x1, y1, x2, y2, w = 2, c = K, d = '') => prims.push({ t: 'line', x1, y1, x2, y2, w, c, d });
  const pl = (pts, w = 2) => { for (let i = 0; i < pts.length - 1; i++) ln(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w); };
  const t = (x, y, s, sz = 16, w = 400, a = 'middle') => prims.push({ t: 'text', x, y, s: String(s), sz, w, a });
  const rect = (x, y, w, h) => prims.push({ t: 'rect', x, y, w, h });
  const elipse = (cx, cy, rx, ry) => prims.push({ t: 'ellipse', cx, cy, rx, ry });
  const marca = (x, y) => { ln(x - 6, y - 6, x + 6, y + 6, 1.8); ln(x + 6, y - 6, x - 6, y + 6, 1.8); };
  const cables2 = (x, y) => { ln(x - 8, y + 5, x + 8, y - 5, 1.8); ln(x - 8, y + 11, x + 8, y + 1, 1.8); };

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
  const polos = cg.trifasico ? 4 : 2;
  // Tablero principal
  cajaTableros(cx - 180, 40, 360, 280);
  t(cx - 168, 66, 'TP', 15, 700, 'start');
  const yb = itm(cx, 70, 0.13);
  ln(cx, yb, cx, 320);
  t(cx + 58, 130, `${polos} x ${cg.general} A`, 20, 400, 'start'); t(cx + 58, 158, `C ${kA(v.general)} kA`, 20, 400, 'start');
  ln(cx + 32, 40, cx + 32, 430, 3, G, '16 10');
  // Alimentación seccional
  const al = cableadoAlimentacion(p);
  ln(cx, 320, cx, 470); cables2(cx, 380);
  t(cx + 58, 365, al.cables.replace(/^2 x/, `${polos} x`).replace(/^4 x/, `${polos} x`), 19, 400, 'start'); t(cx + 58, 391, caño(al.cano), 19, 400, 'start');
  // Tablero seccional
  cajaTableros(40, 420, W - 80, H - 460);
  t(54, 446, 'TS', 15, 700, 'start');
  ln(cx, 470, cx, 516);
  dif(cx, 516);
  t(cx + 80, 580, `${polos} x ${cg.diferencial} A`, 20, 400, 'start'); t(cx + 80, 608, `${v.sensibilidadMA} mA`, 20, 400, 'start');
  t(cx + 80, 634, `Icn ${kA(v.diferencial)} kA`, 16, 400, 'start');
  ln(cx, 666, cx, 730); cables2(cx, 695);
  // Barra y PE
  const xa = x0 - 40, xb = x0 + (n - 1) * S + 40;
  ln(Math.min(xa, cx - 20), 730, Math.max(xb, cx + 20), 730, 3.5);
  ln(x0 + 34, 708, Math.max(x0 + (n - 1) * S + 34, cx + 40), 708, 3, G, '16 10');
  ln(cx + 32, 430, cx + 32, 708, 3, G, '16 10');
  filas.forEach((f, i) => {
    const c = p.circuitos.find((q) => q.id === f.id) || {};
    const x = x0 + i * S;
    ln(x, 730, x, 745);
    const yEnd = itm(x, 745, 0.115);
    ln(x, yEnd, x, 885);
    ln(x + 34, 708, x + 34, 900, 3, G, '16 10');
    t(x + 50, 830, `2 x ${f.proteccion} A`, 16, 400, 'start'); t(x + 50, 852, `C ${kA(pdcDeCircuito(p, c))} kA`, 16, 400, 'start');
    const cab = cableadoCircuito(c);
    t(x, 935, cab.cables, 16); t(x, 957, caño(cab.cano), 16);
    const nom = String(f.nombre || f.tipo); t(x, 979, nom.length > 22 ? nom.slice(0, 21) + '…' : nom, 16, 700);
  });
  return { svg: aSVG(prims, W, H, fit), ancho: W, alto: H, prims };
}

/** Dibuja las primitivas como SVG. */
function aSVG(prims, W, H, fit) {
  const o = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"${fit ? ' style="width:100%;height:100%"' : ` width="${W}" height="${H}"`} font-family="Arial, Helvetica, sans-serif" role="img" aria-label="Esquema de tablero">`, `<rect width="${W}" height="${H}" fill="#fff"/>`];
  for (const q of prims) {
    if (q.t === 'line') o.push(`<line x1="${q.x1}" y1="${q.y1}" x2="${q.x2}" y2="${q.y2}" stroke="${q.c}" stroke-width="${q.w}" stroke-linecap="round"${q.d ? ` stroke-dasharray="${q.d}"` : ''}/>`);
    else if (q.t === 'rect') o.push(`<rect x="${q.x}" y="${q.y}" width="${q.w}" height="${q.h}" fill="#fff" stroke="${K}" stroke-width="2"/>`);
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
