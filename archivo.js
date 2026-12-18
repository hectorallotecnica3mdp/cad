// Guardar y abrir proyectos con la extensión que elija el usuario (por defecto .hec).
// El archivo es texto JSON; la extensión es solo el nombre con el que se guarda.

export const EXTENSION_DEFECTO = '.hec';
export const EXTENSIONES = [
  { valor: '.hec', texto: '.hec — Proyecto CAD eléctrico' },
  { valor: '.json', texto: '.json — JSON estándar' },
  { valor: '.cad', texto: '.cad' },
];
const CLAVE = 'cad.extension';

/** ".HEC", "hec", "..proy " → ".hec", ".hec", ".proy". Vacío o inválido → .hec */
export function normalizarExtension(texto) {
  const e = String(texto || '').trim().toLowerCase().replace(/^\.+/, '').replace(/[^a-z0-9]/g, '').slice(0, 8);
  return e ? `.${e}` : EXTENSION_DEFECTO;
}

/** Nombre de archivo seguro con la extensión pedida (reemplaza una extensión anterior). */
export function nombreConExtension(nombre, ext) {
  const base = String(nombre || '').replace(/\.[A-Za-z0-9]{1,8}$/, '').replace(/[\\/:*?"<>|]+/g, '').trim().replace(/\s+/g, '_') || 'proyecto';
  return base + normalizarExtension(ext);
}

export function extensionPreferida(almacen = globalThis.localStorage) {
  try { return normalizarExtension(almacen.getItem(CLAVE) || EXTENSION_DEFECTO); } catch { return EXTENSION_DEFECTO; }
}
export function recordarExtension(ext, almacen = globalThis.localStorage) {
  try { almacen.setItem(CLAVE, normalizarExtension(ext)); } catch { /* sin almacenamiento */ }
}

export const haySelectorDeArchivos = () => typeof globalThis.showSaveFilePicker === 'function';

function descargar(nombre, contenido) {
  const url = URL.createObjectURL(new Blob([contenido], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function escribir(handle, contenido) {
  const w = await handle.createWritable();
  await w.write(contenido);
  await w.close();
}

/** Guarda con el cuadro «Guardar como» del sistema (si existe) o descargando el archivo. Devuelve { handle, nombre } o null si se canceló. */
export async function guardarComo({ nombre, ext, contenido }) {
  const e = normalizarExtension(ext);
  const sugerido = nombreConExtension(nombre, e);
  if (haySelectorDeArchivos()) {
    try {
      const handle = await globalThis.showSaveFilePicker({
        suggestedName: sugerido,
        types: [{ description: `Proyecto CAD eléctrico (*${e})`, accept: { 'application/json': [e] } }],
      });
      await escribir(handle, contenido);
      return { handle, nombre: handle.name };
    } catch (err) {
      if (err && err.name === 'AbortError') return null;
      // Si el navegador no permite el selector (permisos, ventana incrustada…), se descarga el archivo.
    }
  }
  descargar(sugerido, contenido);
  return { handle: null, nombre: sugerido };
}

/** Vuelve a guardar sobre el mismo archivo. */
export async function guardarEn(handle, contenido) {
  await escribir(handle, contenido);
}

/** Abre con el selector del sistema. Devuelve { texto, nombre, handle } o null si se canceló; undefined si no hay selector. */
export async function abrirArchivo() {
  if (typeof globalThis.showOpenFilePicker !== 'function') return undefined;
  try {
    const [handle] = await globalThis.showOpenFilePicker({
      multiple: false,
      types: [{ description: 'Proyectos CAD eléctrico', accept: { 'application/json': ['.hec', '.json', '.cad'], 'text/plain': ['.txt'] } }],
    });
    const f = await handle.getFile();
    return { texto: await f.text(), nombre: f.name, handle };
  } catch (err) {
    if (err && err.name === 'AbortError') return null;
    return undefined; // sin permiso para el selector: se usa el campo de archivo común
  }
}
