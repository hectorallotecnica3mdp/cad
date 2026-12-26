// Puente CAD -> SED (simulador de tablero). Lógica pura.
import { cableadoCircuito, cableadoAlimentacion } from './plano.js';
import { leerCables } from './materiales.js';
import { cuadroDeCargas } from './loads.js';
import { analizarIluminacion, ambienteDe } from './plano.js';
import { nombreAmbiente } from './rules.js';
import { valoresEDT } from './edt.js';

export const URL_SED = 'https://tecnica3mardel.github.io/SED/';
const TIPOS_SED = ['luz', 'aplique', 'ventilador', 'ventiladorluz', 'extractor', 'interruptor', 'combinacion', 'toma1', 'toma2', 'aire', 'cocina', 'cargaunica', 'cargaespecifica'];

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
    const seccion = leerCables(cableadoCircuito(c).cables)?.seccion; // para el color de la puntera
    circuitos.push({
      id: c.id, nombre: c.nombre, tipo: c.tipo, proteccion: fila?.proteccion || 10, ...(seccion ? { seccion } : {}),
      ...(cuadro.trifasico && fila?.fase ? { fase: fila.fase } : {}), puntos,
    });
  }
  // Tomas y artefactos: nombre del ambiente; las tomas, además, un número correlativo dentro de cada ambiente (de arriba a abajo y de izquierda a derecha).
  const todas = [];
  for (const c of circuitos) for (const q of c.puntos) {
    if (!['toma1', 'toma2', 'aire', 'cocina', 'cargaunica', 'cargaespecifica'].includes(q.tipo)) continue;
    const a = ambienteDe(q, derivados);
    const nombre = a && (a.nombre || (a.tipo ? nombreAmbiente(a.tipo) : ''));
    if (nombre) { q.ambiente = nombre; todas.push(q); }
  }
  const cuenta = new Map();
  for (const q of todas.filter((z) => z.tipo.startsWith('toma')).sort((a, b) => a.y - b.y || a.x - b.x)) {
    cuenta.set(q.ambiente, (cuenta.get(q.ambiente) || 0) + 1);
    q.num = String(cuenta.get(q.ambiente));
  }
  // v2: agrega el tipo de instalación y los calibres del general y el diferencial (SED arma el tablero tetrapolar).
  const seccionLinea = leerCables(cableadoAlimentacion(p).cables)?.seccion;
  return {
    ...(seccionLinea ? { seccionLinea } : {}),
    v: 2, nombre: p.nombre || 'Proyecto', sistema: cuadro.trifasico ? 'tri' : 'mono',
    general: cuadro.general, diferencial: cuadro.diferencial, circuitos,
    ...(cuadro.difPrin ? { difPrincipal: cuadro.difPrin } : {}),
    // DPS del esquema del tablero (EDT): protector contra sobretensiones con su termomagnética, aguas arriba del diferencial.
    ...(valoresEDT(p).dps ? { dps: { a: valoresEDT(p).dpsA, kA: valoresEDT(p).dpsKA, curva: valoresEDT(p).curva } } : {}),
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
