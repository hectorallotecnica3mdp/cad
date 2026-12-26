// Vista «EDT · Esquema de tablero» dentro del CAD: parámetros editables y esquema unifilar en vivo.
import { generarEDT, valoresEDT, PDC_OPCIONES, CURVAS, kA } from './edt.js';
import { cuadroDeCargas, TIPOS_DIF } from './loads.js';
import { PROTECCIONES } from './rules.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function montarEDT({ modelo, descargar, aviso }) {
  const $ = (s) => document.querySelector(s);
  const vista = $('#vistaEdt'), lienzo = $('#edtLienzo'), panel = $('#edtParam');
  let activa = false;
  let zoom = 'fit'; // 'fit' = que entre todo en pantalla; si no, factor numérico
  let dims = { ancho: 1, alto: 1 };
  let abierto = false; // el panel de parámetros arranca plegado para dejar lugar al esquema
  try { abierto = sessionStorage.getItem('cad.edtPanel') === '1'; } catch { /* sin almacenamiento */ }

  const opciones = (lista, actual, fmt = (x) => x) => lista.map((v) => `<option value="${v}"${Number(v) === Number(actual) ? ' selected' : ''}>${fmt(v)}</option>`).join('');
  const lista = (extra) => [...new Set([...PDC_OPCIONES, extra])].sort((a, b) => a - b);

  const CLAVES = ['general', 'diferencial', 'pdcGeneral', 'pdcCircuito', 'pdcDif', 'difMA', 'curvaITM', 'dps', 'dpsA', 'dpsKA', 'difPrinA', 'difPrinMA', 'difPrinTipo'];

  function dibujar() {
    if (!activa) return;
    const p = modelo.p;
    const v = valoresEDT(p);
    const cg = cuadroDeCargas(p);
    const kAtxt = (x) => `${kA(x)} kA`;
    const filaCirc = cg.filas.map((f) => {
      const c = p.circuitos.find((q) => q.id === f.id) || {};
      const propio = Number.isFinite(c.pdc);
      const aviso = f.subdimensionada ? '<b class="edt-av" title="La termomagnética no soporta la carga del circuito">⚠ no soporta la carga</b>' : f.superaMax ? '<b class="edt-av" title="Supera el máximo permitido para este tipo de circuito">⚠ supera el máx.</b>' : '';
      return `<div class="edt-c"><span>${esc(f.nombre || f.tipo)}${f.manualProt ? ' <i title="Valor elegido a mano">✎</i>' : ''}</span>
        <select data-circ="${esc(f.id)}" data-campo="proteccion" title="Corriente nominal"><option value=""${f.manualProt ? '' : ' selected'}>Auto (${f.protAuto} A)</option>${opciones(PROTECCIONES, f.manualProt ? f.proteccion : -1, (x) => `${x} A`)}</select>
        <select data-circ="${esc(f.id)}" data-campo="pdc" title="Poder de corte"><option value=""${propio ? '' : ' selected'}>Común (${kAtxt(v.circuitos)})</option>${opciones(lista(c.pdc), propio ? c.pdc : -1, kAtxt)}</select>${aviso}</div>`;
    }).join('');
    const dp = cg.difPrin;
    const resumen = `General ${cg.general} A · Dif. ${cg.diferencial} A / ${v.sensibilidadMA} mA · ${dp ? `Dif. principal ${dp.a} A / ${dp.mA} mA ${TIPOS_DIF[dp.tipo]} · ` : ''} Curva ${v.curva} · DPS ${v.dps ? `${v.dpsA} A` : 'no'}`;
    const marca = (m) => (m ? ' <i title="Valor elegido a mano">✎</i>' : '');
    // No se redibuja el panel si hay un control enfocado (para no perder el foco).
    if (!panel.contains(document.activeElement)) {
      const cuerpo = `
        <fieldset><legend>Interruptor general (TP y cabecera del TS)${marca(cg.generalManual)}</legend>
          <label>Corriente<select data-cfg="general"><option value=""${cg.generalManual ? '' : ' selected'}>Auto (${cg.generalAuto} A)</option>${opciones(PROTECCIONES, cg.generalManual ? cg.general : -1, (x) => `${x} A`)}</select></label>
          <label>Poder de corte<select data-cfg="pdcGeneral">${opciones(lista(v.general), v.general, kAtxt)}</select></label></fieldset>
        <fieldset><legend>Diferencial${marca(cg.diferencialManual)}</legend>
          <label>Corriente<select data-cfg="diferencial"><option value=""${cg.diferencialManual ? '' : ' selected'}>Auto (${cg.diferencialAuto} A)</option>${opciones([25, 40, 63, 80, 100], cg.diferencialManual ? cg.diferencial : -1, (x) => `${x} A`)}</select></label>
          <label>Poder de corte<select data-cfg="pdcDif">${opciones(lista(v.diferencial), v.diferencial, kAtxt)}</select></label>
          <label>Sensibilidad<select data-cfg="difMA">${opciones([10, 30, 100, 300, v.sensibilidadMA], v.sensibilidadMA, (x) => `${x} mA`)}</select></label></fieldset>
        <fieldset><legend>Diferencial en el tablero principal</legend>
          <label class="edt-chk"><input type="checkbox" data-cfg="difPrin"${dp ? ' checked' : ''}> Incluir</label>
          <label>Corriente<select data-cfg="difPrinA"${dp ? '' : ' disabled'}><option value=""${dp && p.config.difPrinA > 0 ? '' : ' selected'}>Auto (${cg.diferencialAuto} A)</option>${opciones([25, 40, 63, 80, 100], dp && p.config.difPrinA > 0 ? dp.a : -1, (x) => `${x} A`)}</select></label>
          <label>Sensibilidad<select data-cfg="difPrinMA"${dp ? '' : ' disabled'}>${opciones([30, 100, 300], dp ? dp.mA : 30, (x) => `${x} mA`)}</select></label>
          <label>Disparo<select data-cfg="difPrinTipo"${dp ? '' : ' disabled'}>${Object.entries(TIPOS_DIF).map(([k, n]) => `<option value="${k}"${(dp ? dp.tipo : 'demorado') === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
          ${dp && dp.mA <= v.sensibilidadMA ? '<small class="edt-av">Con la misma sensibilidad que el del seccional pueden saltar los dos. Para asegurar la selectividad se usa selectivo (S) de 100 o 300 mA.</small>' : ''}</fieldset>
        <fieldset><legend>Termomagnéticas de circuitos</legend>
          <label>Curva<select data-cfg="curvaITM">${CURVAS.map((x) => `<option${x === v.curva ? ' selected' : ''}>${x}</option>`).join('')}</select></label>
          <label>Poder de corte (común)<select data-cfg="pdcCircuito">${opciones(lista(v.circuitos), v.circuitos, kAtxt)}</select></label></fieldset>
        <fieldset><legend>DPS (protector de sobretensiones)</legend>
          <label class="edt-chk"><input type="checkbox" data-cfg="dps"${v.dps ? ' checked' : ''}> Incluir</label>
          <label>Corriente<select data-cfg="dpsA"${v.dps ? '' : ' disabled'}>${opciones([...new Set([...PROTECCIONES, v.dpsA])].sort((a, b) => a - b), v.dpsA, (x) => `${x} A`)}</select></label>
          <label>Poder de corte<select data-cfg="dpsKA"${v.dps ? '' : ' disabled'}>${opciones(lista(v.dpsKA), v.dpsKA, kAtxt)}</select></label></fieldset>
        <details class="edt-ind"><summary>Corriente y poder de corte por circuito</summary><div>${filaCirc || '<em>No hay circuitos.</em>'}</div></details>
        <div><button type="button" id="edtAuto" title="Vuelve a los valores calculados">↺ Valores automáticos</button></div>`;
      panel.innerHTML = `<div class="edt-barra"><button type="button" id="edtTog" aria-expanded="${abierto}" title="Mostrar u ocultar los parámetros">⚙ Parámetros ${abierto ? '▾' : '▸'}</button><span class="edt-resumen">${esc(resumen)}</span><span class="edt-zoom" role="group" aria-label="Zoom"><button type="button" data-z="out" title="Alejar">−</button><button type="button" data-z="pct" title="Zoom actual" disabled>${Math.round(escala() * 100)}%</button><button type="button" data-z="in" title="Acercar">+</button><button type="button" data-z="fit" title="Que entre todo en pantalla">⤢ Encuadrar</button></span><span class="edt-acciones"><button type="button" id="edtSvg">⬇ SVG</button><button type="button" id="edtImprimir">🖨 Imprimir</button></span></div><div class="edt-cuerpo"${abierto ? '' : ' hidden'}>${cuerpo}</div>`;
    }
    const g = generarEDT(p);
    dims = { ancho: g.ancho, alto: g.alto };
    lienzo.innerHTML = g.svg;
    aplicarZoom();
  }

  function escalaFit() {
    const w = lienzo.clientWidth - 20, h = lienzo.clientHeight - 20;
    return Math.max(0.1, Math.min(w / dims.ancho, h / dims.alto, 1.5));
  }
  function escala() { return zoom === 'fit' ? escalaFit() : zoom; }
  function aplicarZoom() {
    const svg = lienzo.querySelector('svg');
    if (!svg) return;
    const k = escala();
    svg.style.width = `${Math.round(dims.ancho * k)}px`;
    svg.style.height = `${Math.round(dims.alto * k)}px`;
    const pct = panel.querySelector('[data-z=pct]');
    if (pct) pct.textContent = `${Math.round(k * 100)}%`;
  }
  function cambiarZoom(f) { zoom = Math.min(3, Math.max(0.1, escala() * f)); aplicarZoom(); }
  new ResizeObserver(() => { if (activa && zoom === 'fit') aplicarZoom(); }).observe(lienzo);
  lienzo.addEventListener('wheel', (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault(); cambiarZoom(e.deltaY < 0 ? 1.15 : 1 / 1.15);
  }, { passive: false });

  panel.addEventListener('change', (e) => {
    const s = e.target.closest('select, input');
    if (!s) return;
    modelo.mutar((p) => {
      if (s.dataset.cfg) {
        const k = s.dataset.cfg;
        if (s.type === 'checkbox') p.config[k] = s.checked;
        else if (k === 'curvaITM' || k === 'difPrinTipo') p.config[k] = s.value;
        else p.config[k] = s.value === '' ? null : Number(s.value);
      } else if (s.dataset.circ) {
        const c = p.circuitos.find((q) => q.id === s.dataset.circ);
        const campo = s.dataset.campo === 'proteccion' ? 'proteccion' : 'pdc';
        if (c) { if (s.value === '') delete c[campo]; else c[campo] = Number(s.value); }
      }
    });
    if (s.blur) s.blur();
    panel.innerHTML = ''; // se rearma con los valores nuevos
    dibujar();
  });
  panel.addEventListener('click', (e) => {
    const z = e.target.closest('[data-z]');
    if (z) { if (z.dataset.z === 'fit') { zoom = 'fit'; aplicarZoom(); } else if (z.dataset.z === 'in') cambiarZoom(1.2); else if (z.dataset.z === 'out') cambiarZoom(1 / 1.2); return; }
    if (e.target.closest('#edtTog')) {
      abierto = !abierto;
      try { sessionStorage.setItem('cad.edtPanel', abierto ? '1' : '0'); } catch { /* ignorar */ }
      panel.innerHTML = ''; dibujar(); return;
    }
    if (e.target.id === 'edtAuto') {
      modelo.mutar((p) => { CLAVES.forEach((k) => { delete p.config[k]; }); p.circuitos.forEach((c) => { delete c.pdc; delete c.proteccion; }); });
      panel.innerHTML = ''; dibujar();
    }
    if (e.target.id === 'edtSvg') descargar(`${(modelo.p.nombre || 'proyecto').replace(/[^\p{L}\p{N} _-]/gu, '')} - EDT.svg`, generarEDT(modelo.p).svg, 'image/svg+xml');
    if (e.target.id === 'edtImprimir') { document.body.classList.add('imprimiendo-edt'); window.print(); }
  });
  window.addEventListener('afterprint', () => document.body.classList.remove('imprimiendo-edt'));

  function mostrar(cual, { avisar = true } = {}) {
    activa = cual === 'edt';
    vista.hidden = !activa;
    $('#cv').style.visibility = activa ? 'hidden' : '';
    document.body.classList.toggle('vista-edt', activa);
    window.dispatchEvent(new Event('cambio-de-vista'));
    document.querySelectorAll('#selVista button').forEach((b) => { const on = b.dataset.vista === cual; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    if (activa) { zoom = 'fit'; panel.innerHTML = ''; dibujar(); }
    else window.dispatchEvent(new Event('resize'));
    if (avisar && window.parent !== window) window.parent.postMessage({ tipo: 'vista-cambiada', vista: cual }, location.origin);
  }
  document.querySelectorAll('#selVista button').forEach((b) => b.addEventListener('click', () => mostrar(b.dataset.vista)));
  modelo.suscribir(() => { if (activa) dibujar(); });
  // La pestaña «EDT» del sitio le pide al CAD que cambie de vista.
  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.source !== window.parent || !e.data || e.data.tipo !== 'vista') return;
    mostrar(e.data.vista === 'edt' ? 'edt' : 'plano', { avisar: false });
  });
  return { mostrar, dibujar };
}
