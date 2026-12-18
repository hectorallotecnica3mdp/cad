// Qué llave enciende qué luz (lógica pura): ambiente de cada punto, números de identificación y mando de cada llave.
// Los números chicos que se ven en el plano salen de acá: la llave y las luces que enciende llevan el mismo.
import { pointInPolygon, projectOnSegment } from './geometry.js';
import { ES_LUZ, ES_LLAVE } from './rules.js';

const TOLERANCIA_MURO = 45; // una llave sobre el muro o en el vano de la puerta sigue siendo de la habitación que está al lado

/** Ambiente al que pertenece un punto: el que lo contiene o, si está sobre el muro, el más cercano (hasta 45 cm). */
export function ambienteDe(punto, derivados, tol = TOLERANCIA_MURO) {
  if (!derivados || !derivados.length) return null;
  const dentro = derivados.find((a) => a.poly && pointInPolygon(punto, a.poly));
  if (dentro) return dentro;
  let mejor = null;
  for (const a of derivados) {
    if (!a.poly || a.poly.length < 2) continue;
    for (let i = 0; i < a.poly.length; i++) {
      const d = projectOnSegment(punto, a.poly[i], a.poly[(i + 1) % a.poly.length]).d;
      if (d <= tol && (!mejor || d < mejor.d)) mejor = { a, d };
    }
  }
  return mejor ? mejor.a : null;
}

const man = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/**
 * Luces de la habitación de una llave. Sin datos de ambientes (o si la llave no está en ninguno) se usa el criterio
 * anterior: la luz más cercana.
 */
export function lucesDeLlave(llave, luces, derivados) {
  const ambiente = ambienteDe(llave, derivados);
  if (!ambiente) {
    const z = luces.reduce((m, c) => (!m || man(llave, c) < man(llave, m) ? c : m), null);
    return z ? [z] : [];
  }
  return luces.filter((z) => pointInPolygon(z, ambiente.poly));
}

const texto = (n) => (n === undefined || n === null ? '' : String(n).trim().slice(0, 3));

/** Número escrito a mano en un punto ('' si no tiene). */
export const numeroManual = (q) => texto(q.num);

/**
 * Analiza la iluminación de cada circuito.
 *  - Una llave sin número comanda las luces de su habitación (las que no tienen número propio) y recibe un número automático:
 *    las llaves que comandan las mismas luces comparten número (combinaciones).
 *  - Si se escribe un número en una llave, ese es su número (y el de las luces que comanda).
 *  - Si se escribe un número en una luz, solo la comandan las llaves con ese mismo número (aunque estén en otra habitación).
 * Devuelve { llaves: Map(id → { num, luces: [ids] }), luces: Map(id → { num, llaves: [ids] }) }.
 */
export function analizarIluminacion(p, derivados = []) {
  const llaves = new Map(), luces = new Map();
  const porCircuito = new Map();
  for (const q of p.puntos || []) {
    if (!q.circuito || !(ES_LUZ.has(q.tipo) || ES_LLAVE.has(q.tipo))) continue;
    if (!porCircuito.has(q.circuito)) porCircuito.set(q.circuito, { L: [], K: [] });
    porCircuito.get(q.circuito)[ES_LUZ.has(q.tipo) ? 'L' : 'K'].push(q);
  }
  const orden = (a, b) => a.y - b.y || a.x - b.x;
  for (const { L, K } of porCircuito.values()) {
    K.sort(orden); L.sort(orden);
    const libres = L.filter((z) => !numeroManual(z));
    const usados = new Set([...L, ...K].map(numeroManual).filter(Boolean));
    const habitacion = new Map(K.map((l) => [l.id, lucesDeLlave(l, libres, derivados)]));
    const porGrupo = new Map();
    let siguiente = 1;
    const nuevoNumero = () => { while (usados.has(String(siguiente))) siguiente++; usados.add(String(siguiente)); return String(siguiente); };
    const numLlave = new Map();
    for (const l of K) {
      const manual = numeroManual(l);
      if (manual) { numLlave.set(l.id, manual); continue; }
      const clave = habitacion.get(l.id).map((z) => z.id).sort().join('|') || `sola:${l.id}`;
      if (!porGrupo.has(clave)) porGrupo.set(clave, nuevoNumero());
      numLlave.set(l.id, porGrupo.get(clave));
    }
    for (const l of K) {
      const n = numLlave.get(l.id);
      const propias = L.filter((z) => numeroManual(z) && numeroManual(z) === n);
      const ids = [...new Set([...propias, ...habitacion.get(l.id)].map((z) => z.id))];
      llaves.set(l.id, { num: n, luces: ids });
    }
    for (const z of L) {
      const manual = numeroManual(z);
      const ls = K.filter((l) => llaves.get(l.id).luces.includes(z.id));
      const nums = manual ? [manual] : [...new Set(ls.map((l) => numLlave.get(l.id)))];
      luces.set(z.id, { num: nums.join('·'), llaves: ls.map((l) => l.id) });
    }
  }
  return { llaves, luces };
}
