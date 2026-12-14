import { pestanaDesdeHash, direccionSED } from './shell-lib.js';

const marcos = { cad: document.getElementById('marcoCad'), sed: null };
const contenedor = document.getElementById('marcos');
const botones = { cad: document.getElementById('tabCad'), sed: document.getElementById('tabSed') };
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

function mostrar(nombre, { enfocar = true } = {}) {
  if (nombre === 'sed' && !marcos.sed) crearSED();
  actual = nombre;
  for (const n of ['cad', 'sed']) {
    const activo = n === nombre;
    botones[n].setAttribute('aria-selected', String(activo));
    botones[n].tabIndex = activo ? 0 : -1;
    if (marcos[n]) marcos[n].classList.toggle('activo', activo);
  }
  history.replaceState(null, '', nombre === 'cad' ? location.pathname + location.search : '#sed');
  const m = marcos[nombre];
  if (m) {
    try { m.contentWindow.dispatchEvent(new Event('resize')); } catch { /* otro origen: no hace falta */ }
    if (enfocar) m.contentWindow?.focus();
  }
}
window.cambiarPestana = mostrar; // lo usa el menú del programa de escritorio

for (const [nombre, boton] of Object.entries(botones)) {
  boton.addEventListener('click', () => mostrar(nombre));
  boton.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const otro = nombre === 'cad' ? 'sed' : 'cad';
      mostrar(otro); botones[otro].focus(); e.preventDefault();
    }
  });
}
window.addEventListener('keydown', (e) => {
  if (e.altKey && e.key === '1') { mostrar('cad'); e.preventDefault(); }
  if (e.altKey && e.key === '2') { mostrar('sed'); e.preventDefault(); }
});

// El botón «Ver tablero en SED» del CAD pasa el proyecto y abre la pestaña de SED.
window.addEventListener('message', (e) => {
  if (e.origin !== location.origin || e.source !== marcos.cad.contentWindow) return;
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
