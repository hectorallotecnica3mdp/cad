// Catálogo de muebles para el CAD (vista en planta). Medidas en cm.
// Cada mueble se dibuja centrado en (0,0). El frente da hacia +Y (abajo en pantalla);
// cabecera, respaldo y pared trasera quedan hacia -Y. Se escala al ancho/alto de cada mueble.

export const CATALOGO_MUEBLES = [
  { id: 'cama1', grupo: 'Dormitorio', nombre: 'Cama 1 plaza', ancho: 90, alto: 190 },
  { id: 'cama2', grupo: 'Dormitorio', nombre: 'Cama 2 plazas', ancho: 150, alto: 200 },
  { id: 'mesaLuz', grupo: 'Dormitorio', nombre: 'Mesa de luz', ancho: 40, alto: 40 },
  { id: 'placard', grupo: 'Dormitorio', nombre: 'Placard', ancho: 180, alto: 60 },
  { id: 'comoda', grupo: 'Dormitorio', nombre: 'Cómoda', ancho: 120, alto: 45 },
  { id: 'sofa', grupo: 'Living y comedor', nombre: 'Sofá 3 cuerpos', ancho: 200, alto: 90 },
  { id: 'sofa2', grupo: 'Living y comedor', nombre: 'Sofá 2 cuerpos', ancho: 150, alto: 90 },
  { id: 'sillon', grupo: 'Living y comedor', nombre: 'Sillón', ancho: 85, alto: 85 },
  { id: 'mesaRatona', grupo: 'Living y comedor', nombre: 'Mesa ratona', ancho: 80, alto: 50 },
  { id: 'muebleTV', grupo: 'Living y comedor', nombre: 'Mueble de TV', ancho: 150, alto: 40 },
  { id: 'biblioteca', grupo: 'Living y comedor', nombre: 'Biblioteca', ancho: 90, alto: 30 },
  { id: 'mesa', grupo: 'Living y comedor', nombre: 'Mesa 4 sillas', ancho: 120, alto: 80 },
  { id: 'mesa6', grupo: 'Living y comedor', nombre: 'Mesa 6 sillas', ancho: 180, alto: 90 },
  { id: 'mesaRedonda', grupo: 'Living y comedor', nombre: 'Mesa redonda 4 sillas', ancho: 100, alto: 100 },
  { id: 'silla', grupo: 'Living y comedor', nombre: 'Silla', ancho: 45, alto: 45 },
  { id: 'escritorio', grupo: 'Estudio', nombre: 'Escritorio con PC', ancho: 120, alto: 70 },
  { id: 'heladera', grupo: 'Cocina y lavadero', nombre: 'Heladera', ancho: 70, alto: 70 },
  { id: 'cocina', grupo: 'Cocina y lavadero', nombre: 'Cocina con horno', ancho: 60, alto: 60 },
  { id: 'mesada', grupo: 'Cocina y lavadero', nombre: 'Mesada', ancho: 200, alto: 60 },
  { id: 'mesadaPileta', grupo: 'Cocina y lavadero', nombre: 'Mesada con pileta', ancho: 180, alto: 60 },
  { id: 'lavarropas', grupo: 'Cocina y lavadero', nombre: 'Lavarropas', ancho: 60, alto: 60 },
  { id: 'termotanque', grupo: 'Cocina y lavadero', nombre: 'Termotanque', ancho: 45, alto: 45 },
  { id: 'bano', grupo: 'Baño', nombre: 'Inodoro', ancho: 40, alto: 65 },
  { id: 'bidet', grupo: 'Baño', nombre: 'Bidet', ancho: 38, alto: 58 },
  { id: 'pileta', grupo: 'Baño', nombre: 'Lavatorio', ancho: 60, alto: 50 },
  { id: 'ducha', grupo: 'Baño', nombre: 'Ducha', ancho: 80, alto: 80 },
  { id: 'banera', grupo: 'Baño', nombre: 'Bañera', ancho: 70, alto: 170 },
];

export function mueblePorId(id) {
  return CATALOGO_MUEBLES.find((m) => m.id === id) || CATALOGO_MUEBLES[0];
}

// ---- constructores de primitivas ----
const L = (x1, y1, x2, y2) => ({ t: 'line', x1, y1, x2, y2 });
const C = (x, y, r) => ({ t: 'circle', x, y, r });
const poly = (pts) => pts.map((p, i) => { const q = pts[(i + 1) % pts.length]; return L(p[0], p[1], q[0], q[1]); });
const rect = (x1, y1, x2, y2) => poly([[x1, y1], [x2, y1], [x2, y2], [x1, y2]]);
/** Rectángulo con esquinas redondeadas (r en cm). */
function rr(x1, y1, x2, y2, r) {
  r = Math.min(r, (x2 - x1) / 2, (y2 - y1) / 2);
  if (r < 0.5) return rect(x1, y1, x2, y2);
  const P = Math.PI;
  return [
    L(x1 + r, y1, x2 - r, y1), L(x2, y1 + r, x2, y2 - r), L(x2 - r, y2, x1 + r, y2), L(x1, y2 - r, x1, y1 + r),
    { t: 'arc', cx: x1 + r, cy: y1 + r, r, a0: P, delta: P / 2 },
    { t: 'arc', cx: x2 - r, cy: y1 + r, r, a0: -P / 2, delta: P / 2 },
    { t: 'arc', cx: x2 - r, cy: y2 - r, r, a0: 0, delta: P / 2 },
    { t: 'arc', cx: x1 + r, cy: y2 - r, r, a0: P / 2, delta: P / 2 },
  ];
}
const el = (cx, cy, rx, ry, n = 28) =>
  poly(Array.from({ length: n }, (_, i) => [cx + rx * Math.cos((2 * Math.PI * i) / n), cy + ry * Math.sin((2 * Math.PI * i) / n)]));
/** Silla de 42 cm centrada en (cx,cy); (dx,dy) apunta hacia el respaldo. */
function silla(cx, cy, dx, dy, s = 42) {
  const h = s / 2, k = h - 6, px = -dy, py = dx;
  return [...rr(cx - h, cy - h, cx + h, cy + h, 6),
    L(cx + dx * k + px * (h - 4), cy + dy * k + py * (h - 4), cx + dx * k - px * (h - 4), cy + dy * k - py * (h - 4))];
}

export function primitivasMueble(tipo, ancho, alto) {
  const m = mueblePorId(tipo);
  const W = ancho || m.ancho, H = alto || m.alto, w = W / 2, h = H / 2;
  const o = [];
  switch (tipo) {
    case 'cama1': case 'cama2': {
      const n = W >= 130 ? 2 : 1, aw = (W - 24 - (n - 1) * 6) / n, yf = -h + H * 0.38;
      o.push(...rr(-w, -h, w, h, 5), ...rect(-w, -h, w, -h + 6));
      for (let i = 0; i < n; i++) { const x1 = -w + 12 + i * (aw + 6); o.push(...rr(x1, -h + 10, x1 + aw, -h + 42, 7)); }
      o.push(L(-w + 2, yf, w - 2, yf), L(-w + 2, yf + 7, w - 2, yf + 7));
      break;
    }
    case 'mesaLuz':
      o.push(...rr(-w, -h, w, h, 3), C(0, -h + 13, 6.5), C(0, -h + 13, 3), L(-w + 3, h - 12, w - 3, h - 12), L(-5, h - 7, 5, h - 7));
      break;
    case 'placard': {
      const n = Math.max(2, Math.round(W / 60));
      o.push(...rect(-w, -h, w, h), ...rect(-w + 2, -h + 2, w - 2, h - 2), L(-w + 5, -h * 0.35, w - 5, -h * 0.35));
      for (let i = 1; i < n; i++) { const x = -w + (W * i) / n; o.push(L(x, -h + 2, x, h - 2), L(x - 6, h - 2, x - 6, h - 9), L(x + 6, h - 2, x + 6, h - 9)); }
      break;
    }
    case 'comoda': {
      const n = Math.max(2, Math.round(W / 40));
      o.push(...rr(-w, -h, w, h, 3), ...rect(-w + 3, -h + 3, w - 3, h - 3));
      for (let i = 0; i < n; i++) { const cx = -w + (W * (i + 0.5)) / n; if (i) o.push(L(-w + (W * i) / n, h - 14, -w + (W * i) / n, h - 3)); o.push(L(cx - 5, h - 8, cx + 5, h - 8)); }
      break;
    }
    case 'sofa': case 'sofa2': case 'sillon': {
      const n = tipo === 'sofa' ? 3 : tipo === 'sofa2' ? 2 : 1, br = 17, ba = 16, iw = W - 2 * br;
      o.push(...rr(-w, -h, w, h, 9), ...rr(-w + br, -h + ba, w - br, h - 4, 5));
      for (let i = 0; i < n; i++) o.push(...rr(-w + br + (iw * i) / n + 1.5, -h + ba + 2, -w + br + (iw * (i + 1)) / n - 1.5, h - 7, 5));
      o.push(L(-w + 4, -h + ba / 2, w - 4, -h + ba / 2));
      break;
    }
    case 'mesaRatona':
      o.push(...rr(-w, -h, w, h, 4), ...rr(-w + 4, -h + 4, w - 4, h - 4, 2), L(-w * 0.5, h - 9, -w * 0.15, -h + 9), L(-w * 0.35, h - 9, w * 0.0, -h + 9));
      break;
    case 'muebleTV':
      o.push(...rr(-w, -h, w, h, 2), ...rect(-w * 0.35, -h + 6, w * 0.35, -h + 10), L(-w * 0.35, -h + 8, w * 0.35, -h + 8),
        L(0, -h + 10, 0, -h + 14), L(-6, -h + 14, 6, -h + 14), L(0, -h + 18, 0, h), L(-4, h - 6, -4, h - 14), L(4, h - 6, 4, h - 14));
      break;
    case 'biblioteca': {
      const n = Math.max(2, Math.round(W / 30));
      o.push(...rect(-w, -h, w, h), ...rect(-w + 2, -h + 2, w - 2, h - 2));
      for (let i = 1; i < n; i++) o.push(L(-w + (W * i) / n, -h + 2, -w + (W * i) / n, h - 2));
      break;
    }
    case 'mesa': case 'mesa6': {
      const nl = tipo === 'mesa6' ? 3 : 2, cs = 42;
      o.push(...rr(-w, -h, w, h, 4), ...rr(-w + 4, -h + 4, w - 4, h - 4, 2));
      for (let i = 0; i < nl; i++) { const cx = -w + (W * (i + 0.5)) / nl; o.push(...silla(cx, -h - 4 - cs / 2, 0, -1), ...silla(cx, h + 4 + cs / 2, 0, 1)); }
      break;
    }
    case 'mesaRedonda': {
      const cs = 42, d = w + 4 + cs / 2;
      o.push(C(0, 0, w), C(0, 0, w - 4), ...silla(0, -d, 0, -1), ...silla(0, d, 0, 1), ...silla(-d, 0, -1, 0), ...silla(d, 0, 1, 0));
      break;
    }
    case 'silla': o.push(...silla(0, 0, 0, -1, Math.min(W, H))); break;
    case 'escritorio':
      o.push(...rr(-w, -h, w, h, 3), ...rect(-24, -h + 8, 24, -h + 12), ...rect(-4, -h + 12, 4, -h + 18), ...rr(-18, -h + 26, 18, -h + 38, 1.5),
        ...el(30, -h + 32, 3.5, 5, 12), ...silla(0, h + 4 + 22, 0, 1, 44));
      break;
    case 'heladera':
      o.push(...rr(-w, -h, w, h, 3), L(-w, -h + 8, w, -h + 8), L(-12, -h + 2.5, 12, -h + 2.5), L(-12, -h + 5.5, 12, -h + 5.5),
        ...rr(-w + 3, -h + 11, w - 3, h - 3, 2), L(w - 9, h - 3, w - 9, h - 20));
      break;
    case 'cocina': {
      const bx = w * 0.48, ys = [-h * 0.42, h * 0.18], rs = [9, 6];
      o.push(...rr(-w, -h, w, h, 3), ...rect(-w + 2, -h + 2, w - 2, h - 2));
      [-1, 1].forEach((sx, i) => ys.forEach((y, j) => { const r = rs[(i + j) % 2]; o.push(C(sx * bx, y, r), C(sx * bx, y, r * 0.5)); }));
      for (let i = 0; i < 4; i++) o.push(C(-18 + i * 12, h - 5, 2));
      o.push(L(-w + 8, h - 11, w - 8, h - 11));
      break;
    }
    case 'mesada':
      o.push(...rect(-w, -h, w, h), L(-w, h - 4, w, h - 4));
      break;
    case 'mesadaPileta': {
      const x0 = w - 88;
      o.push(...rect(-w, -h, w, h), L(-w, h - 4, w, h - 4));
      for (const dx of [0, 42]) o.push(...rr(x0 + dx, -h + 7, x0 + dx + 38, h - 9, 4), C(x0 + dx + 19, 2, 2.5));
      o.push(C(x0 + 40, -h + 4, 2), L(x0 + 40, -h + 2, x0 + 40, -h + 6));
      break;
    }
    case 'lavarropas': {
      const cy = 6, r = Math.min(w, (H - 12) / 2) - 6;
      o.push(...rr(-w, -h, w, h, 3), L(-w, -h + 12, w, -h + 12), C(-w + 12, -h + 6, 2.5), ...rect(4, -h + 3, w - 6, -h + 9), C(0, cy, r), C(0, cy, r * 0.72));
      break;
    }
    case 'termotanque': o.push(C(0, 0, w), C(0, 0, w - 4), C(0, -h + 9, 3), L(-5, h - 5, 5, h - 5)); break;
    case 'bano': {
      const tk = 18, cy = -h + tk + (H - tk) / 2, ry = (H - tk) / 2;
      o.push(...rr(-w + 2, -h, w - 2, -h + tk, 3), C(0, -h + tk / 2, 3), ...el(0, cy, w - 2, ry - 1, 32), ...el(0, cy + 1, w - 8, ry - 8, 28));
      break;
    }
    case 'bidet':
      o.push(...rr(-w + 2, -h, w - 2, -h + 9, 3), C(0, -h + 4.5, 2), ...el(0, 4, w - 1, h - 6, 28), ...el(0, 5, w - 7, h - 13, 24), C(0, 8, 1.8));
      break;
    case 'pileta':
      o.push(...rr(-w, -h, w, h, 4), ...el(0, 3, w - 10, h - 10, 30), C(0, 3, 2.2), C(0, -h + 6, 2), C(-9, -h + 5, 1.6), C(9, -h + 5, 1.6));
      break;
    case 'ducha':
      o.push(...rr(-w, -h, w, h, 3), ...rr(-w + 4, -h + 4, w - 4, h - 4, 2), C(0, 0, 3.5), C(0, 0, 1.2), C(-w + 12, -h + 12, 5), C(-w + 12, -h + 12, 2.2));
      break;
    case 'banera':
      o.push(...rr(-w, -h, w, h, 9), ...rr(-w + 7, -h + 7, w - 7, h - 7, 20), C(0, h - 20, 2.5), C(-8, -h + 3.5, 2), C(8, -h + 3.5, 2));
      break;
    default: o.push(...rect(-w, -h, w, h), L(-w, -h, w, h), L(-w, h, w, -h));
  }
  return o;
}

/** Primitivas en coordenadas del plano (ya trasladadas y rotadas): para PDF y DXF. */
export function primitivasMuebleMundo(mu) {
  const a = ((mu.rot || 0) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const R = (x, y) => [mu.x + x * c - y * s, mu.y + x * s + y * c];
  return primitivasMueble(mu.tipo, mu.ancho, mu.alto).map((pr) => {
    if (pr.t === 'line') { const [x1, y1] = R(pr.x1, pr.y1), [x2, y2] = R(pr.x2, pr.y2); return { t: 'line', x1, y1, x2, y2 }; }
    if (pr.t === 'circle') { const [x, y] = R(pr.x, pr.y); return { ...pr, x, y }; }
    if (pr.t === 'arc') { const [cx, cy] = R(pr.cx, pr.cy); return { ...pr, cx, cy, a0: pr.a0 + a }; }
    return pr;
  });
}
