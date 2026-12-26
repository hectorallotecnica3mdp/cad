/**
 * Presupuesto de mano de obra a partir del plano.
 * Boca: cada centro de luz o aplique con su llave, o cada toma, es una boca completa (las llaves no suman aparte).
 * Precios iniciales: lista «Electroinstalador · País», septiembre-octubre 2026 (solo mano de obra). Todos se pueden cambiar.
 */
import { pesos } from './presupuesto.js';

export const FUENTE_MO = 'Electroinstalador · País, septiembre-octubre 2026';
const LLAVES = ['interruptor', 'combinacion'];
const rangos = (a, b, c) => (c ? [[50, a], [100, b], [Infinity, c]] : [[50, a], [Infinity, b]]);

/** Precio por boca según el total: [hasta, precio]. */
export const CANALIZACIONES = [
  ['pvcEmb', 'Canalización embutida de PVC', rangos(57800, 56300)],
  ['metEmb', 'Canalización embutida metálica', rangos(59000, 57800)],
  ['pvcVista', 'Canalización a la vista de PVC', rangos(55100, 53900)],
  ['metVista', 'Canalización a la vista metálica', rangos(56300, 55100)],
  ['pvcDurlock', 'Canalización PVC rígido en Durlock', rangos(44700, 41600)],
  ['metDurlock', 'Canalización metálica en Durlock', rangos(49100, 43900)],
  ['cablecanal', 'Canalización con cablecanal', rangos(52400, 51600, 50500)],
];
export const CABLEADOS = [
  ['nuevo', 'Cableado en cañería nueva', rangos(37900, 36600, 36400)],
  ['recableado', 'Recableado', rangos(46900, 44700, 39300)],
];
const FIJOS = {
  gabinete24: ['Empotrado de gabinete, 1 a 24 bocas', 220000],
  gabinete54: ['Empotrado de gabinete, 25 a 54 bocas', 250600],
  tmTri: ['Térmica y diferencial: circuito trifásico', 128100],
  tmMono: ['Térmica y diferencial: circuito monofásico', 97200],
  jabalina: ['Jabalina de 1,5 m con caja de inspección', 112300],
  acomMono: ['Acometida monofásica hasta 10 kW', 239400],
  acomTri: ['Acometida trifásica hasta 10 kW', 341600],
};

export const contarBocas = (p) => p.puntos.filter((q) => q.tipo && !LLAVES.includes(q.tipo)).length;

/**
 * `datos` (del proyecto): {canal, cableado, cant:{clave:n}, extras:[{nombre,cantidad,precio}]}.
 * `precios` (del equipo): {clave: precio} que reemplazan a los de la lista.
 */
export function manoDeObra(p, { trifasico = false, datos = {}, precios = {} } = {}) {
  const bocas = contarBocas(p);
  const canal = datos.canal ?? 'pvcEmb', cableado = datos.cableado ?? 'nuevo';
  const hayTablero = !!(p.tablero || (p.seccionales || []).length);
  const sec = (p.seccionales || []).length;
  const circuitos = p.circuitos.filter((c) => p.puntos.some((q) => q.circuito === c.id)).length;
  const filas = [];
  const sumar = (clave, concepto, sugerida, lista) => {
    const cantidad = Number.isFinite((datos.cant || {})[clave.split(':')[0]]) ? datos.cant[clave.split(':')[0]] : sugerida;
    const precio = Number.isFinite(precios[clave]) ? precios[clave] : lista;
    filas.push({ clave, concepto, sugerida, cantidad, precio, subtotal: cantidad * precio });
  };
  for (const [grupo, opciones, elegida] of [['canal', CANALIZACIONES, canal], ['cableado', CABLEADOS, cableado]]) {
    const op = opciones.find((o) => o[0] === elegida);
    if (!op) continue; // «no se cotiza»
    const n = Number.isFinite((datos.cant || {})[grupo]) ? datos.cant[grupo] : bocas;
    const tramo = op[2].findIndex(([hasta]) => n <= hasta);
    sumar(`${grupo}:${op[0]}:${tramo}`, `${op[1]} (por boca)`, bocas, op[2][tramo][1]);
  }
  const principal = hayTablero ? 1 : 0;
  const difPrin = principal && p.config && p.config.difPrin === true ? 1 : 0;
  const chico = bocas <= 24;
  const fijo = (clave, sugerida) => sumar(clave, FIJOS[clave][0], sugerida, FIJOS[clave][1]);
  if (chico) fijo('gabinete24', principal + sec);
  else { fijo('gabinete54', principal); fijo('gabinete24', sec); }
  if (trifasico) { fijo('tmTri', principal + difPrin); fijo('tmMono', circuitos); } else fijo('tmMono', principal + difPrin + circuitos);
  fijo('jabalina', principal);
  fijo(trifasico ? 'acomTri' : 'acomMono', 0);
  const extras = (datos.extras || []).map((x, indice) => ({ ...x, indice, subtotal: x.cantidad * x.precio }));
  const total = [...filas, ...extras].reduce((s, f) => s + f.subtotal, 0);
  return { bocas, canal, cableado, filas, extras, total };
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function htmlManoDeObra(mo, editable = false) {
  const sel = (nombre, rotulo, opciones, v) => `<label>${rotulo}<select data-mo-op="${nombre}">${[...opciones, ['no', 'No se cotiza']]
    .map((o) => `<option value="${o[0]}"${o[0] === v ? ' selected' : ''}>${o[1]}</option>`).join('')}</select></label>`;
  const num = (attr, v, ancho) => `<input type="number" min="0" step="1" ${attr} value="${v}" style="width:${ancho}px">`;
  const filas = mo.filas.filter((f) => editable || f.cantidad > 0).map((f) => `<tr><td>${esc(f.concepto)}</td><td>${editable ? num(`data-mo-cant="${f.clave.split(':')[0]}"`, f.cantidad, 70) : f.cantidad}</td><td>${editable ? num(`data-mo-precio="${f.clave}"`, f.precio, 110) : pesos(f.precio)}</td><td style="white-space:nowrap">${pesos(f.subtotal)}</td></tr>`);
  const extras = mo.extras.map((f) => `<tr><td>${esc(f.nombre)}${editable ? ` <button type="button" class="btn" data-mo-quitar="${f.indice}">✕</button>` : ''}</td><td>${f.cantidad}</td><td>${pesos(f.precio)}</td><td style="white-space:nowrap">${pesos(f.subtotal)}</td></tr>`);
  return `${editable ? `<div class="params"><div class="pg">${sel('canal', 'Canalización', CANALIZACIONES, mo.canal)}${sel('cableado', 'Cableado', CABLEADOS, mo.cableado)}</div></div>` : ''}
    <p class="ayuda">${mo.bocas} bocas en el plano (cada luz o aplique con su llave, o cada toma).</p>
    <div class="scrollx"><table class="cc"><thead><tr><th>Trabajo</th><th>Cant.</th><th>Precio ($)</th><th>Subtotal</th></tr></thead><tbody>${[...filas, ...extras].join('')}
    <tr><td colspan="3"><b>Total mano de obra</b></td><td style="white-space:nowrap"><b>${pesos(mo.total)}</b></td></tr></tbody></table></div>
    <p class="ayuda">Precios de referencia: ${FUENTE_MO}. No incluyen impuestos, viáticos, personal adicional ni cargas sociales, ni los materiales.</p>`;
}

export function csvManoDeObra(mo) {
  const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const filas = [['Trabajo', 'Cantidad', 'Precio', 'Subtotal'],
    ...mo.filas.filter((f) => f.cantidad > 0).map((f) => [f.concepto, f.cantidad, f.precio, f.subtotal]),
    ...mo.extras.map((f) => [f.nombre, f.cantidad, f.precio, f.subtotal]),
    ['Total mano de obra', '', '', mo.total]];
  return filas.map((f) => f.map(q).join(';')).join('\r\n');
}
