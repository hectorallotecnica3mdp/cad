/** Presupuesto para el cliente, listo para imprimir o guardar como PDF. */
import { pesos } from './presupuesto.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unidad = (u) => (/^(m|mts?|metros?)$/i.test(u) ? 'm' : /^(un\.?|unidad(es)?)$/i.test(u) || !u ? 'u.' : u);

export const CAMPOS_INSTALADOR = [['nombre', 'Nombre o empresa'], ['titulo', 'Título y matrícula'], ['telefono', 'Teléfono'], ['email', 'Correo'], ['domicilio', 'Domicilio'], ['cuit', 'CUIT']];
export const CAMPOS_CLIENTE = [['cliente', 'Cliente'], ['direccion', 'Dirección de la obra'], ['validez', 'Validez (días)'], ['notas', 'Condiciones o notas']];

const tabla = (titulo, filas, rotulo, total) => `<h2>${titulo}</h2><table><thead><tr><th>Detalle</th><th class="n">Cant.</th><th class="n">Precio unitario</th><th class="n">Subtotal</th></tr></thead>
  <tbody>${filas.join('')}<tr class="total"><td colspan="3">${rotulo}</td><td class="n">${pesos(total)}</td></tr></tbody></table>`;
const fila = (detalle, cant, precio, subtotal) => `<tr><td>${esc(detalle)}</td><td class="n">${esc(cant)}</td><td class="n">${precio}</td><td class="n">${subtotal}</td></tr>`;

/** `materiales`: resultado de armarPresupuesto (o null). `manoObra`: resultado de manoDeObra (o null). */
export function htmlDocumento({ instalador = {}, cliente = {}, proyecto = '', fecha = '', materiales = null, fechaPrecios = '', manoObra = null }) {
  const partes = [], totales = [];
  if (manoObra) {
    partes.push(tabla('Mano de obra', [...manoObra.filas.filter((f) => f.cantidad > 0).map((f) => fila(f.concepto, f.cantidad, pesos(f.precio), pesos(f.subtotal))),
      ...manoObra.extras.map((f) => fila(f.nombre, f.cantidad, pesos(f.precio), pesos(f.subtotal)))], 'Total mano de obra', manoObra.total));
    totales.push(['Mano de obra', manoObra.total]);
  }
  let faltan = 0;
  if (materiales) {
    // un mismo artículo pedido por varios renglones del plano sale una sola vez
    const juntos = new Map(), renglones = [];
    for (const f of [...materiales.filas, ...materiales.otros]) {
      if (f.excluido) continue;
      const k = f.item && `${f.item.nombre}|${f.item.precio}|${f.item.unidad}`, previo = k && juntos.get(k);
      if (previo) { previo.cantidadCompra += f.cantidadCompra; previo.subtotal += f.subtotal; continue; }
      const copia = { ...f };
      if (k) juntos.set(k, copia);
      renglones.push(copia);
    }
    const filas = renglones.map((f) => (f.item
      ? fila(f.item.nombre, `${f.cantidadCompra} ${unidad(f.item.unidad)}`, pesos(f.item.precio), pesos(f.subtotal))
      : fila(f.concepto, f.metros === undefined ? `${f.cantidad} u.` : `${Math.ceil(f.metros)} m`, '', 'a cotizar')));
    faltan = materiales.sinPrecio;
    partes.push(tabla('Materiales', filas, 'Total materiales', materiales.total));
    totales.push(['Materiales', materiales.total]);
  }
  const total = totales.reduce((s, [, n]) => s + n, 0);
  const dato = (v, rotulo = '') => (v ? `<div>${rotulo}${esc(v)}</div>` : '');
  const validez = Number(cliente.validez) > 0 ? `<div>Válido por ${Math.round(Number(cliente.validez))} días</div>` : '';
  return `<div class="doc">
    <header><div>${instalador.nombre ? `<div class="quien">${esc(instalador.nombre)}</div>` : ''}${dato(instalador.titulo)}${dato(instalador.cuit, 'CUIT ')}${dato(instalador.domicilio)}${dato(instalador.telefono, 'Tel. ')}${dato(instalador.email)}</div>
      <div class="der"><div class="titulo">PRESUPUESTO</div><div>${esc(fecha)}</div>${validez}</div></header>
    <div class="obra">${dato(cliente.cliente, 'Cliente: ')}${dato(cliente.direccion, 'Obra: ')}${dato(proyecto, 'Proyecto: ')}</div>
    ${partes.join('')}
    <table class="resumen"><tbody>${totales.length > 1 ? totales.map(([r, n]) => `<tr><td>${r}</td><td class="n">${pesos(n)}</td></tr>`).join('') : ''}
      <tr class="total"><td>TOTAL</td><td class="n">${pesos(total)}</td></tr></tbody></table>
    ${faltan ? `<p><b>El total no incluye los ${faltan} materiales marcados «a cotizar».</b></p>` : ''}
    ${materiales ? `<p class="chica">Precios de materiales al ${esc(fechaPrecios)}. Cantidades calculadas sobre el plano, sujetas a verificación en obra.</p>` : ''}
    ${cliente.notas ? `<p class="notas">${esc(cliente.notas)}</p>` : ''}
    <div class="firma">Firma y aclaración</div></div>`;
}
