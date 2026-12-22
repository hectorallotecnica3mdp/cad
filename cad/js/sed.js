// Puente CAD -> SED (simulador de tablero). Lógica pura.
import { cuadroDeCargas } from './loads.js';
import { analizarIluminacion, ambienteDe } from './plano.js';
import { nombreAmbiente } from './rules.js';

export const URL_SED = 'https://tecnica3mardel.github.io/SED/';
const TIPOS_SED = ['luz', 'aplique', 'interruptor', 'combinacion', 'toma1', 'toma2', 'aire', 'cocina'];

export function descriptorSED(p, derivados = []) {
  const ilum = analizarIluminacion(p, derivados);
  const cuadro = cuadroDeCargas(p);
  const filas = cuadro.filas;
  const circuitos = [];
  for (const c of p.circuitos) {
    const puntos = p.puntos
      .filter((q) => q.circuito === c.id && TIPOS_SED.includes(q.tipo))
      .map((q) => ({
        id: q.id, tipo: q.tipo, x: Math.round(q.x), y: Math.round(q.y),
        ...(q.nombre ? { nombre: q.nombre } : {}), ...(q.va ? { va: q.va } : {}),
      }));
    // Cada llave comanda las luces (centros y apliques) de SU habitación o con su mismo número; SED lo usa en lugar de buscar la más cercana.
    for (const q of puntos) {
      const llave = ilum.llaves.get(q.id), luz = ilum.luces.get(q.id);
      if (llave) { q.comanda = llave.luces; q.num = llave.num; } else if (luz && luz.num) q.num = luz.num;
      // Nombre del ambiente (el SED nombra «Living-comedor 3»): la luz usa el suyo; la llave, el de la primera luz que enciende.
      if (llave || luz) {
        const ref = llave ? p.puntos.find((z) => z.id === llave.luces[0]) || q : q;
        const a = ambienteDe(ref, derivados);
        const nombre = a && (a.nombre || (a.tipo ? nombreAmbiente(a.tipo) : ''));
        if (nombre) q.ambiente = nombre;
      }
    }
    if (!puntos.length) continue;
    const fila = filas.find((f) => f.id === c.id);
    circuitos.push({
      id: c.id, nombre: c.nombre, tipo: c.tipo, proteccion: fila?.proteccion || 10,
      ...(cuadro.trifasico && fila?.fase ? { fase: fila.fase } : {}), puntos,
    });
  }
  // v2: agrega el tipo de instalación y los calibres del general y el diferencial (SED arma el tablero tetrapolar).
  return {
    v: 2, nombre: p.nombre || 'Proyecto', sistema: cuadro.trifasico ? 'tri' : 'mono',
    general: cuadro.general, diferencial: cuadro.diferencial, circuitos,
  };
}

export function codificar(d) {
  const bytes = new TextEncoder().encode(JSON.stringify(d));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Devuelve la URL de SED o null si no hay puntos asignados a circuitos. */
export function urlSED(p, derivados = []) {
  const d = descriptorSED(p, derivados);
  return d.circuitos.length ? `${URL_SED}#cad=${codificar(d)}` : null;
}
