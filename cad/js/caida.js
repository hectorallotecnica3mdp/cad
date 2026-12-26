/**
 * Caída de tensión por circuito, con los largos del recorrido del plano.
 * ΔU = 2 · largo · corriente · ρ / sección (monofásico), con toda la carga del circuito en su punto más alejado.
 * AEA 90364-7-770, 770.15.6: hasta 3 % en iluminación y tomas; se recomienda no más de 1 % en el seccional.
 */
import { canos, canosConectores, cableadoAlimentacion, raizCanos } from './plano.js';
import { verticalesDeGrupo, leerCables, calcularMateriales } from './materiales.js';

export const RHO_CU = 0.0216; // Ω·mm²/m, cobre caliente (70 °C)
export const MAX_PCT = 3, MAX_SECCIONAL_PCT = 1;
const CERCA = 20; // cm
const num = (s) => parseFloat(String(s).replace(',', '.'));
const esLlave = (q) => q.tipo === 'interruptor' || q.tipo === 'combinacion';

/** Devuelve {circuitos: {id: {metros, pct, total, sinRecorrido}}, seccional: {metros, pct} | null}. */
export function caidasDeTension(p, cuadro, derivados = []) {
  const bajada = calcularMateriales(p, derivados).parametros;
  const conectados = bajada.verticales ? canosConectores(p, derivados) : [];
  const V = cuadro.config.tensionMono;
  const grupos = canos(p, derivados).map((g, i) => ({ ...g, vert: bajada.verticales ? verticalesDeGrupo(p, g, conectados[i]) : [] }));
  const largoTramo = (g, i) => {
    let cm = 0;
    for (let j = 1; j < g.tramos[i].length; j++) cm += Math.hypot(g.tramos[i][j].x - g.tramos[i][j - 1].x, g.tramos[i][j].y - g.tramos[i][j - 1].y);
    return cm + (g.circuito ? bajada.bajada : 0) + (g.vert[i] || 0);
  };
  const forzado = (g, i) => leerCables(((p.cablesTramo || {})[g.claves[i]] || {}).cables);

  let seccional = null;
  const alim = grupos.find((g) => !g.circuito);
  if (alim && (p.seccionales || []).length) {
    let metros = 0, suma = 0;
    alim.tramos.forEach((_, i) => {
      const s = num((forzado(alim, i) || leerCables(cableadoAlimentacion(p).cables)).seccion), m = largoTramo(alim, i) / 100;
      metros += m; suma += m / s;
    });
    // en trifásico equilibrado el neutro no suma caída: un solo conductor de ida
    seccional = { metros, pct: ((cuadro.trifasico ? 1 : 2) * suma * cuadro.corrienteTotal * RHO_CU / V) * 100 };
  }

  const raiz = raizCanos(p);
  const circuitos = {};
  for (const f of cuadro.filas) {
    const puntos = p.puntos.filter((q) => q.circuito === f.id && !esLlave(q));
    const g = grupos.find((x) => x.circuito === f.id);
    if (!raiz || !g || !puntos.length) continue;
    const aristas = g.tramos.map((tr, i) => {
      // los tramos con menos de 1,5 mm² son retornos a las llaves: la línea sigue siendo la del circuito
      const o = forzado(g, i), s = o && num(o.seccion) >= 1.5 ? num(o.seccion) : f.seccion, m = largoTramo(g, i) / 100;
      return { a: tr[0], b: tr[tr.length - 1], m, du: (2 * m * f.corriente * RHO_CU) / s };
    });
    // camino de menor caída desde el tablero a cada extremo de tramo
    const nodos = [{ x: raiz.x, y: raiz.y, du: 0, m: 0 }];
    const nodo = (q) => {
      let n = nodos.find((x) => Math.hypot(x.x - q.x, x.y - q.y) <= CERCA);
      if (!n) { n = { x: q.x, y: q.y, du: Infinity, m: 0 }; nodos.push(n); }
      return n;
    };
    const unidas = aristas.map((e) => ({ ...e, a: nodo(e.a), b: nodo(e.b) }));
    for (let cambio = true; cambio;) {
      cambio = false;
      for (const e of unidas) {
        for (const [desde, hasta] of [[e.a, e.b], [e.b, e.a]]) {
          if (desde.du + e.du < hasta.du - 1e-9) { hasta.du = desde.du + e.du; hasta.m = desde.m + e.m; cambio = true; }
        }
      }
    }
    let peor = null, sinRecorrido = 0;
    for (const q of puntos) {
      const n = nodos.find((x) => Math.hypot(x.x - q.x, x.y - q.y) <= CERCA);
      if (!n || n.du === Infinity) { sinRecorrido++; continue; }
      if (!peor || n.du > peor.du) peor = n;
    }
    if (!peor) continue;
    const pct = (peor.du / V) * 100;
    circuitos[f.id] = { metros: peor.m, pct, total: pct + (seccional ? seccional.pct : 0), sinRecorrido };
  }
  return { circuitos, seccional };
}
