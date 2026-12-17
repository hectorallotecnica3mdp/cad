// Vista «EDT · Esquema de tablero» dentro del CAD: parámetros editables y esquema unifilar en vivo.
import { generarEDT, valoresEDT, pdcDeCircuito, PDC_OPCIONES, kA } from './edt.js';
import { cuadroDeCargas } from './loads.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function montarEDT({ modelo, descargar, aviso }) {
  const $ = (s) => document.querySelector(s);
  const vista = $('#vistaEdt'), lienzo = $('#edtLienzo'), panel = $('#edtParam');
  let activa = false;

  const opciones = (lista, actual, fmt = (x) => x) => lista.map((v) => `<option value="${v}"${Number(v) === Number(actual) ? ' selected' : ''}>${fmt(v)}</option>`).join('');
  const lista = (extra) => [...new Set([...PDC_OPCIONES, extra])].sort((a, b) => a - b);

  function dibujar() {
    if (!activa) return;
    const p = modelo.p;
    const v = valoresEDT(p);
    const cg = cuadroDeCargas(p);
    const filaCirc = cg.filas.map((f) => {
      const c = p.circuitos.find((q) => q.id === f.id) || {};
      const propio = Number.isFinite(c.pdc);
      return `<label class="edt-c"><span>${esc(f.nombre || f.tipo)}</span><select data-circ="${esc(f.id)}"><option value=""${propio ? '' : ' selected'}>Común (${kA(v.circuitos)} kA)</option>${opciones(lista(c.pdc), propio ? c.pdc : -1, (x) => `${kA(x)} kA`)}</select></label>`;
    }).join('');
    // No se redibuja el panel si hay un control enfocado (para no perder el foco).
    if (!panel.contains(document.activeElement)) {
      panel.innerHTML = `
        <label>Poder de corte general<select data-cfg="pdcGeneral">${opciones(lista(v.general), v.general, (x) => `${kA(x)} kA`)}</select></label>
        <label>Termomagnéticas (común)<select data-cfg="pdcCircuito">${opciones(lista(v.circuitos), v.circuitos, (x) => `${kA(x)} kA`)}</select></label>
        <label>Diferencial · poder de corte<select data-cfg="pdcDif">${opciones(lista(v.diferencial), v.diferencial, (x) => `${kA(x)} kA`)}</select></label>
        <label>Diferencial · sensibilidad<select data-cfg="difMA">${opciones([10, 30, 100, 300, v.sensibilidadMA], v.sensibilidadMA, (x) => `${x} mA`)}</select></label>
        <details class="edt-ind"><summary>Poder de corte por circuito</summary><div>${filaCirc || '<em>No hay circuitos.</em>'}</div></details>
        <span class="edt-acciones"><button type="button" id="edtSvg">⬇ SVG</button><button type="button" id="edtImprimir">🖨 Imprimir</button></span>`;
    }
    lienzo.innerHTML = generarEDT(p).svg;
  }

  panel.addEventListener('change', (e) => {
    const s = e.target.closest('select');
    if (!s) return;
    const val = s.value === '' ? null : Number(s.value);
    modelo.mutar((p) => {
      if (s.dataset.cfg) p.config[s.dataset.cfg] = val;
      else if (s.dataset.circ) { const c = p.circuitos.find((q) => q.id === s.dataset.circ); if (c) { if (val == null) delete c.pdc; else c.pdc = val; } }
    });
    panel.querySelectorAll('select:focus').forEach((x) => x.blur());
    dibujar();
  });
  panel.addEventListener('click', (e) => {
    if (e.target.id === 'edtSvg') descargar(`${(modelo.p.nombre || 'proyecto').replace(/[^\p{L}\p{N} _-]/gu, '')} - EDT.svg`, generarEDT(modelo.p).svg, 'image/svg+xml');
    if (e.target.id === 'edtImprimir') { document.body.classList.add('imprimiendo-edt'); window.print(); }
  });
  window.addEventListener('afterprint', () => document.body.classList.remove('imprimiendo-edt'));

  function mostrar(cual) {
    activa = cual === 'edt';
    vista.hidden = !activa;
    $('#cv').style.visibility = activa ? 'hidden' : '';
    document.body.classList.toggle('vista-edt', activa);
    document.querySelectorAll('#selVista button').forEach((b) => { const on = b.dataset.vista === cual; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    if (activa) dibujar();
    else window.dispatchEvent(new Event('resize'));
  }
  document.querySelectorAll('#selVista button').forEach((b) => b.addEventListener('click', () => mostrar(b.dataset.vista)));
  modelo.suscribir(() => { if (activa) dibujar(); });
  return { mostrar, dibujar };
}
