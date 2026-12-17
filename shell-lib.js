// Lógica pura del contenedor con pestañas (se prueba en tests/sitio.test.js).

export const PESTANAS = ['cad', 'sed', 'edt'];

/** Pestaña pedida por la dirección (#sed o #cad). Por defecto, el CAD. */
export function pestanaDesdeHash(hash) {
  const h = String(hash || '').replace(/^#/, '').toLowerCase();
  return PESTANAS.includes(h) ? h : 'cad';
}

/**
 * El CAD avisa con { tipo: 'abrir-sed', hash: '#cad=<proyecto en base64url>' }.
 * Devuelve la dirección de SED (relativa al sitio) o null si el mensaje no es válido.
 */
export function direccionSED(mensaje) {
  if (!mensaje || mensaje.tipo !== 'abrir-sed') return null;
  const hash = String(mensaje.hash || '');
  if (!/^#cad=[A-Za-z0-9_-]{1,200000}$/.test(hash)) return null;
  return `sed/index.html${hash}`;
}
