import { pestanaDesdeHash, direccionSED } from './shell-lib.js';

const marcos = { cad: document.getElementById('marcoCad'), sed: null };
const contenedor = document.getElementById('marcos');
const botones = { cad: document.getElementById('tabCad'), sed: document.getElementById('tabSed'), edt: document.getElementById('tabEdt') };
let actual = 'cad';

function crearSED(direccion = 'sed/index.html') {
  // SED lee el proyecto del CAD al cargar: se vuelve a crear el marco para que tome el tablero nuevo.
  if (marcos.sed) marcos.sed.remove();
  const f = document.createElement('iframe');
  f.id = 'marcoSed';
  f.title = 'SED · Simulador de circuitos';
  f.src = direccion;
  f.setAttribute('allow', 'fullscreen');
  contenedor.append(f);
  marcos.sed = f;
}

function mostrar(nombre, { enfocar = true, desdeCad = false } = {}) {
  if (nombre === 'sed' && !marcos.sed) crearSED();
  actual = nombre;
  // La pestaña EDT es el mismo marco del CAD puesto en su vista de esquema: se actualiza sola con el plano.
  const marcoVisible = nombre === 'sed' ? 'sed' : 'cad';
  for (const n of Object.keys(botones)) {
    const activo = n === nombre;
    botones[n].setAttribute('aria-selected', String(activo));
    botones[n].tabIndex = activo ? 0 : -1;
  }
  for (const n of ['cad', 'sed']) if (marcos[n]) marcos[n].classList.toggle('activo', n === marcoVisible);
  if (marcoVisible === 'cad' && !desdeCad) {
    try { marcos.cad.contentWindow.postMessage({ tipo: 'vista', vista: nombre === 'edt' ? 'edt' : 'plano' }, location.origin); } catch { /* aún no cargó */ }
  }
  history.replaceState(null, '', nombre === 'cad' ? location.pathname + location.search : '#' + nombre);
  const m = marcos[marcoVisible];
  if (m) {
    try { m.contentWindow.dispatchEvent(new Event('resize')); } catch { /* otro origen: no hace falta */ }
    if (enfocar) m.contentWindow?.focus();
  }
}
marcos.cad.addEventListener('load', () => { if (actual === 'edt') marcos.cad.contentWindow.postMessage({ tipo: 'vista', vista: 'edt' }, location.origin); });
window.cambiarPestana = mostrar; // lo usa el menú del programa de escritorio

for (const [nombre, boton] of Object.entries(botones)) {
  boton.addEventListener('click', () => mostrar(nombre));
  boton.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const orden = ['cad', 'sed', 'edt'];
      const otro = orden[(orden.indexOf(nombre) + (e.key === 'ArrowRight' ? 1 : 2)) % 3];
      mostrar(otro); botones[otro].focus(); e.preventDefault();
    }
  });
}
window.addEventListener('keydown', (e) => {
  if (e.altKey && e.key === '1') { mostrar('cad'); e.preventDefault(); }
  if (e.altKey && e.key === '2') { mostrar('sed'); e.preventDefault(); }
  if (e.altKey && e.key === '3') { mostrar('edt'); e.preventDefault(); }
});

// El botón «Ver tablero en SED» del CAD pasa el proyecto y abre la pestaña de SED.
window.addEventListener('message', (e) => {
  if (e.origin !== location.origin || e.source !== marcos.cad.contentWindow) return;
  if (e.data && e.data.tipo === 'vista-cambiada') { mostrar(e.data.vista === 'edt' ? 'edt' : 'cad', { enfocar: false, desdeCad: true }); return; }
  const direccion = direccionSED(e.data);
  if (!direccion) return;
  crearSED(direccion);
  mostrar('sed', { enfocar: false });
});

// Instalación como app (PWA): solo funciona en la ventana principal, por eso el botón está acá.
const botonInstalar = document.getElementById('btnInstalar');
let ofertaInstalar = null;
const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ofertaInstalar = e; botonInstalar.hidden = false; });
window.addEventListener('appinstalled', () => { ofertaInstalar = null; botonInstalar.hidden = true; });
if (/iphone|ipad|ipod/i.test(navigator.userAgent) && !instalada()) botonInstalar.hidden = false;
botonInstalar.addEventListener('click', () => {
  if (ofertaInstalar) { ofertaInstalar.prompt(); ofertaInstalar = null; botonInstalar.hidden = true; }
  else alert('En iPhone/iPad: tocá Compartir y «Agregar a inicio».');
});

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('Service worker no registrado:', err));
}

mostrar(pestanaDesdeHash(location.hash), { enfocar: false });
window.addEventListener('hashchange', () => mostrar(pestanaDesdeHash(location.hash)));
