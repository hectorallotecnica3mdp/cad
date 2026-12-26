import { MAX_PCT, MAX_SECCIONAL_PCT, RHO_CU } from './caida.js';
// Exportación a PDF a escala: genera páginas A4 (SVG en mm) para imprimir / "Guardar como PDF".
import { arcoSVG, canos, canosConectores, dirMuro, tramosMuro, primitivasAbertura, simbolo, cotaMuro, geometriaCota, puntoEnMuro, ESPESOR, numerosDePuntos, posicionNumero, posicionNumeroLlave } from './plano.js';
import { primitivasMuebleMundo } from './muebles.js';
import { bbox } from './geometry.js';
import { nombreAmbiente, gradoPorSuperficie, PROTECCIONES, SECCIONES, DIFERENCIALES } from './rules.js';
import { TIPOS_DIF } from './loads.js';

export const ESCALAS = [20, 25, 50, 75, 100, 200];
const A4 = { w: 297, h: 210 }; // horizontal
const MARGEN = 10;
const ROTULO_H = 26;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n2 = (v) => Math.round(v * 100) / 100;

export function extensionPlano(p) {
  const pts = [];
  for (const m of p.muros) pts.push({ x: m.x1, y: m.y1 }, { x: m.x2, y: m.y2 });
  for (const q of p.puntos) pts.push({ x: q.x, y: q.y });
  if (!pts.length) return null;
  const b = bbox(pts);
  const pad = 60; // aire para cotas
  return { x1: b.x1 - pad, y1: b.y1 - pad, x2: b.x2 + pad, y2: b.y2 + pad, w: b.w + 2 * pad, h: b.h + 2 * pad };
}

/** ¿Entra el plano a la escala dada? Devuelve orientación elegida. */
export function ajusteEscala(p, escala) {
  const ext = extensionPlano(p);
  if (!ext) return { entra: true, orient: 'landscape' };
  const k = 10 / escala; // mm por cm
  const areaL = { w: A4.w - 2 * MARGEN, h: A4.h - 2 * MARGEN - ROTULO_H };
  const areaP = { w: A4.h - 2 * MARGEN, h: A4.w - 2 * MARGEN - ROTULO_H };
  const cabeL = ext.w * k <= areaL.w && ext.h * k <= areaL.h;
  const cabeP = ext.w * k <= areaP.w && ext.h * k <= areaP.h;
  if (cabeL) return { entra: true, orient: 'landscape', area: areaL };
  if (cabeP) return { entra: true, orient: 'portrait', area: areaP };
  return { entra: false, orient: 'landscape', area: areaL };
}

export function escalaSugerida(p) {
  for (const e of ESCALAS) if (ajusteEscala(p, e).entra) return e;
  return ESCALAS[ESCALAS.length - 1];
}

export function generarSVGPagina(p, derivados, escala, ahora = new Date()) {
  const aj = ajusteEscala(p, escala);
  const portrait = aj.orient === 'portrait';
  const W = portrait ? A4.h : A4.w, H = portrait ? A4.w : A4.h;
  const area = { x: MARGEN, y: MARGEN, w: W - 2 * MARGEN, h: H - 2 * MARGEN - ROTULO_H };
  const ext = extensionPlano(p) || { x1: 0, y1: 0, w: 0, h: 0 };
  const k = 10 / escala;
  const ox = area.x + (area.w - ext.w * k) / 2 - ext.x1 * k;
  const oy = area.y + (area.h - ext.h * k) / 2 - ext.y1 * k;
  const X = (x) => n2(ox + x * k), Y = (y) => n2(oy + y * k);
  const out = [];
  const cap = p.capas || {};
  const lin = (x1, y1, x2, y2, sw, extra = '') =>
    out.push(`<line x1="${X(x1)}" y1="${Y(y1)}" x2="${X(x2)}" y2="${Y(y2)}" stroke="#000" stroke-width="${n2(sw)}" ${extra}/>`);

  out.push(`<rect x="${MARGEN}" y="${MARGEN}" width="${W - 2 * MARGEN}" height="${H - 2 * MARGEN}" fill="none" stroke="#000" stroke-width="0.5"/>`);

  if (cap.muebles) {
    const g = [];
    for (const mu of p.muebles || []) for (const pr of primitivasMuebleMundo(mu)) {
      if (pr.t === 'line') g.push(`<line x1="${X(pr.x1)}" y1="${Y(pr.y1)}" x2="${X(pr.x2)}" y2="${Y(pr.y2)}"/>`);
      else if (pr.t === 'circle') g.push(`<circle cx="${X(pr.x)}" cy="${Y(pr.y)}" r="${n2(pr.r * k)}"/>`);
      else if (pr.t === 'arc') {
        const x0 = pr.cx + pr.r * Math.cos(pr.a0), y0 = pr.cy + pr.r * Math.sin(pr.a0);
        const x1 = pr.cx + pr.r * Math.cos(pr.a0 + pr.delta), y1 = pr.cy + pr.r * Math.sin(pr.a0 + pr.delta);
        g.push(`<path d="M ${X(x0)} ${Y(y0)} A ${n2(pr.r * k)} ${n2(pr.r * k)} 0 0 ${pr.delta > 0 ? 1 : 0} ${X(x1)} ${Y(y1)}"/>`);
      }
    }
    out.push(`<g stroke="#555" stroke-width="0.15" fill="none">${g.join('')}</g>`);
  }
  if (cap.muros !== false) for (const m of p.muros) {
    const { L, u, n } = dirMuro(m);
    const e = (m.esp || ESPESOR) / 2;
    for (const [s0, s1] of tramosMuro(m, p.aberturas)) {
      const a = puntoEnMuro(m, s0 - (s0 <= 0.01 ? e : 0));
      const b = puntoEnMuro(m, s1 + (s1 >= L - 0.01 ? e : 0));
      lin(a.x, a.y, b.x, b.y, e * 2 * k, 'stroke-linecap="butt"');
    }
  }
  if (cap.muros !== false) for (const o of p.aberturas) {
    const m = p.muros.find((q) => q.id === o.muro);
    if (!m) continue;
    for (const pr of primitivasAbertura(m, o)) {
      if (pr.t === 'line') lin(pr.x1, pr.y1, pr.x2, pr.y2, 0.25);
      else if (pr.t === 'arc') {
        const x0 = pr.cx + pr.r * Math.cos(pr.a0), y0 = pr.cy + pr.r * Math.sin(pr.a0);
        const x1 = pr.cx + pr.r * Math.cos(pr.a0 + pr.delta), y1 = pr.cy + pr.r * Math.sin(pr.a0 + pr.delta);
        out.push(`<path d="M ${X(x0)} ${Y(y0)} A ${n2(pr.r * k)} ${n2(pr.r * k)} 0 0 ${pr.delta > 0 ? 1 : 0} ${X(x1)} ${Y(y1)}" fill="none" stroke="#000" stroke-width="0.2"/>`);
      }
    }
  }
  if (cap.cotas !== false) for (const c of p.cotas || []) {
    const g = geometriaCota(c);
    const seg = (q) => `<line x1="${X(q.x1)}" y1="${Y(q.y1)}" x2="${X(q.x2)}" y2="${Y(q.y2)}"/>`;
    const tx = X(g.mid.x + g.n.x * g.sg * 8), ty = Y(g.mid.y + g.n.y * g.sg * 8);
    out.push(`<g stroke="#000" stroke-width="0.2" fill="none">${seg({ x1: g.A.x, y1: g.A.y, x2: g.B.x, y2: g.B.y })}${g.refs.map(seg).join('')}${g.marcas.map(seg).join('')}</g>`);
    out.push(`<text x="${tx}" y="${ty}" font-size="2.2" text-anchor="middle" dominant-baseline="middle" fill="#000"${p.ajustes?.textoRecto !== false ? '' : ` transform="rotate(${n2((g.ang * 180) / Math.PI)} ${tx} ${ty})"`}>${esc(g.texto)}</text>`);
  }
  if (cap.cotas !== false) for (const m of p.muros) {
    const c = cotaMuro(m, 30 + (m.esp || ESPESOR) / 2);
    let ang = (c.angulo * 180) / Math.PI;
    if (ang > 90 || ang < -90) ang += 180;
    let tx = X(c.x), ty = Y(c.y);
    if (p.ajustes?.textoRecto !== false) {
      ang = 0;
      const mx = (m.x1 + m.x2) / 2, my = (m.y1 + m.y2) / 2, dl = Math.hypot(c.x - mx, c.y - my) || 1;
      const nx = (c.x - mx) / dl, ny = (c.y - my) / dl;
      const kk = Math.max(0, Math.abs(nx) * c.texto.length * 2.4 * 0.55 / 2 + Math.abs(ny) * 2.4 / 2 - 2.4 / 2);
      tx += nx * kk; ty += ny * kk;
    }
    out.push(`<text x="${n2(tx)}" y="${n2(ty)}" font-size="2.4" text-anchor="middle" dominant-baseline="middle" transform="rotate(${n2(ang)} ${n2(tx)} ${n2(ty)})" fill="#000">${esc(c.texto)}</text>`);
  }
  if (cap.canos !== false) for (const c of canosConectores(p, derivados)) {
    const d = c.tramos.map((tr) => 'M' + tr.map((q) => `${X(q.x)} ${Y(q.y)}`).join(' L')).join(' ');
    out.push(`<path d="${d}" fill="none" stroke="#000" stroke-width="0.2" stroke-dasharray="1.2 0.6"/>`);
    for (const e of c.etiquetas || []) {
      const gr = n2((e.ang * 180) / Math.PI), off = 1.6 / k;
      for (const [txt, sg] of [[e.cables, 1], [e.cano, -1]]) {
        let tx = X(e.x + e.up.x * off * sg), ty = Y(e.y + e.up.y * off * sg), giro = gr, halo = '';
        if (p.ajustes?.textoRecto !== false) {
          giro = 0; halo = ' stroke="#fff" stroke-width="0.5" paint-order="stroke"';
          const kk = Math.max(0, Math.abs(e.up.x) * txt.length * 1.9 * 0.55 / 2 + Math.abs(e.up.y) * 1.9 / 2 - 1.9 / 2);
          tx += e.up.x * kk * sg; ty += e.up.y * kk * sg;
        }
        out.push(`<text x="${n2(tx)}" y="${n2(ty)}" font-size="1.9" text-anchor="middle" dominant-baseline="middle" transform="rotate(${giro} ${n2(tx)} ${n2(ty)})" fill="#000"${halo}>${esc(txt)}</text>`);
      }
    }
  }
  const tabs = [...(p.tablero ? [['tablero', p.tablero]] : []), ...(p.seccionales || []).map((s) => ['seccional', s])];
  if (cap.electrico !== false) for (const [tp, t] of tabs) {
    const g = simbolo(tp, t.rot).map((pr) => pr.t === 'line'
      ? `<line x1="${n2(pr.x1 * k)}" y1="${n2(pr.y1 * k)}" x2="${n2(pr.x2 * k)}" y2="${n2(pr.y2 * k)}"/>`
      : `<polygon points="${pr.pts.map(([x, y]) => `${n2(x * k)},${n2(y * k)}`).join(' ')}" fill="#000"/>`).join('');
    out.push(`<g transform="translate(${X(t.x)} ${Y(t.y)})" stroke="#000" stroke-width="0.3" fill="none">${g}</g>`);
  }
  if (cap.electrico !== false) for (const q of p.puntos) {
    const cx = X(q.x), cy = Y(q.y);
    const g = [];
    for (const pr of simbolo(q.tipo, q.rot)) {
      if (pr.t === 'line') g.push(`<line x1="${n2(pr.x1 * k)}" y1="${n2(pr.y1 * k)}" x2="${n2(pr.x2 * k)}" y2="${n2(pr.y2 * k)}"/>`);
      else if (pr.t === 'arc') g.push(`<path d="${arcoSVG(pr, k)}"/>`);
      else if (pr.t === 'circle') g.push(`<circle cx="${n2(pr.x * k)}" cy="${n2(pr.y * k)}" r="${n2(pr.r * k)}"/>`);
      else if (pr.t === 'poly') g.push(`<polygon points="${pr.pts.map(([x, y]) => `${n2(x * k)},${n2(y * k)}`).join(' ')}" fill="#000"/>`);
      else if (pr.t === 'text') g.push(`<text x="${n2(pr.x * k)}" y="${n2(pr.y * k)}" font-size="${n2(pr.h * k)}" text-anchor="middle" dominant-baseline="middle" fill="#000" stroke="none">${esc(pr.s)}</text>`);
    }
    out.push(`<g transform="translate(${cx} ${cy})" stroke="#000" stroke-width="0.25" fill="none">${g.join('')}</g>`);
    const c = p.circuitos.find((r) => r.id === q.circuito);
    if (c) out.push(`<text x="${cx}" y="${n2(cy + 17 * k + 1.2)}" font-size="1.6" text-anchor="middle" fill="#000">${esc(c.nombre)}</text>`);
  }
  if (cap.electrico !== false && p.ajustes?.numeros !== false) {
    const nums = numerosDePuntos(p, derivados);
    for (const q of p.puntos) {
      const n = nums.get(q.id);
      if (!n) continue;
      const o = posicionNumeroLlave(p, q), bx = X(q.x + o.dx), by = Y(q.y + o.dy), r = n2(2.1 + 0.9 * (n.length - 1));
      out.push(`<circle cx="${bx}" cy="${by}" r="${r}" fill="#fff" stroke="#000" stroke-width="0.25"/><text x="${bx}" y="${n2(by + 0.1)}" font-size="2.6" font-weight="bold" text-anchor="middle" dominant-baseline="middle" fill="#000">${esc(n)}</text>`);
    }
  }
  if (cap.ambientes !== false) for (const a of derivados) {
    const nombre = a.nombre || nombreAmbiente(a.tipo);
    out.push(`<text x="${X(a.anchor.x)}" y="${Y(a.anchor.y - 14)}" font-size="3" font-weight="bold" text-anchor="middle" fill="#000">${esc(nombre.toUpperCase())}</text>`);
    out.push(`<text x="${X(a.anchor.x)}" y="${Y(a.anchor.y + 6)}" font-size="2.6" text-anchor="middle" fill="#000">${esc(a.m2.toFixed(2).replace('.', ','))} m²</text>`);
  }

  // Rótulo
  const m2 = derivados.reduce((s, a) => s + a.m2, 0);
  const grado = gradoPorSuperficie(m2).nombre;
  const ry = H - MARGEN - ROTULO_H;
  const fecha = ahora.toLocaleDateString('es-AR');
  out.push(`<rect x="${MARGEN}" y="${ry}" width="${W - 2 * MARGEN}" height="${ROTULO_H}" fill="none" stroke="#000" stroke-width="0.5"/>`);
  const col = (x, titulo, valor, size = 4) => {
    out.push(`<text x="${x}" y="${ry + 6}" font-size="2.2" fill="#555">${esc(titulo)}</text>`);
    out.push(`<text x="${x}" y="${ry + 14}" font-size="${size}" font-weight="bold" fill="#000">${esc(valor)}</text>`);
  };
  const cw = (W - 2 * MARGEN) / 4;
  col(MARGEN + 3, 'PROYECTO', p.nombre || 'Sin nombre', 5);
  col(MARGEN + cw * 1.6, 'FECHA', fecha);
  col(MARGEN + cw * 2.2, 'SUPERFICIE', `${m2.toFixed(2).replace('.', ',')} m²  (grado ${grado})`);
  col(MARGEN + cw * 3.4, 'ESCALA', `1:${escala}`, 5);
  out.push(`<text x="${MARGEN + 3}" y="${ry + 22}" font-size="2" fill="#555">Cotas en cm. Plano de aprendizaje: no reemplaza el proyecto de un instalador matriculado (AEA 90364).</text>`);
  // Barra de escala gráfica de 1 m
  out.push(`<line x1="${W - MARGEN - 3 - 100 * k}" y1="${ry + 22}" x2="${W - MARGEN - 3}" y2="${ry + 22}" stroke="#000" stroke-width="0.6"/>`);
  out.push(`<text x="${W - MARGEN - 3}" y="${ry + 20}" font-size="2" text-anchor="end" fill="#000">1 m</text>`);

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm" font-family="Arial, Helvetica, sans-serif">${out.join('')}</svg>`;
  return { svg, orient: aj.orient, entra: aj.entra };
}

/** Segunda página: cuadro de cargas. Con ed = true las térmicas, secciones y fases son editables. */
export function htmlCuadroCargas(cuadro, ed = false, caidas = null) {
  const celdaCaida = (f) => {
    const c = caidas.circuitos[f.id];
    if (!c) return '<td>—</td>';
    const mal = c.total > MAX_PCT;
    return `<td class="${mal ? 'mal' : ''}">${mal ? '⚠ ' : ''}${c.total.toFixed(2).replace('.', ',')} %<br><small>${c.metros.toFixed(1).replace('.', ',')} m${c.sinRecorrido ? ' · incompleto' : ''}</small></td>`;
  };
  const r = (v, d = 1) => v.toFixed(d).replace('.', ',');
  const tri = cuadro.trifasico;
  const opt = (v, sel, txt) => `<option value="${v}"${String(v) === String(sel) ? ' selected' : ''}>${txt}</option>`;
  const celdaProt = (f) => ed
    ? `<select data-k="prot" data-id="${f.id}" class="${f.subdimensionada || f.superaMax ? 'mal' : ''}">${opt('', f.manualProt ? f.proteccion : '', `Auto (${f.protAuto} A)`)}${PROTECCIONES.map((x) => opt(x, f.manualProt ? f.proteccion : '', x + ' A')).join('')}</select>`
    : `${f.proteccion} A${f.manualProt ? '*' : ''}`;
  const celdaSec = (f) => ed
    ? `<select data-k="sec" data-id="${f.id}" class="${f.secInsuficiente ? 'mal' : ''}">${opt('', f.manualSec ? f.seccion : '', `Auto (${f.secAuto} mm²)`)}${SECCIONES.map((x) => opt(x.mm2, f.manualSec ? f.seccion : '', x.mm2 + ' mm²')).join('')}</select>`
    : `${f.seccion} mm²${f.manualSec ? '*' : ''}`;
  const celdaFase = (f) => ed
    ? `<select data-k="fase" data-id="${f.id}">${opt('', f.faseManual ? f.fase : '', `Auto (${f.fase})`)}${['R', 'S', 'T'].map((x) => opt(x, f.faseManual ? f.fase : '', x)).join('')}</select>`
    : `${f.fase}${f.faseManual ? '*' : ''}`;
  const filas = cuadro.filas.map((f) =>
    `<tr><td>${esc(f.nombre)}</td><td>${f.tipo}</td><td>${f.bocas}</td><td>${Math.round(f.va)}</td><td>${r(f.corriente)}</td>${caidas ? celdaCaida(f) : ''}${tri ? `<td>${celdaFase(f)}</td>` : ''}<td>${celdaProt(f)}</td><td>${celdaSec(f)}</td><td>${Math.round(f.uso)} %</td></tr>`).join('');
  const selGeneral = ed
    ? `<select data-cfg="general">${opt('', cuadro.generalManual ? cuadro.general : '', `Auto (${cuadro.generalAuto} A)`)}${PROTECCIONES.map((x) => opt(x, cuadro.generalManual ? cuadro.general : '', x + ' A')).join('')}</select>`
    : `${cuadro.general} A${cuadro.generalManual ? '*' : ''}`;
  const selDif = ed
    ? `<select data-cfg="diferencial">${opt('', cuadro.diferencialManual ? cuadro.diferencial : '', `Auto (${cuadro.diferencialAuto} A)`)}${DIFERENCIALES.map((x) => opt(x, cuadro.diferencialManual ? cuadro.diferencial : '', x + ' A')).join('')}</select>`
    : `${cuadro.diferencial} A${cuadro.diferencialManual ? '*' : ''}`;
  const sistema = tri ? `Trifásica ${cuadro.config.tensionTri}/${cuadro.config.tensionMono} V (3F+N)` : `Monofásica ${cuadro.config.tensionMono} V`;
  const resumen = `Demanda aprox. (simultaneidad ${r(cuadro.coef, 2)}${cuadro.config.simultaneidad != null ? '*' : ''}): ${Math.round(cuadro.demandaVA)} VA — ${r(cuadro.corrienteTotal)} A${tri ? ' (fase más cargada)' : ''}`;
  const colsFoot = tri ? 5 : 4;
  const faseTabla = tri && cuadro.fases
    ? `<table class="cc cc-fases"><thead><tr><th>Fase</th><th>Potencia (VA)</th><th>Corriente (A)</th></tr></thead><tbody>${cuadro.fases.map((f) => `<tr><td>${f.id}</td><td>${Math.round(f.va)}</td><td>${r(f.corriente)}</td></tr>`).join('')}</tbody><tfoot><tr><td colspan="3">Desequilibrio entre fases: ${r(cuadro.desequilibrio, 0)} % — con carga equilibrada: ${r(cuadro.corrienteEquilibrada)} A por fase (${cuadro.config.tensionTri} V)</td></tr></tfoot></table>`
    : '';
  return `<p class="cc-sis"><b>Instalación:</b> ${sistema}</p><table class="cc"><thead><tr><th>Circuito</th><th>Tipo</th><th>Bocas</th><th>Potencia (VA)</th><th>Corriente (A)</th>${caidas ? '<th>Caída (ΔU)</th>' : ''}${tri ? '<th>Fase</th>' : ''}<th>Térmica</th><th>Sección</th><th>% uso</th></tr></thead><tbody>${filas}</tbody>
  <tfoot><tr><td colspan="2">Total</td><td>${cuadro.totalBocas}</td><td>${Math.round(cuadro.totalVA)}</td><td colspan="${colsFoot + (caidas ? 1 : 0)}">${resumen}</td></tr>
  <tr><td colspan="${(tri ? 9 : 8) + (caidas ? 1 : 0)}">Interruptor general ${tri ? 'tetrapolar ' : ''}${selGeneral} — Diferencial ${selDif} / ${cuadro.config.difMA || 30} mA${cuadro.difPrin ? ` — Diferencial en el tablero principal ${cuadro.difPrin.a} A / ${cuadro.difPrin.mA} mA ${TIPOS_DIF[cuadro.difPrin.tipo]}` : ''}</td></tr></tfoot></table>${faseTabla}${caidas ? `<p class="cc-nota">Caída de tensión hasta la boca más alejada, con el recorrido del plano (cobre, ${RHO_CU.toString().replace('.', ',')} Ω·mm²/m). ${caidas.seccional ? `Incluye el seccional: ${caidas.seccional.pct.toFixed(2).replace('.', ',')} % en ${caidas.seccional.metros.toFixed(1).replace('.', ',')} m${caidas.seccional.pct > MAX_SECCIONAL_PCT ? ` (⚠ se recomienda no más de ${MAX_SECCIONAL_PCT} %)` : ''}. ` : ''}Máximo ${MAX_PCT} % (AEA 90364-7-770, 770.15.6).</p>` : ''}${ed ? '' : '<p class="cc-nota">* valor elegido manualmente</p>'}`;
}
