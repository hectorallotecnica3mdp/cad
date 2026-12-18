// Geometría pura (sin DOM). Unidades: centímetros.

export const TOL = 0.5;

export const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
export const wallLength = (w) => Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
export const cm2ToM2 = (cm2) => cm2 / 10000;

/** Área con signo (shoelace). Positiva si el polígono es antihorario en coordenadas matemáticas. */
export function signedArea(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}
export const polygonArea = (pts) => Math.abs(signedArea(pts));

export function polygonPerimeter(pts) {
  let s = 0;
  for (let i = 0; i < pts.length; i++) s += dist(pts[i], pts[(i + 1) % pts.length]);
  return s;
}

export function pointInPolygon(p, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function bbox(pts) {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const p of pts) {
    x1 = Math.min(x1, p.x); y1 = Math.min(y1, p.y);
    x2 = Math.max(x2, p.x); y2 = Math.max(y2, p.y);
  }
  return { x1, y1, x2, y2, w: x2 - x1, h: y2 - y1 };
}

/** Proyección de p sobre el segmento a-b. t en [0,1]. */
export function projectOnSegment(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  let t = l2 === 0 ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
  t = Math.max(0, Math.min(1, t));
  const x = a.x + t * dx, y = a.y + t * dy;
  return { t, x, y, d: Math.hypot(p.x - x, p.y - y) };
}

/**
 * Cruce propio (interior a ambos segmentos). Devuelve {x,y} o null.
 * Nota: descarta cruces a menos de TOL de un extremo; los encuentros en T
 * se detectan aparte con projectOnSegment en buildGraph.
 */
export function segmentCross(a, b, c, d) {
  const r = { x: b.x - a.x, y: b.y - a.y };
  const s = { x: d.x - c.x, y: d.y - c.y };
  const den = r.x * s.y - r.y * s.x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den;
  const u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / den;
  const lr = Math.hypot(r.x, r.y), ls = Math.hypot(s.x, s.y);
  const et = TOL / lr, eu = TOL / ls;
  if (t <= et || t >= 1 - et || u <= eu || u >= 1 - eu) return null;
  return { x: a.x + t * r.x, y: a.y + t * r.y };
}

/** Punto medio de la porción más larga de una recta horizontal por el centroide, dentro del polígono. */
export function labelPoint(poly) {
  const A = signedArea(poly);
  let cx = 0, cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const f = a.x * b.y - b.x * a.y;
    cx += (a.x + b.x) * f; cy += (a.y + b.y) * f;
  }
  cx /= 6 * A; cy /= 6 * A;
  let best = null;
  for (const dy of [0, 7, -7, 23, -23, 61, -61]) {
    const y = cy + dy;
    const xs = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      if ((a.y > y) !== (b.y > y)) xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x));
    }
    xs.sort((m, n) => m - n);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const len = xs[i + 1] - xs[i];
      if (!best || len > best.len) best = { len, x: (xs[i] + xs[i + 1]) / 2, y };
    }
    // Cortar en cuanto haya un candidato: probamos primero el centroide y
    // luego desplazamientos por si el centroide cae fuera del polígono.
    if (best) break;
  }
  return best ? { x: best.x, y: best.y } : { x: cx, y: cy };
}

/**
 * Convierte muros (que pueden cruzarse o tocarse en T) en un grafo plano
 * de nodos y aristas, partiendo los muros donde corresponde.
 */
export function buildGraph(walls) {
  const nodes = [];
  const nodeId = (p) => {
    for (let i = 0; i < nodes.length; i++) if (Math.hypot(nodes[i].x - p.x, nodes[i].y - p.y) <= TOL) return i;
    nodes.push({ x: p.x, y: p.y });
    return nodes.length - 1;
  };
  const edgeSet = new Set();
  const edges = [];
  walls.forEach((w, i) => {
    const a = { x: w.x1, y: w.y1 }, b = { x: w.x2, y: w.y2 };
    if (dist(a, b) < TOL) return;
    const cuts = [{ t: 0, p: a }, { t: 1, p: b }];
    walls.forEach((o, j) => {
      if (i === j) return;
      const c = { x: o.x1, y: o.y1 }, d = { x: o.x2, y: o.y2 };
      for (const q of [c, d]) {
        const pr = projectOnSegment(q, a, b);
        if (pr.d <= TOL && pr.t > 0 && pr.t < 1) cuts.push({ t: pr.t, p: { x: q.x, y: q.y } });
      }
      const x = segmentCross(a, b, c, d);
      if (x) cuts.push({ t: projectOnSegment(x, a, b).t, p: x });
    });
    cuts.sort((m, n) => m.t - n.t);
    for (let k = 0; k + 1 < cuts.length; k++) {
      const u = nodeId(cuts[k].p), v = nodeId(cuts[k + 1].p);
      if (u === v) continue;
      const key = u < v ? `${u}-${v}` : `${v}-${u}`;
      if (edgeSet.has(key)) continue;
      edgeSet.add(key);
      edges.push([u, v]);
    }
  });
  return { nodes, edges };
}

/** Detecta los recintos cerrados formados por los muros. */
export function detectRooms(walls, minAreaCm2 = 400) {
  const { nodes, edges } = buildGraph(walls);
  const adj = nodes.map(() => new Set());
  for (const [u, v] of edges) { adj[u].add(v); adj[v].add(u); }
  // Eliminar tramos colgantes (no cierran recinto).
  let changed = true;
  while (changed) {
    changed = false;
    adj.forEach((set, u) => {
      if (set.size === 1) {
        const [v] = set;
        adj[v].delete(u); set.clear(); changed = true;
      }
    });
  }
  const sorted = nodes.map((n, u) =>
    [...adj[u]].sort((p, q) =>
      Math.atan2(nodes[p].y - n.y, nodes[p].x - n.x) - Math.atan2(nodes[q].y - n.y, nodes[q].x - n.x)));
  const used = new Set();
  const rooms = [];
  for (let u = 0; u < nodes.length; u++) {
    for (const v0 of sorted[u]) {
      if (used.has(`${u}>${v0}`)) continue;
      const poly = [];
      let a = u, b = v0, guard = 0;
      while (!used.has(`${a}>${b}`) && guard++ < 10000) {
        used.add(`${a}>${b}`);
        poly.push({ x: nodes[a].x, y: nodes[a].y });
        const list = sorted[b];
        const idx = list.indexOf(a);
        const next = list[(idx - 1 + list.length) % list.length];
        a = b; b = next;
      }
      const area = signedArea(poly);
      if (area > minAreaCm2) {
        rooms.push({
          poly,
          area,
          perimeter: polygonPerimeter(poly),
          anchor: labelPoint(poly),
        });
      }
    }
  }
  rooms.sort((p, q) => p.anchor.y - q.anchor.y || p.anchor.x - q.anchor.x);
  return rooms;
}

/** Muro más cercano a p (dentro de maxDist). */
export function nearestWall(p, walls, maxDist) {
  let best = null;
  for (const w of walls) {
    const pr = projectOnSegment(p, { x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 });
    if (pr.d <= maxDist && (!best || pr.d < best.d)) best = { wall: w, ...pr };
  }
  return best;
}