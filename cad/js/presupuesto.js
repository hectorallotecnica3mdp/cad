// Presupuesto de materiales: cruza el cómputo del plano con una lista de precios en CSV (lógica pura).

const sinAcentos = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const pesos = (n) => '$ ' + n.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export function leerPrecio(v) {
  const t = String(v ?? '').replace(/[^\d,.-]/g, '');
  if (!t) return NaN;
  // "1.850,50" o "1.850" (punto de miles) o "1850.50"
  if (t.includes(',')) return Number(t.replace(/\./g, '').replace(',', '.'));
  return Number(/^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t);
}

function filasCSV(texto) {
  const s = String(texto).replace(/^\ufeff/, '');
  const primera = s.split(/\r?\n/)[0];
  const sep = primera.split(';').length > primera.split(',').length ? ';' : ',';
  const filas = [];
  let fila = [], campo = '', comillas = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (comillas) {
      if (c !== '"') campo += c;
      else if (s[i + 1] === '"') { campo += '"'; i++; }
      else comillas = false;
    } else if (c === '"' && campo === '') comillas = true;
    else if (c === sep) { fila.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      fila.push(campo); filas.push(fila); fila = []; campo = '';
    } else campo += c;
  }
  if (campo || fila.length) { fila.push(campo); filas.push(fila); }
  return filas.filter((f) => f.some((x) => x.trim()));
}

/** CSV "codigo,nombre,marca,categoria,unidad,precio" (el que descarga VoltPresupuesto) → [{id,codigo,nombre,marca,unidad,precio}]. */
export function leerListaPrecios(texto) {
  const [cab, ...filas] = filasCSV(texto);
  const col = (...nombres) => (cab || []).findIndex((c) => nombres.includes(sinAcentos(c)));
  const c = { codigo: col('codigo', 'code'), nombre: col('nombre', 'material', 'descripcion', 'name'), marca: col('marca', 'brand'), unidad: col('unidad', 'unit'), categoria: col('categoria', 'category'), precio: col('precio', 'price') };
  if (c.nombre < 0 || c.precio < 0) throw new Error('El archivo tiene que tener las columnas «nombre» y «precio».');
  const vistos = new Set(), items = [];
  for (const f of filas) {
    const v = (i) => (i < 0 ? '' : String(f[i] ?? '').trim());
    const nombre = v(c.nombre), precio = leerPrecio(v(c.precio)), codigo = v(c.codigo);
    if (!nombre || !(precio >= 0)) continue;
    let id = codigo || nombre;
    while (vistos.has(id)) id += ' *';
    vistos.add(id);
    items.push({ id, codigo, nombre, marca: v(c.marca), categoria: v(c.categoria), unidad: v(c.unidad) || 'unidad', precio });
  }
  if (!items.length) throw new Error('No encontré materiales con precio en el archivo.');
  return items;
}

const claveNombre = (s) => sinAcentos(s).replace(/[^a-z0-9]+/g, ' ').trim();
const idLibre = (items, base) => {
  let id = base;
  while (items.some((i) => i.id === id)) id += ' *';
  return id;
};

/** Actualiza precios y suma artículos nuevos (por código o por nombre). Lo cargado en el CAD que no venga en el archivo se conserva. */
export function combinarListas(actuales, nuevos) {
  const items = actuales.map((i) => ({ ...i }));
  let actualizados = 0, agregados = 0;
  for (const n of nuevos) {
    const i = items.find((x) => n.codigo && x.codigo && x.codigo.toUpperCase() === n.codigo.toUpperCase())
      || items.find((x) => claveNombre(x.nombre) === claveNombre(n.nombre));
    if (!i) { items.push({ ...n, id: idLibre(items, n.id) }); agregados++; continue; }
    if (i.precio !== n.precio) actualizados++;
    Object.assign(i, { precio: n.precio, unidad: n.unidad, marca: n.marca || i.marca, codigo: i.codigo || n.codigo });
  }
  return { items, actualizados, agregados };
}

/** Artículo cargado a mano; `para` es la clave del renglón del plano que venía sin precio. */
export function nuevoArticulo(items, { nombre, codigo = '', unidad = 'unidad', precio, para }) {
  const n = String(nombre || '').trim(), p = leerPrecio(precio), c = String(codigo).trim();
  if (!n || !(p > 0)) throw new Error('Poné el nombre y un precio mayor que cero.');
  if (c && items.some((i) => i.codigo.toUpperCase() === c.toUpperCase())) throw new Error(`Ya hay un artículo con el código ${c}.`);
  return { id: idLibre(items, c || n), codigo: c, nombre: n, marca: '', categoria: 'Otros', unidad, precio: p, propio: true, ...(para ? { para } : {}) };
}

/** Lista completa, con el mismo formato que descarga VoltPresupuesto. */
export function csvLista(items) {
  const filas = items.map((i) => [i.codigo, i.nombre, i.marca, i.categoria, i.unidad, i.precio].map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(','));
  return ['codigo,nombre,marca,categoria,unidad,precio', ...filas].join('\n');
}

const CABLE = { '1,5': '15', '2,5': '25', '4': '40', '6': '60' };
const PUNTO = {
  interruptor: ['Módulo interruptor simple', 'IN-1'],
  combinacion: ['Módulo de combinación', 'IN-2'],
  toma1: ['Módulo tomacorriente 10 A', 'TC-10'],
  toma2: ['Módulo tomacorriente doble 10 A', 'TC-102'],
  aire: ['Módulo tomacorriente 20 A (aire)', 'TC-20'],
  cocina: ['Módulo tomacorriente 20 A (cocina)', 'TC-20'],
};

/** Renglones a presupuestar. `codigo` es la sugerencia; `revisar` marca las equivalencias que conviene mirar. */
export function renglonesDelComputo(m, p) {
  const r = [];
  for (const f of m.canos) {
    const corr = /^C(L|SP)(\d+)/i.exec(f.tipo), rs = /^R[SL](\d+)/i.exec(f.tipo);
    const codigo = corr ? `CH-${corr[2]}` : rs && Number(rs[1]) <= 20 ? 'CPVC-20' : '';
    r.push({ clave: `cano:${f.tipo}`, concepto: `Caño ${f.tipo}`, metros: f.metrosConDesperdicio, codigo, revisar: !!rs && !!codigo });
  }
  const k = 1 + m.parametros.desperdicio / 100;
  for (const f of m.cables) {
    const tierra = (f.metrosTierra || 0) * k, vivos = f.metrosConDesperdicio - tierra;
    const n = CABLE[f.seccion];
    if (vivos > 0.001) r.push({ clave: `cable:${f.seccion}`, concepto: `Cable ${f.seccion} mm² (fase y neutro)`, metros: vivos, codigo: n ? `CB-${n}` : '' });
    if (tierra > 0.001) r.push({ clave: `tierra:${f.seccion}`, concepto: `Cable de tierra ${f.seccion} mm²`, metros: tierra, codigo: n ? `PT-${n === '15' ? '25' : n}` : '', revisar: n === '15' });
  }
  const cuenta = new Map();
  for (const q of p.puntos) cuenta.set(q.tipo, (cuenta.get(q.tipo) || 0) + 1);
  for (const f of m.piezas) {
    if (f.grupo === 'Cajas') r.push({ clave: `caja:${/octogonal/i.test(f.item) ? 'oct' : 'rect'}`, concepto: f.item, cantidad: f.cantidad, codigo: /octogonal/i.test(f.item) ? 'CJ-OCT' : 'CJ-R5' });
  }
  for (const [tipo, [concepto, codigo]] of Object.entries(PUNTO)) {
    if (cuenta.get(tipo)) r.push({ clave: `punto:${tipo}`, concepto, cantidad: cuenta.get(tipo), codigo });
  }
  const marcos1 = ['interruptor', 'combinacion', 'toma1', 'aire', 'cocina'].reduce((s, t) => s + (cuenta.get(t) || 0), 0);
  if (marcos1) r.push({ clave: 'marco:1', concepto: 'Marco de 1 módulo', cantidad: marcos1, codigo: 'MR-1' });
  if (cuenta.get('toma2')) r.push({ clave: 'marco:2', concepto: 'Marco de 2 módulos', cantidad: cuenta.get('toma2'), codigo: 'MR-2' });
  for (const f of m.piezas) {
    if (f.grupo !== 'Tablero') continue;
    const a = Number((/(\d+) A/.exec(f.item) || [])[1]), cuatro = / 4P /.test(f.item);
    let codigo = cuatro ? '' : `TM2-${a}`;
    if (/diferencial/i.test(f.item)) codigo = a === 25 && !cuatro ? 'DD-225' : a === 40 ? (cuatro ? 'DD-440' : 'DD-240') : '';
    r.push({ clave: `tablero:${f.item}`, concepto: f.item, cantidad: f.cantidad, codigo });
  }
  return r;
}

/** Cuánto hay que comprar de un artículo para cubrir un renglón; null si las unidades no son compatibles. */
export function cantidadPara(renglon, item) {
  if (renglon.metros === undefined) return renglon.cantidad;
  const tramo = /x\s*(\d+(?:[.,]\d+)?)\s*m\b/i.exec(item.nombre);
  if (tramo) return Math.ceil(renglon.metros / Number(tramo[1].replace(',', '.')) - 1e-9);
  return /^(m|mts?|metros?)\.?$/i.test(item.unidad) ? Math.ceil(renglon.metros - 1e-9) : null;
}

/** `elegidos`: {clave: id del artículo, o '' para no incluirlo}; `extras`: [{id, cantidad}]. */
export function armarPresupuesto(renglones, items, elegidos = {}, extras = []) {
  const porId = new Map(items.map((i) => [i.id, i]));
  const porCodigo = new Map(items.filter((i) => i.codigo).map((i) => [i.codigo.toUpperCase(), i]));
  const filas = renglones.map((r) => {
    const manual = Object.prototype.hasOwnProperty.call(elegidos, r.clave);
    const item = manual ? porId.get(elegidos[r.clave]) : porCodigo.get(r.codigo) || items.find((i) => i.para === r.clave);
    const cantidad = item ? cantidadPara(r, item) : null;
    const ok = cantidad !== null;
    return { ...r, item: ok ? item : null, revisar: !!r.revisar && ok && !manual && item.codigo === r.codigo, cantidadCompra: cantidad, subtotal: ok ? cantidad * item.precio : 0, excluido: manual && elegidos[r.clave] === '' };
  });
  const otros = extras.map((x, indice) => {
    const item = porId.get(x.id);
    return item ? { indice, item, cantidadCompra: x.cantidad, subtotal: x.cantidad * item.precio } : null;
  }).filter(Boolean);
  const total = [...filas, ...otros].reduce((s, f) => s + f.subtotal, 0);
  return { filas, otros, total, sinPrecio: filas.filter((f) => !f.item && !f.excluido).length };
}

const necesario = (r) => (r.metros === undefined ? `${r.cantidad} u.` : `${r.metros.toFixed(1).replace('.', ',')} m`);
const comprar = (f) => `${f.cantidadCompra} ${/^(m|mts?|metros?)$/i.test(f.item.unidad) ? 'm' : /^unidad(es)?$/i.test(f.item.unidad) ? 'u.' : f.item.unidad}`;

export function htmlPresupuesto(b, items, editable = true) {
  const opciones = (sel) => items.map((i) => `<option value="${esc(i.id)}"${sel === i.id ? ' selected' : ''}>${esc(i.nombre)}</option>`).join('');
  const celda = (f) => (editable
    ? `<select data-pres="${esc(f.clave)}" style="width:100%;max-width:300px"><option value="">— sin artículo —</option>${opciones(f.item && f.item.id)}</select>`
    : f.item ? esc(f.item.nombre) : '—') + (f.revisar ? '<br><small>⚠ equivalente, revisar</small>' : '');
  const compra = (f) => (f.item ? `${comprar(f)}<br><small>a ${pesos(f.item.precio)}</small>` : '');
  const filas = b.filas.map((f) => `<tr><td>${esc(f.concepto)}<br><small>hace falta ${necesario(f)}</small></td><td>${celda(f)}</td><td>${compra(f)}</td><td style="white-space:nowrap">${f.item ? pesos(f.subtotal) : f.excluido ? 'no incluido' : '<b>sin precio</b>' + (editable ? `<br><button type="button" class="btn" data-pres-falta="${esc(f.clave)}">➕ Cargar</button>` : '')}</td></tr>`);
  const otros = b.otros.map((f) => `<tr><td>Agregado a mano</td><td>${esc(f.item.nombre)}${editable ? ` <button type="button" class="btn" data-pres-quitar="${f.indice}">✕</button>` : ''}</td><td>${compra(f)}</td><td style="white-space:nowrap">${pesos(f.subtotal)}</td></tr>`);
  return `<table class="cc"><thead><tr><th>Del plano</th><th>Artículo de la lista</th><th>Comprar</th><th>Subtotal</th></tr></thead><tbody>${filas.join('')}${otros.join('')}
    <tr><td colspan="3"><b>Total materiales</b></td><td style="white-space:nowrap"><b>${pesos(b.total)}</b></td></tr></tbody></table>
    ${b.sinPrecio ? `<p class="ayuda"><b>Atención:</b> ${b.sinPrecio} renglón(es) sin precio; el total no los incluye.</p>` : ''}
    <p class="ayuda">El total no incluye gabinete del tablero, protector de sobretensiones, puesta a tierra, luminarias ni accesorios de fijación, salvo que los agregues. No incluye mano de obra.</p>`;
}

export function csvPresupuesto(b) {
  const n = (x) => x.toFixed(2).replace('.', ',');
  const filas = [['Concepto', 'Artículo', 'Código', 'Cantidad', 'Unidad', 'Precio unitario', 'Subtotal']];
  for (const f of [...b.filas, ...b.otros]) {
    if (f.excluido) continue;
    filas.push(f.item ? [f.concepto || 'Agregado a mano', f.item.nombre, f.item.codigo, f.cantidadCompra, f.item.unidad, n(f.item.precio), n(f.subtotal)] : [f.concepto, 'sin precio', '', '', '', '', '']);
  }
  filas.push(['Total materiales', '', '', '', '', '', n(b.total)]);
  return filas.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
}
