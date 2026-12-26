// Barra superior tipo Windows: acceso rápido (iconos), menús y una sub-barra que se abre debajo con las opciones del menú elegido.
// Capas siempre está en la barra de menús; en pantallas anchas su sub-barra arranca abierta.

const ICONOS = {
  nuevo: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M12 11v6M9 14h6"/>',
  abrir: '<path d="M3 7h6l2 2h10v10H3z"/><path d="M3 11h18"/>',
  guardar: '<path d="M5 3h12l3 3v15H5z"/><path d="M8 3v6h8V3"/><rect x="8" y="14" width="8" height="7"/>',
  guardarComo: '<path d="M4 3h10l3 3v6"/><path d="M4 3v18h8"/><path d="M7 3v5h6"/><path d="M15 21l1-4 5-5 3 3-5 5z" transform="translate(-3 0) scale(.9)"/>',
  imprimir: '<path d="M7 9V3h10v6"/><rect x="4" y="9" width="16" height="8" rx="1"/><path d="M7 14h10v7H7z"/>',
  deshacer: '<path d="M9 8L4 13l5 5"/><path d="M4 13h9a6 6 0 0 1 6 6v1"/>',
  rehacer: '<path d="M15 8l5 5-5 5"/><path d="M20 13h-9a6 6 0 0 0-6 6v1"/>',
};
const svg = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONOS[n]}</svg>`;

const CAPAS = [['muros', 'Muros'], ['cotas', 'Cotas'], ['ambientes', 'Ambientes'], ['electrico', 'Eléctrico'], ['canos', 'Caños'], ['muebles', 'Muebles']];

const MENUS = [
  { id: 'archivo', texto: 'Archivo', botones: [['nuevo', 'Nuevo', 'svg:nuevo'], ['abrir', 'Abrir', 'svg:abrir'], ['guardar', 'Guardar', 'svg:guardar'], ['guardarComo', 'Guardar como…', 'svg:guardarComo'], ['pdf', 'Imprimir / PDF', 'svg:imprimir'], ['dxf', 'Exportar DXF', '📐'], ['modelo3d', 'Exportar 3D (SketchUp)', '🧊'], ['ejemplo', 'Ejemplo', '🏠']] },
  { id: 'dibujo', texto: 'Dibujo', herramientas: [['sel', 'Elegir', '👆'], ['muro', 'Muro', '🧱'], ['puerta', 'Puerta', '🚪'], ['ventana', 'Ventana', '🪟'], ['elec', 'Eléctrico', '💡'], ['mueble', 'Mueble', '🛋️'], ['cota', 'Cota', '📏'], ['borrar', 'Borrar', '🗑️']] },
  { id: 'instalacion', texto: 'Instalación', botones: [['circuitos', 'Circuitos', '🔌'], ['cuadro', 'Cuadro de cargas', '📊'], ['materiales', 'Materiales y presupuesto', '🧰'], ['sed', 'Ver en SED', '⚡'], ['edt', 'Ver en EDT', '🗂']] },
  { id: 'capas', texto: 'Capas', capas: true },
  { id: 'ver', texto: 'Ver', ver: true },
  { id: 'ayuda', texto: 'Ayuda', botones: [['manual', 'Manual de uso', '📖'], ['ayuda', 'Ayuda y atajos', '❓'], ['ajustes', 'Ajustes', '⚙️'], ['instalar', 'Instalar app', '📲'], ['sugerencia', 'Enviar sugerencia', '✉️'], ['acerca', 'Acerca de', 'ℹ️']] },
];

export const MENUS_EDT = ['archivo', 'ayuda'];
const ARCHIVO_EDT = ['nuevo', 'abrir', 'guardar', 'guardarComo'];
export const menusDeLaCinta = MENUS.map((m) => m.id);

export function montarCinta(api) {
  const barraMenus = document.getElementById('menus');
  const sub = document.getElementById('subbarra');
  let abierto = null;
  try { abierto = sessionStorage.getItem('cad.cinta'); } catch { /* sin almacenamiento */ }
  if (abierto === null || !(abierto === '' || menusDeLaCinta.includes(abierto))) abierto = 'dibujo';
  if (abierto === '') abierto = null;

  for (const b of document.querySelectorAll('#fila [data-icon]')) b.innerHTML = svg(b.dataset.icon);

  barraMenus.innerHTML = MENUS.map((m) => `<button role="tab" data-menu="${m.id}" aria-selected="false">${m.texto}</button>`).join('');

  const boton = (attr, texto, icono, pulsado) =>
    `<button class="sb" ${attr}${pulsado === undefined ? '' : ` aria-pressed="${pulsado}"`}><span aria-hidden="true">${icono.startsWith('svg:') ? svg(icono.slice(4)) : icono}</span>${texto}</button>`;

  function dibujarSub() {
    const m = MENUS.find((x) => x.id === abierto);
    if (!m) { sub.hidden = true; sub.innerHTML = ''; return; }
    // en el esquema de tablero solo tienen sentido los menús de archivo y ayuda
    const edt = document.body.classList.contains('vista-edt');
    if (edt && !MENUS_EDT.includes(m.id)) { sub.hidden = true; sub.innerHTML = ''; return; }
    let html = '';
    if (m.botones) html = m.botones.filter(([acc]) => !(edt && m.id === 'archivo') || ARCHIVO_EDT.includes(acc)).map(([acc, t, i]) => boton(`data-acc="${acc}"`, t, i)).join('');
    else if (m.herramientas) html = m.herramientas.map(([h, t, i]) => boton(`data-herr="${h}"`, t, i, api.herramienta() === h)).join('');
    else if (m.capas) {
      const est = api.capas();
      html = CAPAS.map(([id, t]) => `<button class="sb" data-capa="${id}" aria-pressed="${est[id] !== false}" title="Mostrar u ocultar ${t.toLowerCase()}"><span aria-hidden="true">${est[id] !== false ? '👁' : '🚫'}</span>${t}</button>`).join('')
        + boton('data-capas-todas="1"', 'Mostrar todo', '🗂️');
    } else if (m.ver) {
      html = boton('data-zoom="in"', 'Acercar', '➕') + boton('data-zoom="out"', 'Alejar', '➖') + boton('data-zoom="fit"', 'Encuadrar', '⤢')
        + boton('data-textos="1"', 'Textos horizontales', 'Aa', api.textoRecto()) + boton('data-numeros="1"', 'Números llave/luz', '①', api.numeros());
    }
    sub.innerHTML = html; sub.hidden = false;
  }

  function actualizar() {
    const edt = document.body.classList.contains('vista-edt');
    for (const b of barraMenus.children) {
      b.hidden = edt && !MENUS_EDT.includes(b.dataset.menu);
      b.setAttribute('aria-selected', String(b.dataset.menu === abierto));
    }
    dibujarSub();
  }

  barraMenus.addEventListener('click', (e) => {
    const b = e.target.closest('[data-menu]');
    if (!b) return;
    abierto = abierto === b.dataset.menu ? null : b.dataset.menu;
    try { sessionStorage.setItem('cad.cinta', abierto || ''); } catch { /* ignorar */ }
    actualizar();
    window.dispatchEvent(new Event('resize')); // el plano cambia de alto
  });

  sub.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.acc) api.ejecutar(b.dataset.acc);
    else if (b.dataset.herr) api.setHerramienta(b.dataset.herr);
    else if (b.dataset.capa) api.setCapa(b.dataset.capa, b.getAttribute('aria-pressed') !== 'true');
    else if (b.dataset.capasTodas) api.mostrarTodasLasCapas();
    else if (b.dataset.zoom) api.zoom(b.dataset.zoom);
    else if (b.dataset.textos) api.setTextoRecto(!api.textoRecto());
    else if (b.dataset.numeros) api.setNumeros(!api.numeros());
  });

  window.addEventListener('cambio-de-vista', actualizar);
  actualizar();
  window.dispatchEvent(new Event('resize'));
  return { actualizar };
}
