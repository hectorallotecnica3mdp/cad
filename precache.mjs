// Regenera sw.js con la lista de archivos del sitio (para que funcione sin conexión).
// Uso:  node scripts/precache.mjs      (correrlo cada vez que se agregan o quitan archivos; sube también la versión del caché)
import { readdirSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const EXCLUIR = new Set(['.git', '.github', 'node_modules', 'tests', 'scripts', 'dist', 'sw.js', 'package.json', 'package-lock.json', 'README.md', '.nojekyll', '.gitignore']);

export function listarArchivos(dir = raiz, base = raiz) {
  const salida = [];
  for (const nombre of readdirSync(dir).sort()) {
    if (EXCLUIR.has(nombre) || nombre.endsWith('.test.js') || nombre.endsWith('.md')) continue;
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) salida.push(...listarArchivos(ruta, base));
    else salida.push('./' + relative(base, ruta).split(sep).join('/'));
  }
  return salida;
}

export function generarSW(archivos, version) {
  return `// Service Worker del sitio (generado por scripts/precache.mjs: no editar a mano).
// "Primero la red, y si no hay conexión, el caché": siempre se ve la última versión publicada y, sin internet, el sitio sigue funcionando.
const CACHE = 'cad-sed-${version}';
const PRECACHE = ${JSON.stringify(['./', ...archivos], null, 2)};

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
`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  let version = 1;
  try { version = Number(/cad-sed-(\d+)/.exec(readFileSync(join(raiz, 'sw.js'), 'utf8'))[1]) + 1; } catch { /* primera vez */ }
  const archivos = listarArchivos();
  writeFileSync(join(raiz, 'sw.js'), generarSW(archivos, version));
  console.log(`sw.js actualizado: ${archivos.length} archivos, versión ${version}.`);
}
