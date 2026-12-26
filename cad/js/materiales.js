// Lista de materiales aproximada a partir de las distancias del plano (lógica pura).
import { canos, canosConectores, cableadoCircuito, cableadoAlimentacion } from './plano.js';
import { ALTO_PUNTO, TECHO, ALTURA_MURO } from './modelo3d.js';
import { cuadroDeCargas, TIPOS_DIF } from './loads.js';
import { valoresEDT } from './edt.js';
import { TIPOS_PUNTO } from './rules.js';

export const PARAM_MAT_DEFECTO = { desperdicio: 10, bajada: 0, verticales: 1 };
const BARRA_M = 3;          // los caños rígidos se venden en barras de 3 m
const ROLLO_CORRUGADO_M = 25; // corrugado en rollos de 25 m
const ROLLO_CABLE_M = 100;  // cables en rollos de 100 m

export const esCorrugado = (tipo) => /^C(L|SP)\d/i.test(String(tipo));
const largo = (pts) => pts.reduce((s, q, i) => (i ? s + Math.hypot(q.x - pts[i - 1].x, q.y - pts[i - 1].y) : 0), 0);

/**
 * Subidas y bajadas (cm) de cada tramo de un grupo de cañería, con las mismas alturas del modelo 3D:
 * iluminación corre por el techo; tomas a 40 cm (cada circuito 5 cm más arriba); alimentación a 30 cm del techo.
 */
export function verticalesDeGrupo(p, grupo, conectado) {
  const n = grupo.tramos.length;
  const v = new Array(n).fill(0);
  if (!n) return v;
  const H = Number(p.config && p.config.altura3d) > 100 ? Number(p.config.altura3d) : ALTURA_MURO;
  const TABLERO_ARRIBA = 180, TABLERO_ABAJO = 130;
  const circuito = grupo.circuito ? p.circuitos.find((c) => c.id === grupo.circuito) : null;
  if (!circuito) {
    // del tablero principal (160) sube hasta la altura de la alimentación y baja al seccional
    v[0] = Math.abs(H - 30 - 160) + Math.abs(H - 30 - TABLERO_ARRIBA);
    return v;
  }
  const techo = circuito.tipo === 'IUG';
  const zRun = techo ? H - 2.25 : 40 + 5 * Math.max(0, p.circuitos.filter((c) => c.tipo !== 'IUG').indexOf(circuito));
  const punto = new Map(p.puntos.map((q) => [q.id, q]));
  conectado.tramos.forEach((tr, i) => {
    for (const w of tr.length > 1 ? [tr[0], tr[tr.length - 1]] : []) {
      const q = w.punto && punto.get(w.punto);
      if (q && !TECHO.has(q.tipo)) v[i] += Math.abs(zRun - (ALTO_PUNTO[q.tipo] || 110));
    }
  });
  // cada circuito sale una vez del tablero
  if (p.tablero || (p.seccionales || []).length) v[0] += Math.abs(zRun - (techo ? TABLERO_ARRIBA : TABLERO_ABAJO));
  return v;
}

/**
 * Tablero, puesta a tierra y accesorios. Las cantidades son estimaciones con reglas simples (se muestran),
 * y cada una se puede cambiar: lo cambiado queda en `p.config.materiales.accesorios`.
 */
function accesoriosDe(p, cu, canosFilas, tramosConCaja, cajas, luces, cambios = {}, octogonales = 0) {
  const hayTablero = !!(p.tablero || (p.seccionales || []).length || cu.filas.length);
  const circuitos = p.circuitos.filter((c) => p.puntos.some((q) => q.circuito === c.id));
  const tableros = hayTablero ? 1 + (p.seccionales || []).length : 0;
  const polos = cu.trifasico ? 4 : 2;
  // general + diferencial + protector de sobretensiones + una térmica bipolar por circuito
  const modulos = polos * 3 + 2 * circuitos.length;
  const medida = [8, 12, 24, 36].find((n) => n >= modulos) || 36;
  const lista = [];
  const sumar = (clave, item, sugerida, regla) => {
    const propia = cambios[clave];
    lista.push({ clave, item, sugerida, regla, cantidad: Number.isFinite(propia) ? propia : sugerida });
  };
  sumar(`tablero:${medida}`, `Tablero de ${medida} módulos`, tableros, `${modulos} módulos ocupados en el principal; uno por tablero`);
  sumar('dps', `Protector de sobretensiones (DPS) ${polos} polos`, tableros ? 1 : 0, 'uno en el tablero principal');
  sumar('bornera', 'Bornera de tierra (PE)', tableros, 'una por tablero');
  sumar('jabalina', 'Jabalina 1,5 m', tableros ? 1 : 0, 'una puesta a tierra');
  sumar('morceto', 'Tomacable (morceto) para jabalina', tableros ? 1 : 0, 'uno por jabalina');
  sumar('inspeccion', 'Caja de inspección para jabalina', tableros ? 1 : 0, 'una por jabalina');
  const punteras = new Map();
  for (const c of circuitos) {
    const s = (leerCables(cableadoCircuito(c).cables) || {}).seccion;
    if (!s) continue;
    punteras.set(s, (punteras.get(s) || 0) + 2); // fase y neutro
    punteras.set(seccionPE(s), (punteras.get(seccionPE(s)) || 0) + 1); // tierra
  }
  for (const [s, n] of [...punteras].sort((a, b) => parseFloat(a[0].replace(',', '.')) - parseFloat(b[0].replace(',', '.')))) {
    sumar(`puntera:${s}`, `Puntera ${s} mm²`, hayTablero ? n : 0, 'fase, neutro y tierra de cada circuito en el tablero');
  }
  sumar('wago:3', 'Conector tipo Wago 3 vías', 3 * (cajas - octogonales), 'fase, neutro y tierra en cada caja rectangular');
  sumar('wago:5', 'Conector tipo Wago 5 vías', 3 * octogonales, 'fase, neutro y tierra en cada caja octogonal');
  sumar('cinta', 'Cinta aisladora', cajas ? Math.ceil(cajas / 15) : 0, 'un rollo cada 15 cajas');
  if (canosFilas.some((f) => !esCorrugado(f.tipo))) sumar('conector', 'Conector para caño Ø20', 2 * tramosConCaja, 'dos por tramo de caño rígido');
  if (luces) sumar('portalampara', 'Portalámparas E27', luces, 'uno por boca de luz o aplique');
  sumar('pilar', 'Pilar premoldeado (acometida)', 0, 'poné 1 si va en la obra');
  sumar('medidor', 'Caja de medidor (acometida)', 0, 'poné 1 si va en la obra');
  return lista;
}

/** El conductor de tierra (PE) nunca es menor de 2,5 mm², aunque el circuito sea de 1,5. */
export const seccionPE = (seccion) => (parseFloat(String(seccion).replace(',', '.')) < 2.5 ? '2,5' : seccion);

/** "2 x 2,5 + PE" → { conductores: 3, seccion: '2,5' }  (fase + neutro + PE). */
export function leerCables(texto) {
  const m = /^\s*(\d+)\s*[x×]\s*([\d.,]+)\s*(\+\s*PE)?/i.exec(String(texto || ''));
  if (!m) return null;
  return { conductores: Number(m[1]) + (m[3] ? 1 : 0), seccion: m[2].replace('.', ',') };
}

export function calcularMateriales(p, derivados = [], opciones = {}) {
  const guardado = (p.config && p.config.materiales) || {};
  // Un proyecto viejo que ya sumaba las bajadas a mano conserva sus números: no se le agregan las automáticas salvo que se marquen.
  const par = { ...PARAM_MAT_DEFECTO, ...(guardado.bajada > 0 && guardado.verticales === undefined ? { verticales: 0 } : {}), ...guardado, ...opciones };
  const k = 1 + par.desperdicio / 100;
  const porCano = new Map(), porCable = new Map(), porCircuito = [];
  const porTierra = new Map();
  const sumar = (mapa, clave, valor) => mapa.set(clave, (mapa.get(clave) || 0) + valor);

  let verticalCm = 0, tramosRigidos = 0;
  const conectados = par.verticales ? canosConectores(p, derivados) : [];
  canos(p, derivados).forEach((grupo, gi) => {
    const vert = par.verticales ? verticalesDeGrupo(p, grupo, conectados[gi]) : [];
    const circuito = grupo.circuito ? p.circuitos.find((c) => c.id === grupo.circuito) : null;
    const base = circuito ? cableadoCircuito(circuito) : cableadoAlimentacion(p);
    let totalCm = 0;
    grupo.tramos.forEach((tr, i) => {
      const id = grupo.claves[i];
      const o = (p.cablesTramo || {})[id] || {};
      const cano = (o.cano || '').trim() || base.cano;
      const cables = (o.cables || '').trim() || base.cables;
      // la bajada (cm) se suma en cada tramo que termina en un punto; la alimentación no la lleva
      const cm = largo(tr) + (circuito ? par.bajada : 0) + (vert[i] || 0);
      verticalCm += vert[i] || 0;
      totalCm += cm;
      sumar(porCano, cano, cm / 100);
      if (!esCorrugado(cano)) tramosRigidos++;
      const c = leerCables(cables);
      if (c) {
        const tierra = /\+\s*PE/i.test(cables) ? 1 : 0;
        sumar(porCable, c.seccion, (cm / 100) * (c.conductores - tierra));
        if (tierra) {
          sumar(porCable, seccionPE(c.seccion), cm / 100);
          sumar(porTierra, seccionPE(c.seccion), cm / 100);
        }
      }
    });
    porCircuito.push({ nombre: circuito ? circuito.nombre : 'Alimentación (principal → seccional)', metros: totalCm / 100, verticales: vert.reduce((a, b) => a + b, 0) / 100, tramos: grupo.tramos.length });
  });

  const canosFilas = [...porCano].map(([tipo, m]) => {
    const conK = m * k, corr = esCorrugado(tipo);
    const unidad = corr ? ROLLO_CORRUGADO_M : BARRA_M;
    return { tipo, metros: m, metrosConDesperdicio: conK, unidades: Math.ceil(conK / unidad - 1e-9), unidad: corr ? `rollo(s) de ${ROLLO_CORRUGADO_M} m` : `barra(s) de ${BARRA_M} m` };
  }).sort((a, b) => a.tipo.localeCompare(b.tipo, 'es', { numeric: true }));
  const cablesFilas = [...porCable].map(([seccion, m]) => {
    const conK = m * k;
    return { seccion, metros: m, metrosTierra: porTierra.get(seccion) || 0, metrosConDesperdicio: conK, rollos: Math.ceil(conK / ROLLO_CABLE_M - 1e-9) };
  }).sort((a, b) => parseFloat(a.seccion.replace(',', '.')) - parseFloat(b.seccion.replace(',', '.')));

  // Piezas: bocas, cajas y tablero
  const piezas = [];
  const cuenta = new Map();
  for (const q of p.puntos) sumar(cuenta, q.tipo, 1);
  for (const [tipo, n] of cuenta) if (TIPOS_PUNTO[tipo]) piezas.push({ grupo: 'Puntos', item: TIPOS_PUNTO[tipo].nombre, cantidad: n });
  const luces = (cuenta.get('luz') || 0) + (cuenta.get('ventilador') || 0) + (cuenta.get('ventiladorluz') || 0);
  const otros = [...cuenta].filter(([t]) => t !== 'luz' && t !== 'ventilador' && t !== 'ventiladorluz' && TIPOS_PUNTO[t]).reduce((s, [, n]) => s + n, 0);
  if (luces) piezas.push({ grupo: 'Cajas', item: 'Caja octogonal (centros de luz y ventiladores)', cantidad: luces });
  if (otros) piezas.push({ grupo: 'Cajas', item: 'Caja rectangular 5×10 (llaves, tomas y apliques)', cantidad: otros });
  const cu = cuadroDeCargas(p), tri = cu.trifasico;
  const polos = tri ? '4P' : '2P';
  if ((p.seccionales || []).length || p.tablero || cu.filas.length) {
    piezas.push({ grupo: 'Tablero', item: `Interruptor general ${polos} ${cu.general} A`, cantidad: 1 });
    piezas.push({ grupo: 'Tablero', item: `Interruptor diferencial ${polos} ${cu.diferencial} A / ${valoresEDT(p).sensibilidadMA} mA`, cantidad: 1 });
    if (cu.difPrin) piezas.push({ grupo: 'Tablero', item: `Interruptor diferencial ${polos} ${cu.difPrin.a} A / ${cu.difPrin.mA} mA ${TIPOS_DIF[cu.difPrin.tipo]} (tablero principal)`, cantidad: 1 });
    const termicas = new Map();
    for (const f of cu.filas) if (f.bocas || f.interruptores) sumar(termicas, f.proteccion, 1);
    for (const [a, n] of [...termicas].sort((x, y) => x[0] - y[0])) piezas.push({ grupo: 'Tablero', item: `Termomagnética bipolar ${a} A`, cantidad: n });
  }
  const accesorios = accesoriosDe(p, cu, canosFilas, tramosRigidos, luces + otros, (cuenta.get('luz') || 0) + (cuenta.get('aplique') || 0), par.accesorios, luces);
  return {
    accesorios, parametros: par, verticales: verticalCm / 100, canos: canosFilas, cables: cablesFilas, piezas, porCircuito,
    totalCanosM: canosFilas.reduce((s, f) => s + f.metros, 0),
  };
}

const num = (n, d = 1) => n.toFixed(d).replace('.', ',');

export function aCSV(m) {
  const filas = [['Sección', 'Concepto', 'Detalle', 'Cantidad', 'Unidad']];
  for (const f of m.canos) filas.push(['Caños', f.tipo, `${num(f.metros)} m (${num(f.metrosConDesperdicio)} m con ${m.parametros.desperdicio} % de desperdicio)`, f.unidades, f.unidad]);
  for (const f of m.cables) filas.push(['Cables', `${f.seccion} mm²`, `${num(f.metros)} m de conductor (${num(f.metrosConDesperdicio)} m con desperdicio)`, f.rollos, `rollo(s) de ${ROLLO_CABLE_M} m`]);
  for (const f of m.piezas) filas.push([f.grupo, f.item, '', f.cantidad, 'u.']);
  for (const f of m.accesorios) if (f.cantidad > 0) filas.push(['Accesorios', f.item, f.regla, f.cantidad, 'u.']);
  return filas.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Tablas HTML de la lista de materiales (pantalla e impresión). */
export function htmlMateriales(m, editable = false) {
  const t = (cab, filas) => `<table class="cc"><thead><tr>${cab.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${filas.join('')}</tbody></table>`;
  const canosHtml = m.canos.length
    ? t(['Caño', 'Metros', `Con ${m.parametros.desperdicio} % de desperdicio`, 'A comprar'],
      m.canos.map((f) => `<tr><td>${esc(f.tipo)}</td><td>${num(f.metros)} m</td><td>${num(f.metrosConDesperdicio)} m</td><td>${f.unidades} ${f.unidad}</td></tr>`))
    : '<p class="ayuda">Todavía no hay caños en el plano.</p>';
  const cablesHtml = m.cables.length
    ? t(['Sección', 'Metros de conductor', 'Con desperdicio', 'A comprar'],
      m.cables.map((f) => `<tr><td>${esc(f.seccion)} mm²</td><td>${num(f.metros)} m</td><td>${num(f.metrosConDesperdicio)} m</td><td>${f.rollos} rollo(s) de ${ROLLO_CABLE_M} m</td></tr>`))
    : '';
  const piezasHtml = m.piezas.length ? t(['Grupo', 'Elemento', 'Cantidad'], m.piezas.map((f) => `<tr><td>${esc(f.grupo)}</td><td>${esc(f.item)}</td><td>${f.cantidad}</td></tr>`)) : '';
  const circ = m.porCircuito.length ? t(['Circuito', 'Caños (m)', 'De ellos, subidas y bajadas (m)'], m.porCircuito.map((f) => `<tr><td>${esc(f.nombre)}</td><td>${num(f.metros)}</td><td>${num(f.verticales)}</td></tr>`)) : '';
  const acc = m.accesorios.filter((f) => editable || f.cantidad > 0);
  const accHtml = acc.length ? t(['Elemento', 'Cantidad'], acc.map((f) => `<tr><td>${esc(f.item)}<br><small>${esc(f.regla)}</small></td><td>${editable
    ? `<input type="number" min="0" step="1" data-acc-mat="${esc(f.clave)}" value="${f.cantidad}" style="width:80px">` : f.cantidad}</td></tr>`)) : '';
  return `<h3>Caños</h3>${canosHtml}<h3>Cables (conductores, incluye PE)</h3>${cablesHtml}<h3>Piezas</h3>${piezasHtml}<h3>Tablero, puesta a tierra y accesorios (cantidades estimadas${editable ? ', podés cambiarlas' : ''})</h3>${accHtml}<h3>Metros de caño por circuito</h3>${circ}
    <p class="ayuda">Aproximado: los largos se miden en planta ${m.parametros.verticales ? `más las subidas y bajadas según las alturas del modelo 3D (${num(m.verticales)} m en total)` : 'sin subidas ni bajadas'}, más el «Extra por tramo» que cargues. Se redondea a barras de ${BARRA_M} m, rollos de corrugado de ${ROLLO_CORRUGADO_M} m y rollos de cable de ${ROLLO_CABLE_M} m. Verificá con el proyecto y el proveedor.</p>`;
}
