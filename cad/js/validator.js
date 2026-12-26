// Validador "El maestro revisó tu proyecto" (lógica pura).
import { pointInPolygon, bbox } from './geometry.js';
import {
  gradoPorSuperficie, CIRCUITOS_MIN, puntosMinimos, gradoParaPuntos, nombreAmbiente,
  TIPOS_PUNTO, TIPOS_CIRCUITO, DIFERENCIAL_SENSIBILIDAD_MA,
} from './rules.js';
import { cuadroDeCargas } from './loads.js';
import { verificarCanos, ambienteDe, analizarIluminacion } from './plano.js';

const fmt = (n) => (Math.round(n * 10) / 10).toString().replace('.', ',');

export function contarPuntosEnAmbiente(p, amb) {
  const dentro = p.puntos.filter((q) => pointInPolygon(q, amb.poly));
  let iug = 0, tug = 0, modulos = 0, tue = 0, luces = 0, interruptores = 0;
  for (const q of dentro) {
    const t = TIPOS_PUNTO[q.tipo];
    if (!t) continue;
    if (q.tipo === 'luz' || q.tipo === 'aplique') { iug++; luces++; }
    if (q.tipo === 'ventilador') iug++;
    if (q.tipo === 'extractor') iug++;
    if (q.tipo === 'ventiladorluz') { iug++; luces++; } // boca de techo del circuito de iluminación
    if (q.tipo === 'interruptor' || q.tipo === 'combinacion') interruptores++;
    if (t.circuito === 'TUG') { tug++; modulos += t.modulos; }
    if (t.circuito === 'TUE') tue++;
  }
  return { iug, tug, modulos, tue, luces, interruptores };
}

export function revisarProyecto(p, derivados) {
  const issues = [];
  const falta = (texto, ref, enfocar) => issues.push({ severidad: 'falta', texto, ref, enfocar });
  // clave: aviso que se verifica a mano; si el usuario lo marcó «ya revisado» (p.revisados) llega con revisado = true.
  const aviso = (texto, ref, enfocar, clave) => issues.push({ severidad: 'aviso', texto, ref, enfocar, ...(clave ? { clave, revisado: Boolean((p.revisados || {})[clave]) } : {}) });

  if (!derivados.length) {
    falta('Todavía no hay ambientes cerrados. Dibujá muros hasta cerrar al menos una pieza.', 'Plano', { tipo: 'general', herramienta: 'muro' });
    return { issues, conforme: false, grado: null, m2Total: 0 };
  }

  const m2Total = derivados.reduce((s, a) => s + a.m2, 0);
  const grado = gradoPorSuperficie(m2Total);
  const dormMax = Math.max(0, ...derivados.filter((a) => a.tipo === 'dormitorio').map((a) => a.m2));
  const gradoPuntos = gradoParaPuntos(grado.id, m2Total, dormMax);

  // --- Ambientes: puntos mínimos (Tabla 770.7.III) ---
  for (const a of derivados) {
    const nombre = a.nombre || nombreAmbiente(a.tipo);
    if (!a.tipo) {
      falta(`"${nombre}" (${fmt(a.m2)} m²) no está clasificado: indicá qué pieza es.`, 'Ambientes', { tipo: 'ambiente', id: a.id, abrirDialogo: true });
      continue;
    }
    const bb = bbox(a.poly);
    const min = puntosMinimos(a.tipo, a.m2, gradoPuntos, Math.max(bb.w, bb.h));
    const have = contarPuntosEnAmbiente(p, a);
    if (have.iug < min.iug) {
      falta(`${nombre}: faltan ${min.iug - have.iug} boca(s) de luz (mínimo ${min.iug}, hay ${have.iug}).`, min.ref, { tipo: 'ambiente', id: a.id, herramienta: 'luz' });
    }
    if (have.tug < min.tug) {
      falta(`${nombre}: faltan ${min.tug - have.tug} tomacorriente(s) (mínimo ${min.tug}, hay ${have.tug}).`, min.ref, { tipo: 'ambiente', id: a.id, herramienta: 'toma1' });
    }
    if (min.modulos && have.modulos < min.modulos) {
      falta(`${nombre}: faltan módulos de toma para electrodomésticos (mínimo ${min.modulos}, hay ${have.modulos}). Una toma doble cuenta 2 módulos.`, min.ref, { tipo: 'ambiente', id: a.id, herramienta: 'toma2' });
    }
    if (have.luces > 0 && have.interruptores === 0) {
      aviso(`${nombre}: hay luz pero ningún interruptor para comandarla.`, 'Buena práctica', { tipo: 'ambiente', id: a.id, herramienta: 'interruptor' });
    }
    if (a.tipo === 'cocina' && have.tue === 0) {
      aviso(`${nombre}: si usás cocina o horno eléctrico, necesitan su circuito de uso especial (TUE).`, 'Aproximado', { tipo: 'ambiente', id: a.id, herramienta: 'cocina' });
    }
    if (a.tipo === 'bano') {
      // La clave incluye las tomas del baño y su posición: si se agrega, quita o mueve una toma, hay que volver a revisar.
      const tomas = p.puntos.filter((q) => (q.tipo === 'toma1' || q.tipo === 'toma2') && pointInPolygon(q, a.poly))
        .map((q) => `${q.id}@${Math.round(q.x / 5) * 5},${Math.round(q.y / 5) * 5}`).sort().join(';');
      aviso(`${nombre}: verificá que las tomas queden fuera de los volúmenes de ducha/bañera y con diferencial de 30 mA (el simulador no modela volúmenes).`, 'Aproximado (771 / baños)', { tipo: 'ambiente', id: a.id }, `bano:${a.id}:${tomas}`);
    }
  }

  // --- Circuitos mínimos (Tabla 770.7.II) ---
  // Cada llave comanda el centro de luz de su habitación.
  const ilum = analizarIluminacion(p, derivados);
  for (const l of p.puntos) {
    if ((l.tipo !== 'interruptor' && l.tipo !== 'combinacion') || !l.circuito) continue;
    const info = ilum.llaves.get(l.id);
    if (info && info.luces.length) continue;
    const sala = ambienteDe(l, derivados);
    const donde = sala ? `en ${sala.nombre || nombreAmbiente(sala.tipo)} ` : '';
    aviso(`La llave ${info ? `n.º ${info.num} ` : ''}${donde}no comanda ninguna luz: no hay un centro o aplique de su circuito en esa habitación (o con su mismo número).`, 'Buena práctica', { tipo: 'punto', id: l.id });
  }
  const cuadro = cuadroDeCargas(p);
  const activos = cuadro.filas.filter((f) => f.bocas > 0);
  const nIUG = activos.filter((f) => f.tipo === 'IUG').length;
  const nTUG = activos.filter((f) => f.tipo === 'TUG').length;
  const req = CIRCUITOS_MIN[grado.id];
  const ok = nIUG + nTUG >= req.total && req.variantes.some(([i, t]) => nIUG >= i && nTUG >= t);
  if (!ok) {
    const vars = req.variantes.map(([i, t]) => `${i} IUG + ${t} TUG`).join(' o ');
    falta(`Grado de electrificación ${grado.nombre} (${fmt(m2Total)} m²): se requieren como mínimo ${req.total} circuitos (${vars}). Tenés ${nIUG} IUG y ${nTUG} TUG con bocas asignadas.`, 'Tabla 770.7.II', { tipo: 'circuitos' });
  }

  // --- Circuitos: límites ---
  for (const f of cuadro.filas) {
    if (f.bocas > f.maxBocas) {
      falta(f.tipo === 'ACU'
        ? `Circuito ${f.nombre} (ACU): alimenta una única carga sin derivaciones y tiene ${f.bocas}. Pasá las demás a otro circuito ACU o a un OCE.`
        : `Circuito ${f.nombre}: ${f.bocas} bocas, el máximo es ${f.maxBocas}. Dividilo en dos circuitos.`, f.tipo === 'ACU' ? 'AEA 90364-7-771 (ACU: carga única)' : 'AEA 90364-7-770 (máx. 15 bocas por circuito)', { tipo: 'circuito', id: f.id });
    }
    if ((f.tipo === 'ACU' || f.tipo === 'OCE') && f.bocas > 0) {
      aviso(`Circuito ${f.nombre} (${f.tipo}): el calibre y la sección quedan a cargo del proyectista. Verificá ${f.proteccion} A con cable de ${f.seccion} mm² para ${fmt(f.va)} VA.`, 'AEA 90364-7-771', { tipo: 'circuito', id: f.id }, `proy-${f.id}`);
    }
    if (f.excede) {
      falta(`Circuito ${f.nombre}: la corriente (${fmt(f.corriente)} A) supera la protección máxima de un circuito ${f.tipo}. Dividí la carga.`, `Máx. ${TIPOS_CIRCUITO[f.tipo].maxProt} A`, { tipo: 'circuito', id: f.id });
    }
    if (f.subdimensionada) {
      falta(`Circuito ${f.nombre}: la térmica elegida (${f.proteccion} A) es menor que la corriente de la carga (${fmt(f.corriente)} A).`, 'Protecciones', { tipo: 'circuito', id: f.id });
    }
    if (f.superaMax) {
      falta(`Circuito ${f.nombre}: la térmica elegida (${f.proteccion} A) supera el máximo de un circuito ${f.tipo} (${TIPOS_CIRCUITO[f.tipo].maxProt} A).`, `Máx. ${TIPOS_CIRCUITO[f.tipo].maxProt} A`, { tipo: 'circuito', id: f.id });
    }
    if (f.secInsuficiente) {
      falta(`Circuito ${f.nombre}: el cable de ${f.seccion} mm² no soporta la térmica de ${f.proteccion} A. Subí la sección.`, 'Protecciones', { tipo: 'circuito', id: f.id });
    }
    if (f.bocas === 0 && f.interruptores === 0) {
      aviso(`Circuito ${f.nombre} no tiene puntos asignados.`, 'Buena práctica', { tipo: 'circuito', id: f.id });
    }
  }
  const huerfanos = p.puntos.filter((q) => !p.circuitos.some((c) => c.id === q.circuito));
  if (huerfanos.length) {
    falta(`${huerfanos.length} punto(s) eléctrico(s) sin circuito asignado.`, 'Circuitos', { tipo: 'punto', id: huerfanos[0].id });
  }

  // --- Tableros y canos ---
  if (p.puntos.some((q) => q.circuito)) {
    const vc = verificarCanos(p, derivados);
    if (vc.sinTablero) {
      falta('Falta ubicar el tablero principal (generalmente afuera de la casa, junto al medidor).', 'AEA 90364 (acometida)', { tipo: 'general', herramienta: 'tablero' });
    }
    if (vc.sinSeccional) {
      falta('Falta el tablero seccional (dentro de la casa): de ahí salen los caños de los circuitos.', 'AEA 90364 (tableros)', { tipo: 'general', herramienta: 'seccional' });
    }
    for (const s of vc.sueltos) {
      const c = p.circuitos.find((x) => x.id === s.circuito);
      const t = TIPOS_PUNTO[s.tipo];
      falta(`${t ? t.nombre : 'Punto'} del circuito ${c ? c.nombre : ''} sin caño conectado al tablero seccional. Agregá un caño.`, 'Cañerías', { tipo: 'punto', id: s.id, herramienta: 'cano' });
    }
  }

  // --- Protecciones generales ---
  if (!p.ajustes.diferencial) {
    falta(`Falta protección diferencial de ${DIFERENCIAL_SENSIBILIDAD_MA} mA (en todos los circuitos terminales).`, '770.14.2.3', { tipo: 'ajustes' });
  }
  if (!p.ajustes.pat) {
    falta('Falta la puesta a tierra (jabalina y conductor de protección PE en todos los circuitos).', 'AEA 90364 (puesta a tierra)', { tipo: 'ajustes' });
  }

  if (cuadro.sugiereTri && cuadro.sistema === 'mono') {
    aviso(`La demanda (${fmt(cuadro.demandaVA / 1000)} kVA) supera ${fmt(cuadro.config.limiteMonoVA / 1000)} kVA y elegiste instalación monofásica: se recomienda suministro trifásico.`, 'Aproximado', { tipo: 'circuitos' });
  } else if (cuadro.sugiereTri && cuadro.config.sistema === 'auto') {
    aviso(`La demanda (${fmt(cuadro.demandaVA / 1000)} kVA) supera ${fmt(cuadro.config.limiteMonoVA / 1000)} kVA: se recomienda suministro trifásico.`, 'Aproximado', { tipo: 'circuitos' });
  }
  if (cuadro.trifasico && cuadro.desequilibrio > 20) {
    aviso(`Las fases están desequilibradas (${fmt(cuadro.desequilibrio)} %): repartí mejor los circuitos entre R, S y T.`, 'Aproximado', { tipo: 'circuitos' });
  }
  if (cuadro.generalSubdim) {
    falta(`El interruptor general (${cuadro.general} A) es menor que la corriente de demanda (${fmt(cuadro.corrienteTotal)} A).`, 'Protecciones', { tipo: 'circuitos' });
  }
  if (cuadro.diferencialSubdim) {
    falta(`El diferencial (${cuadro.diferencial} A) debe ser de al menos ${cuadro.general} A, igual que el interruptor general.`, 'Protecciones', { tipo: 'circuitos' });
  }
  if (cuadro.difPrin && cuadro.difPrin.a < cuadro.general) {
    falta(`El diferencial del tablero principal (${cuadro.difPrin.a} A) debe ser de al menos ${cuadro.general} A, igual que el interruptor general.`, 'Protecciones', { tipo: 'circuitos' });
  }
  if (!p.aberturas.some((o) => o.tipo === 'puerta')) {
    aviso('El plano no tiene puertas.', 'Plano', { tipo: 'general', herramienta: 'puerta' });
  }

  return { issues, conforme: !issues.some((i) => i.severidad === 'falta'), grado, m2Total };
}
