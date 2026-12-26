// Service Worker del sitio (generado por scripts/precache.mjs: no editar a mano).
// "Primero la red, y si no hay conexión, el caché": siempre se ve la última versión publicada y, sin internet, el sitio sigue funcionando.
const CACHE = 'cad-sed-104';
const PRECACHE = [
  "./",
  "./cad/css/style.css",
  "./cad/icons/icon-192.png",
  "./cad/icons/icon-512.png",
  "./cad/icons/icon-maskable-512.png",
  "./cad/index.html",
  "./cad/js/app.js",
  "./cad/js/archivo.js",
  "./cad/js/caida.js",
  "./cad/js/cinta.js",
  "./cad/js/documento.js",
  "./cad/js/dxf.js",
  "./cad/js/edt-ui.js",
  "./cad/js/edt.js",
  "./cad/js/ejemplo-casa.js",
  "./cad/js/geometry.js",
  "./cad/js/iluminacion.js",
  "./cad/js/loads.js",
  "./cad/js/manodeobra.js",
  "./cad/js/materiales.js",
  "./cad/js/model.js",
  "./cad/js/modelo3d.js",
  "./cad/js/muebles.js",
  "./cad/js/plano.js",
  "./cad/js/precios-referencia.js",
  "./cad/js/presupuesto.js",
  "./cad/js/print.js",
  "./cad/js/render.js",
  "./cad/js/rules.js",
  "./cad/js/sed.js",
  "./cad/js/sugerencia.js",
  "./cad/js/validator.js",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./index.html",
  "./manifest.json",
  "./manual.html",
  "./sed/assets/breaker-2p.png",
  "./sed/assets/differential.png",
  "./sed/assets/medidor-monofasico.webp",
  "./sed/index.html",
  "./sed/src/import-cad.js",
  "./sed/src/main.js",
  "./sed/src/measurements.js",
  "./sed/src/simulator.js",
  "./sed/styles.css",
  "./shell-lib.js",
  "./shell.js"
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.allSettled(PRECACHE.map((u) => c.add(u))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) { const copia = res.clone(); caches.open(CACHE).then((c) => c.put(req, copia)); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true })
        .then((r) => r || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});
