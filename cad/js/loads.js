// Cuadro de cargas automático (lógica pura). Los parámetros salen de p.config (ver PARAMETROS_DEFECTO).
import {
  TIPOS_CIRCUITO, TIPOS_PUNTO, dimensionarCircuito, simultaneidad, DIFERENCIALES, PROTECCIONES,
  PARAMETROS_DEFECTO, parametros,
} from './rules.js';

/** Potencia (VA) de un circuito según las reglas de demanda. */
export function potenciaCircuito(circuito, puntos, cfg = PARAMETROS_DEFECTO) {
  const k = { ...PARAMETROS_DEFECTO, ...cfg };
  const bocas = puntos.filter((q) => TIPOS_PUNTO[q.tipo].boca);
  if (circuito.tipo === 'IUG') return k.factorIUG * bocas.length * k.vaBocaIUG;
  if (circuito.tipo === 'TUG') return bocas.length ? k.vaTUG : 0;
  // ACU / OCE: la potencia es la de las cargas declaradas; el calibre lo define el proyectista (sin mínimo de 3300 VA)
  if (circuito.tipo === 'ACU' || circuito.tipo === 'OCE') return puntos.reduce((s, q) => s + (q.va ?? TIPOS_PUNTO[q.tipo].va), 0);
  if (!bocas.length) return 0;
  const real = puntos.reduce((s, q) => s + (q.va ?? TIPOS_PUNTO[q.tipo].va), 0);
  return Math.max(k.vaTUEMin, real);
}

const FASES = ['R', 'S', 'T'];

export const TIPOS_DIF = { demorado: 'demorado', selectivo: 'selectivo (S)', instantaneo: 'instantáneo' };

export function cuadroDeCargas(p) {
  const cfg = parametros(p);
  const V = cfg.tensionMono;
  const filas = p.circuitos.map((c) => {
    const pts = p.puntos.filter((q) => q.circuito === c.id);
    const bocas = pts.filter((q) => TIPOS_PUNTO[q.tipo].boca).length;
    const interruptores = pts.filter((q) => q.tipo === 'interruptor' || q.tipo === 'combinacion').length;
    const va = potenciaCircuito(c, pts, cfg);
    const corriente = va / V;
    const dim = dimensionarCircuito(c.tipo, corriente, c.proteccion, c.seccion);
    return {
      id: c.id, nombre: c.nombre, tipo: c.tipo, color: c.color,
      bocas, interruptores, va, corriente,
      ...dim,
      maxBocas: TIPOS_CIRCUITO[c.tipo].maxBocas,
      uso: dim.proteccion ? (corriente / dim.proteccion) * 100 : 0,
    };
  });
  const activos = filas.filter((f) => f.bocas > 0);
  const totalVA = filas.reduce((s, f) => s + f.va, 0);
  const coefAuto = simultaneidad(activos.length);
  const coef = cfg.simultaneidad != null ? cfg.simultaneidad : coefAuto;
  const demandaVA = totalVA * coef;
  const sugiereTri = demandaVA > cfg.limiteMonoVA;
  const trifasico = cfg.sistema === 'tri' ? true : cfg.sistema === 'mono' ? false : sugiereTri;

  // Trifásico: cada circuito va a una fase (la elegida o, si no, la que quede más equilibrada).
  let fases = null, desequilibrio = 0;
  if (trifasico) {
    const carga = { R: 0, S: 0, T: 0 };
    const manual = (c) => FASES.includes(p.circuitos.find((x) => x.id === c.id)?.fase);
    filas.filter(manual).forEach((f) => { f.fase = p.circuitos.find((x) => x.id === f.id).fase; f.faseManual = true; carga[f.fase] += f.va; });
    filas.filter((f) => !f.faseManual).sort((a, b) => b.va - a.va).forEach((f) => {
      f.fase = FASES.reduce((m, x) => (carga[x] < carga[m] ? x : m), 'R'); carga[f.fase] += f.va;
    });
    fases = FASES.map((id) => ({ id, va: carga[id] * coef, corriente: (carga[id] * coef) / V }));
    const prom = fases.reduce((s, f) => s + f.va, 0) / 3;
    desequilibrio = prom > 0 ? ((Math.max(...fases.map((f) => f.va)) - prom) / prom) * 100 : 0;
  }
  // Monofásico: toda la demanda por una fase. Trifásico: el general se dimensiona con la fase más cargada.
  const corrienteTotal = trifasico ? Math.max(...fases.map((f) => f.corriente)) : demandaVA / V;
  const corrienteEquilibrada = demandaVA / (Math.sqrt(3) * cfg.tensionTri);
  const generalAuto = PROTECCIONES.find((x) => x >= corrienteTotal && x >= 10) || PROTECCIONES[PROTECCIONES.length - 1];
  const general = cfg.general > 0 ? cfg.general : generalAuto;
  // El diferencial debe soportar al menos la corriente nominal del interruptor general.
  const diferencialAuto = DIFERENCIALES.find((d) => d >= general) || DIFERENCIALES[DIFERENCIALES.length - 1];
  const diferencial = cfg.diferencial > 0 ? cfg.diferencial : diferencialAuto;
  // Diferencial opcional en el tablero principal: lo decide el instalador. De entrada, 30 mA demorado.
  const difPrin = cfg.difPrin === true ? {
    a: cfg.difPrinA > 0 ? cfg.difPrinA : diferencialAuto,
    mA: cfg.difPrinMA > 0 ? cfg.difPrinMA : 30,
    tipo: TIPOS_DIF[cfg.difPrinTipo] ? cfg.difPrinTipo : 'demorado',
  } : null;
  return {
    difPrin,
    filas, config: cfg, sistema: trifasico ? 'tri' : 'mono',
    totalBocas: filas.reduce((s, f) => s + f.bocas, 0),
    totalVA, coef, coefAuto, demandaVA, corrienteTotal, corrienteEquilibrada,
    general, generalAuto, generalManual: cfg.general > 0, generalSubdim: general < corrienteTotal,
    diferencial, diferencialAuto, diferencialManual: cfg.diferencial > 0, diferencialSubdim: diferencial < general,
    trifasico, sugiereTri, fases, desequilibrio,
  };
}
