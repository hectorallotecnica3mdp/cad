// Envío de sugerencias: no hay servidor; se arma el mensaje y se abre el correo de quien usa el programa.
export const CORREO_SUGERENCIAS = 'tecnica3mdp@gmail.com';

export function armarSugerencia({ tipo = 'Sugerencia', mensaje = '', de = '', datos = false, version = '', pestana = '', agente = '', pantalla = '' } = {}) {
  const asunto = `[CAD Eléctrico y SED] ${tipo}`;
  const lineas = [String(mensaje).trim()];
  if (String(de).trim()) lineas.push('', `De: ${String(de).trim()}`);
  if (datos) lineas.push('', '---', `Versión: ${version}`, `Sección: ${pestana}`, `Pantalla: ${pantalla}`, `Navegador: ${agente}`);
  const cuerpo = lineas.join('\n');
  const q = (t) => encodeURIComponent(t);
  return {
    asunto, cuerpo,
    mailto: `mailto:${CORREO_SUGERENCIAS}?subject=${q(asunto)}&body=${q(cuerpo.slice(0, 1500))}`,
    gmail: `https://mail.google.com/mail/?view=cm&fs=1&to=${q(CORREO_SUGERENCIAS)}&su=${q(asunto)}&body=${q(cuerpo.slice(0, 1500))}`,
  };
}
