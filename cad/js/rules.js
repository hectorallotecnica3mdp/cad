// =====================================================================
//  REGLAS DE INSTALACIÓN ELÉCTRICA — EDITABLE
//  Herramienta de aprendizaje. NO reemplaza el proyecto de un instalador
//  matriculado ni la reglamentación AEA vigente.
//
//  Marcado de confianza de cada valor:
//    [fuente]      cifra tomada de una publicación técnica que cita la tabla
//                  de la AEA indicada (fuente secundaria: verificar contra la
//                  edición oficial de la AEA).
//    [aproximado]  no se pudo verificar; valor razonable de trabajo.
//
//  Fuentes consultadas:
//   (1) EGC, "Grados de electrificación de una vivienda: circuitos y bocas
//       mínimas" — cita AEA 90364-7-770 (ed. 2017): Tablas 770.7.I, 770.7.II,
//       770.7.III, 770.8.I/II. https://egc.globalepika.net.ar/blog/nota/grados-de-electrificacion-de-una-vivienda-circuitos-y-bocas-minimas
//   (2) EGC, "IUG, TUG y TUE: qué es cada circuito y qué puede alimentar" —
//       cita AEA 90364-7-770 (límites de bocas y protección, 770.14.2.3).
//   (3) EGC, "¿Qué sección de cable va en cada circuito de una vivienda?" —
//       cita Tabla 770.11.I (secciones mínimas) y corrientes admisibles.
//   (4) AEA 90364-7-771 (índice): https://aea.org.ar/wp-content/uploads/2017/10/90364-7-771-1.pdf
//       (la 770 es la edición que reemplaza a la 771 en el uso corriente).
// =====================================================================

export const TENSION = 220; // V monofásico [fuente 1/3]

// ---- Grados de electrificación (Tabla 770.7.I) [fuente 1] -------------
// Superficie = cubierta + 50 % de semicubierta.
export const GRADOS = [
  { id: 'minimo', nombre: 'Mínimo', hasta: 60 },
  { id: 'medio', nombre: 'Medio', hasta: 130 },
  { id: 'elevado', nombre: 'Elevado', hasta: 200 },
  { id: 'superior', nombre: 'Superior', hasta: Infinity },
];

export function gradoPorSuperficie(m2) {
  return GRADOS.find((g) => m2 <= g.hasta) || GRADOS[GRADOS.length - 1];
}

// ---- Circuitos mínimos (Tabla 770.7.II) [fuente 1] ----------------------
// Variantes admitidas [IUG, TUG]; `total` es la cantidad mínima de circuitos.
// En "superior" el 6.º circuito es de libre elección.
export const CIRCUITOS_MIN = {
  minimo: { total: 2, variantes: [[1, 1]] },
  medio: { total: 3, variantes: [[2, 1], [1, 2]] },
  elevado: { total: 5, variantes: [[2, 3], [3, 2]] },
  superior: { total: 6, variantes: [[2, 3], [3, 2]] },
};

// ---- Tipos de circuito -------------------------------------------------
// maxBocas: 15 por circuito [fuente 2]. maxProt: protección máxima del tipo
// (IUG 16 A, TUG 20 A, TUE 32 A) [fuente 2]. minProt: valor de uso corriente
// [aproximado].
export const TIPOS_CIRCUITO = {
  IUG: { nombre: 'Iluminación de uso general', maxBocas: 15, minProt: 10, maxProt: 16 },
  TUG: { nombre: 'Tomacorrientes de uso general', maxBocas: 15, minProt: 16, maxProt: 20 },
  TUE: { nombre: 'Tomacorrientes de uso especial', maxBocas: 15, minProt: 16, maxProt: 32 },
  // AEA 90364-7-771: circuitos específicos de conexión fija. El calibre queda a cargo del proyectista (se admite hasta 63 A);
  // ACU alimenta una única carga sin derivaciones; OCE, cargas no comprendidas en los demás tipos, sin límite de bocas.
  ACU: { nombre: 'Alimentación de carga única', maxBocas: 1, minProt: 6, maxProt: 63, proyectista: true },
  OCE: { nombre: 'Otros circuitos específicos', maxBocas: Infinity, minProt: 6, maxProt: 63, proyectista: true },
};

// Calibres normalizados de termomagnéticas [aproximado: serie comercial común].
export const PROTECCIONES = [6, 10, 16, 20, 25, 32, 40, 50, 63];

// Sección mínima y corriente admisible Iz (cable unipolar en caño) [fuente 3]
export const SECCIONES = [
  { mm2: 1.5, iz: 15 },
  { mm2: 2.5, iz: 21 },
  { mm2: 4, iz: 28 },
  { mm2: 6, iz: 36 },
  { mm2: 10, iz: 50 },
];

// ---- Demanda de potencia (Tablas 770.8.I / 770.8.II) [fuente 1] -----------
export const VA_BOCA_ILUMINACION = 60; // VA por boca de IUG
export const FACTOR_IUG = 2 / 3;       // IUG sin tomas: 2/3 × (bocas × 60 VA)
export const VA_TUG = 2200;            // por circuito TUG
export const VA_TUE_MIN = 3300;        // por circuito TUE (mínimo; si la carga real es mayor se usa la real)

// Coeficiente de simultaneidad optativo según circuitos mínimos [fuente 1, aproximado]
export function simultaneidad(nCircuitos) {
  if (nCircuitos <= 2) return 1;
  if (nCircuitos <= 5) return 0.7;
  if (nCircuitos <= 9) return 0.6;
  return 0.5;
}

// Si la carga supera 7 kVA / 32 A monofásico se recomienda trifásico [fuente 1].
export const LIMITE_MONOFASICO_VA = 7000;

// Parámetros de cálculo editables por proyecto (p.config). Los de arriba son los valores por defecto.
export const PARAMETROS_DEFECTO = {
  sistema: 'auto',          // 'auto' (según demanda) | 'mono' | 'tri'
  tensionMono: TENSION,     // V fase-neutro
  tensionTri: 380,          // V entre fases
  vaBocaIUG: 60, factorIUG: 2 / 3, vaTUG: 2200, vaTUEMin: 3300,
  limiteMonoVA: 7000,       // por encima se recomienda trifásico
  simultaneidad: null,      // null = automática según cantidad de circuitos
  general: null, diferencial: null, // null = automático
};
export const parametros = (p) => ({ ...PARAMETROS_DEFECTO, ...((p && p.config) || {}) });

// Diferenciales de uso doméstico [aproximado]
export const DIFERENCIALES = [25, 40, 63];
export const DIFERENCIAL_SENSIBILIDAD_MA = 30; // 770.14.2.3 [fuente 2]

// ---- Puntos eléctricos ---------------------------------------------------
// tipo de circuito admitido, si cuenta como boca, módulos de toma (cocina).
export const TIPOS_PUNTO = {
  luz: { nombre: 'Boca de luz', corto: 'Luz', circuito: 'IUG', boca: true, modulos: 0, va: 60 },
  aplique: { nombre: 'Aplique de pared', corto: 'Aplique', circuito: 'IUG', boca: true, modulos: 0, va: 60 },
  interruptor: { nombre: 'Interruptor', corto: 'Int.', circuito: 'IUG', boca: false, modulos: 0, va: 0 },
  combinacion: { nombre: 'Llave de combinación', corto: 'Comb.', circuito: 'IUG', boca: false, modulos: 0, va: 0 },
  ventilador: { nombre: 'Ventilador de techo', corto: 'Vent.', circuito: 'IUG', boca: true, modulos: 0, va: 75 }, // [aproximado]
  ventiladorluz: { nombre: 'Ventilador de techo con luz', corto: 'Vent.+luz', circuito: 'IUG', boca: true, modulos: 0, va: 135 }, // 75 + 60 [aproximado]
  extractor: { nombre: 'Extractor de aire', corto: 'Extr.', circuito: 'IUG', boca: true, modulos: 0, va: 80 }, // [aproximado]
  cargaunica: { nombre: 'Carga única (ACU)', corto: 'ACU', circuito: 'ACU', boca: true, modulos: 0, va: 1500 }, // [aproximado]
  cargaespecifica: { nombre: 'Carga específica (OCE)', corto: 'OCE', circuito: 'OCE', boca: true, modulos: 0, va: 1000 }, // [aproximado]
  toma1: { nombre: 'Tomacorriente simple', corto: 'Toma', circuito: 'TUG', boca: true, modulos: 1, va: 0 },
  toma2: { nombre: 'Tomacorriente doble', corto: 'Toma x2', circuito: 'TUG', boca: true, modulos: 2, va: 0 },
  aire: { nombre: 'Aire acondicionado', corto: 'A/A', circuito: 'TUE', boca: true, modulos: 0, va: 2500 }, // [aproximado]
  cocina: { nombre: 'Cocina / horno', corto: 'Cocina', circuito: 'TUE', boca: true, modulos: 0, va: 3500 }, // [aproximado]
};

/** Luces (centros y apliques) y llaves que las comandan. */
export const ES_LUZ = new Set(['luz', 'aplique', 'ventilador', 'ventiladorluz', 'extractor']);
export const ES_LLAVE = new Set(['interruptor', 'combinacion']);

// ---- Tipos de ambiente ---------------------------------------------------
export const TIPOS_AMBIENTE = [
  { id: 'living', nombre: 'Living' },
  { id: 'comedor', nombre: 'Comedor' },
  { id: 'living-comedor', nombre: 'Living-comedor' },
  { id: 'dormitorio', nombre: 'Dormitorio' },
  { id: 'cocina', nombre: 'Cocina' },
  { id: 'bano', nombre: 'Baño' },
  { id: 'lavadero', nombre: 'Lavadero' },
  { id: 'pasillo', nombre: 'Pasillo' },
  { id: 'otro', nombre: 'Otro' },
];
export const nombreAmbiente = (id) => (TIPOS_AMBIENTE.find((t) => t.id === id) || {}).nombre || 'Sin clasificar';

/**
 * Puntos mínimos de utilización por ambiente (Tabla 770.7.III) [fuente 1].
 * @param tipo id de ambiente
 * @param m2 superficie del ambiente
 * @param gradoId grado efectivo
 * @param largoCm largo del pasillo en cm (aproximado: lado mayor del rectángulo envolvente)
 * @returns {{iug:number,tug:number,modulos:number,ref:string}}
 */
export function puntosMinimos(tipo, m2, gradoId, largoCm = 0) {
  const minimo = gradoId === 'minimo';
  const ref = 'Tabla 770.7.III';
  switch (tipo) {
    case 'living':
    case 'comedor':
    case 'living-comedor': // estar, comedor y similares
      return { iug: Math.max(1, Math.ceil(m2 / 18)), tug: Math.max(2, Math.ceil(m2 / 6)), modulos: 0, ref };
    case 'dormitorio':
      if (m2 < 10) return { iug: 1, tug: 2, modulos: 0, ref };
      if (m2 <= 36) return { iug: 1, tug: 3, modulos: 0, ref };
      return { iug: 2, tug: 3, modulos: 0, ref };
    case 'cocina': {
      const tug = gradoId === 'superior' ? 4 : 3;
      const modulos = minimo || gradoId === 'medio' ? 2 : 3;
      return { iug: minimo ? 1 : 2, tug, modulos, ref };
    }
    case 'bano':
      return { iug: 1, tug: 1, modulos: 0, ref };
    case 'lavadero':
      return { iug: 1, tug: minimo ? 1 : 2, modulos: 0, ref };
    case 'pasillo': { // [aproximado: largo estimado por rectángulo envolvente]
      const n = Math.max(1, Math.ceil(largoCm / 500));
      return { iug: n, tug: minimo || largoCm <= 200 ? 0 : n, modulos: 0, ref };
    }
    default: { // "otro": se trata como vestíbulo/hall/garaje [aproximado]
      if (minimo) return { iug: 1, tug: 1, modulos: 0, ref };
      const n = Math.max(1, Math.ceil(m2 / 12));
      return { iug: n, tug: n, modulos: 0, ref };
    }
  }
}

/**
 * Grado efectivo para los puntos mínimos: en viviendas de menos de 130 m²
 * con un dormitorio de más de 36 m², se toman los puntos del grado elevado
 * (770.7.5, nota 1) [fuente 1].
 */
export function gradoParaPuntos(gradoId, m2Total, dormitorioMaxM2) {
  if (m2Total < 130 && dormitorioMaxM2 > 36 && (gradoId === 'minimo' || gradoId === 'medio')) return 'elevado';
  return gradoId;
}

/**
 * Calibre de protección y sección para un circuito.
 * protManual / secManual (opcionales) reemplazan los valores automáticos.
 */
export function dimensionarCircuito(tipo, corriente, protManual, secManual) {
  const t = TIPOS_CIRCUITO[tipo];
  let prot = PROTECCIONES.find((p) => p >= corriente && p >= t.minProt);
  if (prot === undefined) prot = PROTECCIONES[PROTECCIONES.length - 1];
  const excede = corriente > t.maxProt || prot > t.maxProt;
  const protAuto = excede ? Math.min(prot, t.maxProt) : prot;
  const secPara = (pr) => SECCIONES.find((s) => s.iz >= pr && !(tipo === 'IUG' && pr > 10 && s.mm2 < 2.5)) || SECCIONES[SECCIONES.length - 1];
  const secAuto = secPara(protAuto).mm2;
  const manualProt = protManual > 0, manualSec = secManual > 0;
  const proteccion = manualProt ? protManual : protAuto;
  const seccion = manualSec ? secManual : secPara(proteccion).mm2;
  const iz = (SECCIONES.find((s) => s.mm2 === seccion) || { iz: Infinity }).iz;
  return {
    proteccion, seccion, excede, protAuto, secAuto, manualProt, manualSec,
    subdimensionada: manualProt && proteccion < corriente,   // la térmica no soporta la carga
    superaMax: manualProt && proteccion > t.maxProt,          // más que el máximo del tipo de circuito
    secInsuficiente: iz < proteccion,                         // el cable no soporta la térmica
  };
}

export const COLORES_CIRCUITO = ['#ffd400', '#4fc3f7', '#ff7043', '#81c784', '#ba68c8', '#f06292', '#4db6ac', '#ffb74d', '#a1887f', '#90a4ae'];

// ---- Cableado y canos por defecto (editables por circuito) -----------------
// [aproximado] Valores orientativos: seccion minima AEA 90364-7-771 (IUG 1,5 mm2; TUG/TUE 2,5 mm2) y canos corrugado/rigido usuales.
export const CABLEADO_DEFECTO = {
  IUG: { cables: '2 x 1,5 + PE', cano: 'RS16' },
  TUG: { cables: '2 x 2,5 + PE', cano: 'RS19' },
  TUE: { cables: '2 x 2,5 + PE', cano: 'RS19' },
  ACU: { cables: '2 x 2,5 + PE', cano: 'RS19' },
  OCE: { cables: '2 x 2,5 + PE', cano: 'RS19' },
};

/** Cargas típicas de los circuitos específicos (771): nombre sugerido y potencia aproximada en VA. */
export const CARGAS_ESPECIFICAS = [
  ['Bomba de agua', 750], ['Bomba de pileta', 1100], ['Ascensor', 5500], ['Portón automático', 500], ['Aire acondicionado', 2500],
  ['Termotanque eléctrico', 1500], ['Horno eléctrico', 3000], ['Lavarropas', 2000], ['Taller (máquina)', 2200], ['Cortina motorizada', 200],
];
export const TIPOS_CABLES = ['2 x 1,5 + PE', '2 x 2,5 + PE', '2 x 4 + PE', '2 x 6 + PE', '2 x 10 + PE'];
// Caños según la designación de uso en obra, en los diámetros exteriores normalizados
// (16, 19, 22, 25, 32, 38 y 51 mm = 5/8" a 2"):
//   metálico: RL (liviano) y RS (semipesado) · plástico rígido: RP y RSP · corrugado: CL (liviano) y CSP (semipesado)
// El campo sigue siendo de texto libre.
const DIAMETROS_CANO = [[16, '5/8"'], [19, '3/4"'], [22, '7/8"'], [25, '1"'], [32, '1 1/4"'], [38, '1 1/2"'], [51, '2"']];
export const CATALOGO_CANOS = [
  ['RL', 'Metálico liviano'], ['RS', 'Metálico semipesado'],
  ['RP', 'Plástico rígido'], ['RSP', 'Plástico rígido semipesado'],
  ['CL', 'Corrugado liviano'], ['CSP', 'Corrugado semipesado'],
].flatMap(([c, n]) => DIAMETROS_CANO.map(([d, p]) => ({ id: c + d, desc: `${n} ${p}` })));
export const TIPOS_CANO = CATALOGO_CANOS.map((c) => c.id);
