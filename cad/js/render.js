// Dibujo en Canvas 2D y pruebas de impacto (hit-testing).
import { canos, canosConectores, dirMuro, tramosMuro, primitivasAbertura, simbolo, cotaMuro, geometriaCota, puntoEnMuro, ESPESOR, intervaloAbertura, puntosCurvaCano, numerosDePuntos, posicionNumero, posicionNumeroLlave } from './plano.js';
import { primitivasMueble } from './muebles.js';
import { projectOnSegment, pointInPolygon } from './geometry.js';
import { nombreAmbiente } from './rules.js';

export const TEMA = {
  fondo: '#14171c', grilla: '#1f252d', grillaMayor: '#2b333d', muro: '#d7dde4', cota: '#7fd0ff',
  puerta: '#ffd400', ventana: '#7fd0ff', texto: '#e7edf3', sel: '#ffd400', preview: '#ffd400',
  ambiente: 'rgba(255,212,0,0.05)', resalte: 'rgba(255,212,0,0.28)',
  mueble: '#9fb0c0', muebleSel: '#ffd400',
};

export function aPantalla(v, x, y) { return { x: (x - v.x) * v.z, y: (y - v.y) * v.z }; }
export function aMundo(v, sx, sy) { return { x: sx / v.z + v.x, y: sy / v.z + v.y }; }

function prim(ctx, pr, esc, tx = 0, ty = 0) {
  if (pr.t === 'line') { 
    ctx.moveTo((pr.x1) * esc + tx, pr.y1 * esc + ty); 
    ctx.lineTo(pr.x2 * esc + tx, pr.y2 * esc + ty); 
  }
  else if (pr.t === 'circle') { 
    ctx.moveTo(pr.x * esc + tx + pr.r * esc, pr.y * esc + ty); 
    ctx.arc(pr.x * esc + tx, pr.y * esc + ty, pr.r * esc, 0, Math.PI * 2); 
  }
  else if (pr.t === 'poly') { 
    ctx.moveTo(pr.pts[0][0] * esc + tx, pr.pts[0][1] * esc + ty); 
    for (const [x, y] of pr.pts.slice(1)) ctx.lineTo(x * esc + tx, y * esc + ty); 
    ctx.closePath(); 
  }
  else if (pr.t === 'arc') { 
    ctx.moveTo(pr.cx * esc + tx + Math.cos(pr.a0) * pr.r * esc, pr.cy * esc + ty + Math.sin(pr.a0) * pr.r * esc); 
    ctx.arc(pr.cx * esc + tx, pr.cy * esc + ty, pr.r * esc, pr.a0, pr.a0 + pr.delta, pr.delta < 0); 
  }
}

export function dibujar(ctx, W, H, e) {
  const { p, derivados, v } = e;
  const cap = p.capas || {};
  ctx.save();
  ctx.fillStyle = TEMA.fondo;
  ctx.fillRect(0, 0, W, H);

  // Grilla
  let paso = p.paso || 10;
  while (paso * v.z < 9) paso *= 5;
  const mayor = 100;
  const x0 = Math.floor(v.x / paso) * paso, x1 = v.x + W / v.z;
  const y0 = Math.floor(v.y / paso) * paso, y1 = v.y + H / v.z;
  ctx.lineWidth = 1;
  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath();
    ctx.strokeStyle = pass ? TEMA.grillaMayor : TEMA.grilla;
    for (let x = x0; x <= x1; x += paso) {
      const isM = Math.abs(x % mayor) < 1e-6;
      if ((pass === 1) !== isM) continue;
      const sx = Math.round((x - v.x) * v.z) + 0.5;
      ctx.moveTo(sx, 0); ctx.lineTo(sx, H);
    }
    for (let y = y0; y <= y1; y += paso) {
      const isM = Math.abs(y % mayor) < 1e-6;
      if ((pass === 1) !== isM) continue;
      const sy = Math.round((y - v.y) * v.z) + 0.5;
      ctx.moveTo(0, sy); ctx.lineTo(W, sy);
    }
    ctx.stroke();
  }

  ctx.translate(-v.x * v.z, -v.y * v.z);
  ctx.scale(v.z, v.z);

  // Ambientes
  if (cap.ambientes !== false) {
    for (const a of derivados) {
      ctx.beginPath();
      a.poly.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
      ctx.closePath();
      ctx.fillStyle = e.resalte === a.id ? TEMA.resalte : TEMA.ambiente;
      ctx.fill();
    }
  }

  // Muebles (debajo de muros y símbolos eléctricos)
  if (cap.muebles) {
    for (const mu of p.muebles || []) {
      const sel = e.sel && e.sel.tipo === 'mueble' && e.sel.id === mu.id;
      ctx.save();
      ctx.translate(mu.x, mu.y);
      ctx.rotate(((mu.rot || 0) * Math.PI) / 180);
      ctx.strokeStyle = sel ? TEMA.muebleSel : TEMA.mueble;
      ctx.lineWidth = (sel ? 2.2 : 1.2) / v.z;
      ctx.setLineDash([]);
      ctx.beginPath();
      for (const pr of primitivasMueble(mu.tipo, mu.ancho, mu.alto)) prim(ctx, pr, 1);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Muros
  if (cap.muros !== false) {
    const selMuro = e.sel && e.sel.tipo === 'muro' ? e.sel.id : null;
    for (const m of p.muros) {
      const esp = m.esp || ESPESOR;
      const L = dirMuro(m).L;
      const tramos = tramosMuro(m, p.aberturas);
      if (selMuro === m.id) {
        ctx.strokeStyle = TEMA.sel; ctx.lineWidth = esp + 8 / v.z; ctx.lineCap = 'butt';
        ctx.beginPath();
        for (const [s0, s1] of tramos) { const a = puntoEnMuro(m, s0), b = puntoEnMuro(m, s1); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
        ctx.stroke();
      }
      ctx.strokeStyle = TEMA.muro; ctx.lineWidth = Math.max(esp, 3 / v.z); ctx.lineCap = 'butt';
      ctx.beginPath();
      for (const [s0, s1] of tramos) {
        const a = puntoEnMuro(m, s0 - (s0 <= 0.01 ? esp / 2 : 0)), b = puntoEnMuro(m, s1 + (s1 >= L - 0.01 ? esp / 2 : 0));
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();
    }
  }

  // Aberturas
  if (cap.muros !== false) {
    for (const o of p.aberturas) {
      const m = p.muros.find((q) => q.id === o.muro);
      if (!m) continue;
      const sel = e.sel && e.sel.tipo === 'abertura' && e.sel.id === o.id;
      ctx.strokeStyle = sel ? '#fff' : o.tipo === 'ventana' ? TEMA.ventana : TEMA.puerta;
      ctx.lineWidth = (sel ? 2.5 : 1.5) / v.z;
      ctx.beginPath();
      for (const pr of primitivasAbertura(m, o)) prim(ctx, pr, 1);
      ctx.stroke();
    }
  }

  // Cotas
  // Cotas libres (entre los puntos que el usuario eligió)
  if (cap.cotas !== false) {
    const fs = 11 / v.z;
    for (const c of p.cotas || []) {
      const g = geometriaCota(c);
      const sel = e.sel && e.sel.tipo === 'cota' && e.sel.id === c.id;
      ctx.save();
      ctx.strokeStyle = sel ? '#ffd400' : TEMA.cota; ctx.fillStyle = sel ? '#ffd400' : TEMA.cota; ctx.lineWidth = (sel ? 2.4 : 1.3) / v.z; ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(g.A.x, g.A.y); ctx.lineTo(g.B.x, g.B.y);
      for (const r of g.refs) { ctx.moveTo(r.x1, r.y1); ctx.lineTo(r.x2, r.y2); }
      for (const m of g.marcas) { ctx.moveTo(m.x1, m.y1); ctx.lineTo(m.x2, m.y2); }
      ctx.stroke();
      ctx.font = `${fs}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(g.texto).width;
      ctx.translate(g.mid.x + g.n.x * g.sg * (7 + 3 / v.z), g.mid.y + g.n.y * g.sg * (7 + 3 / v.z));
      if (p.ajustes?.textoRecto !== false) {
        const k = Math.max(0, Math.abs(g.n.x) * w / 2 + Math.abs(g.n.y) * fs / 2 - fs / 2);
        ctx.translate(g.n.x * g.sg * k * 0, g.n.y * g.sg * k * 0);
      } else ctx.rotate(g.ang);
      ctx.fillText(g.texto, 0, 0);
      ctx.restore();
    }
    // Cota en curso: primer punto elegido y línea hasta el cursor
    if (e.cotaIni && e.cursor) {
      const L = Math.hypot(e.cursor.x - e.cotaIni.x, e.cursor.y - e.cotaIni.y);
      ctx.save(); ctx.strokeStyle = TEMA.preview; ctx.fillStyle = TEMA.preview; ctx.lineWidth = 1.8 / v.z; ctx.setLineDash([6 / v.z, 4 / v.z]);
      ctx.beginPath(); ctx.moveTo(e.cotaIni.x, e.cotaIni.y); ctx.lineTo(e.cursor.x, e.cursor.y); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(e.cotaIni.x, e.cotaIni.y, 4 / v.z, 0, Math.PI * 2); ctx.fill();
      ctx.font = `bold ${13 / v.z}px system-ui, sans-serif`; ctx.textAlign = 'center';
      ctx.fillText(`${Math.round(L)} cm`, (e.cotaIni.x + e.cursor.x) / 2, (e.cotaIni.y + e.cursor.y) / 2 - 12 / v.z);
      ctx.restore();
    }
  }
  if (cap.cotas !== false) {
    const fs = 11 / v.z;
    ctx.font = `${fs}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const m of p.muros) {
      if (dirMuro(m).L * v.z < 34) continue;
      const c = cotaMuro(m, (m.esp || ESPESOR) / 2 + 9 / v.z + 6);
      let ang = c.angulo;
      if (ang > Math.PI / 2 || ang < -Math.PI / 2) ang += Math.PI;
      let cx = c.x, cy = c.y;
      if (p.ajustes?.textoRecto !== false) {
        // Textos siempre horizontales: se corren del muro lo necesario para no pisarlo.
        ang = 0;
        const mx = (m.x1 + m.x2) / 2, my = (m.y1 + m.y2) / 2, dl = Math.hypot(c.x - mx, c.y - my) || 1;
        const nx = (c.x - mx) / dl, ny = (c.y - my) / dl;
        const k = Math.max(0, Math.abs(nx) * ctx.measureText(c.texto).width / 2 + Math.abs(ny) * fs / 2 - fs / 2);
        cx += nx * k; cy += ny * k;
      }
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(ang);
      ctx.fillStyle = TEMA.cota;
      ctx.fillText(c.texto, 0, 0);
      ctx.restore();
    }
  }

  // Puntos eléctricos
  const esc = Math.max(1, 1.4 / v.z);
  // Canos de cada circuito
  if (cap.canos !== false) {
    ctx.save();
    ctx.lineWidth = 2.2 / v.z; ctx.lineJoin = 'round'; ctx.setLineDash([9 / v.z, 4 / v.z]);
    for (const k of canosConectores(p, derivados)) {
      ctx.strokeStyle = k.color; ctx.globalAlpha = 0.9; ctx.beginPath();
      for (const tr of k.tramos) { ctx.moveTo(tr[0].x, tr[0].y); for (let i = 1; i < tr.length; i++) ctx.lineTo(tr[i].x, tr[i].y); }
      ctx.stroke();
      const sl = e.sel && (e.sel.tipo === 'tramo' || e.sel.tipo === 'caneria') ? k.claves.indexOf(e.sel.id) : -1;
      if (sl >= 0) {
        const tr = k.tramos[sl];
        ctx.save(); ctx.setLineDash([]); ctx.strokeStyle = TEMA.sel; ctx.globalAlpha = 0.5; ctx.lineWidth = 7 / v.z;
        ctx.beginPath(); ctx.moveTo(tr[0].x, tr[0].y); for (let i = 1; i < tr.length; i++) ctx.lineTo(tr[i].x, tr[i].y); ctx.stroke(); ctx.restore();
      }
    }
    ctx.restore();
    if (e.sel && (e.sel.tipo === 'tramo' || e.sel.tipo === 'caneria')) {
      const pts = puntosCurvaCano(p, derivados, e.sel.id);
      if (pts) {
        ctx.save(); ctx.setLineDash([]); ctx.lineWidth = 2 / v.z;
        pts.forEach((mp, i) => {
          ctx.fillStyle = mp.definido ? TEMA.sel : '#ffffff'; ctx.strokeStyle = '#0d1117';
          ctx.beginPath(); ctx.arc(mp.x, mp.y, 7 / v.z, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.beginPath(); ctx.arc(mp.x, mp.y, 2.4 / v.z, 0, Math.PI * 2); ctx.fillStyle = '#0d1117'; ctx.fill();
          ctx.font = `bold ${9 / v.z}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.lineWidth = 3 / v.z; ctx.strokeStyle = '#0d1117'; ctx.fillStyle = '#ffffff';
          ctx.strokeText(String(i + 1), mp.x, mp.y - 12 / v.z); ctx.fillText(String(i + 1), mp.x, mp.y - 12 / v.z); ctx.lineWidth = 2 / v.z;
        });
        ctx.restore();
      }
    }
    if (v.z >= 0.25) {
      ctx.save(); ctx.font = `600 ${11 / v.z}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      for (const k of canos(p, derivados)) {
        for (const e of k.etiquetas || []) {
        const d = 7.5 / v.z;
        for (const [txt, sg] of [[e.cables, 1], [e.cano, -1]]) {
          let dd = d, rot = e.ang;
          if (p.ajustes?.textoRecto !== false) {
            rot = 0;
            const fz = 11 / v.z;
            dd += Math.max(0, Math.abs(e.up.x) * ctx.measureText(txt).width / 2 + Math.abs(e.up.y) * fz / 2 - fz / 2);
          }
          ctx.save(); ctx.translate(e.x + e.up.x * dd * sg, e.y + e.up.y * dd * sg); ctx.rotate(rot);
          ctx.lineWidth = 3 / v.z; ctx.strokeStyle = '#0d1117'; ctx.strokeText(txt, 0, 0);
          ctx.fillStyle = k.color; ctx.fillText(txt, 0, 0); ctx.restore();
        }
        }
      }
      ctx.restore();
    }
  }
  if (cap.electrico !== false) {
    const tabs = [...(p.tablero ? [['tablero', p.tablero]] : []), ...(p.seccionales || []).map((s) => ['seccional', s])];
    for (const [tp, t] of tabs) {
      ctx.strokeStyle = '#ffd400'; ctx.fillStyle = '#ffd400'; ctx.lineWidth = 2 / v.z;
      const sy = simbolo(tp, t.rot);
      ctx.beginPath();
      for (const pr of sy) prim(ctx, pr, esc, t.x, t.y);
      ctx.stroke();
      ctx.beginPath();
      for (const pr of sy) if (pr.t === 'poly') prim(ctx, pr, esc, t.x, t.y);
      ctx.fill();
    }
    for (const q of p.puntos) {
      const c = p.circuitos.find((k) => k.id === q.circuito);
      const color = c ? c.color : '#ff3d3d';
      const sel = e.sel && e.sel.tipo === 'punto' && e.sel.id === q.id;
      if (sel) {
        ctx.beginPath(); ctx.arc(q.x, q.y, 20 * esc, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,212,0,0.25)'; ctx.fill();
      }
      ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2 / v.z;
      ctx.beginPath();
      for (const pr of simbolo(q.tipo, q.rot)) if (pr.t !== 'text') prim(ctx, pr, esc, q.x, q.y);
      ctx.stroke();
      for (const pr of simbolo(q.tipo, q.rot)) if (pr.t === 'poly') { ctx.beginPath(); prim(ctx, pr, esc, q.x, q.y); ctx.fill(); }
      if (q.tipo === 'interruptor' || q.tipo === 'combinacion') {
        // Punto de unión (caja) de la llave: es donde se conecta el caño, igual que el centro de una boca.
        ctx.beginPath(); ctx.arc(q.x, q.y, 5 * esc, 0, Math.PI * 2); ctx.fill();
        ctx.lineWidth = 1.6 / v.z; ctx.beginPath(); ctx.arc(q.x, q.y, 8 * esc, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 2 / v.z;
      }

      if (q.tipo === 'cargaunica' || q.tipo === 'cargaespecifica') {
        ctx.font = `bold ${5.5 * esc}px system-ui, sans-serif`; ctx.fillText(q.tipo === 'cargaunica' ? 'ACU' : 'OCE', q.x, q.y + 17 * esc);
        ctx.font = `${11 / v.z}px system-ui, sans-serif`;
      }
      if (q.tipo === 'aire' || q.tipo === 'cocina') {
        ctx.font = `bold ${5.5 * esc}px system-ui, sans-serif`; ctx.fillText(q.tipo === 'aire' ? 'AA' : 'CO', q.x, q.y + 13 * esc);
        ctx.font = `${11 / v.z}px system-ui, sans-serif`;
      }
    }
  }

  // Números chicos: la llave y las luces que enciende llevan el mismo
  if (cap.electrico !== false && p.ajustes?.numeros !== false) {
    const nums = numerosDePuntos(p, derivados);
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.setLineDash([]);
    for (const q of p.puntos) {
      const n = nums.get(q.id);
      if (!n) continue;
      const c = p.circuitos.find((k) => k.id === q.circuito);
      const o = posicionNumeroLlave(p, q), bx = q.x + o.dx * esc, by = q.y + o.dy * esc, r = 6.5 * esc + (n.length > 1 ? 2.5 * esc * (n.length - 1) : 0);
      ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fillStyle = c ? c.color : '#ff3d3d'; ctx.fill(); ctx.lineWidth = 1.2 / v.z; ctx.strokeStyle = '#0d1117'; ctx.stroke();
      ctx.fillStyle = '#0d1117'; ctx.font = `700 ${8.5 * esc}px system-ui, sans-serif`; ctx.fillText(n, bx, by + 0.5 * esc);
    }
    ctx.restore();
  }

  // Rótulos de ambientes
  if (cap.ambientes !== false) {
    for (const a of derivados) {
      const nombre = a.nombre || (a.tipo ? nombreAmbiente(a.tipo) : 'Sin clasificar');
      const tam = 13 / v.z;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `600 ${tam}px system-ui, sans-serif`;
      ctx.fillStyle = a.tipo ? TEMA.texto : '#ff9d4d';
      ctx.fillText(nombre, a.anchor.x, a.anchor.y - tam * 1.6);
      ctx.font = `${tam * 0.85}px system-ui, sans-serif`;
      ctx.fillStyle = '#9fb0c0';
      ctx.fillText(`${a.m2.toFixed(2).replace('.', ',')} m²`, a.anchor.x, a.anchor.y - tam * 0.5);
      ctx.fillText(`perím. ${(a.perimetro / 100).toFixed(2).replace('.', ',')} m`, a.anchor.x, a.anchor.y + tam * 0.7);
    }
  }

  // Vista previa de muro
  if (e.preview) {
    const { a, b } = e.preview;
    ctx.strokeStyle = TEMA.preview; ctx.lineWidth = 2 / v.z; ctx.setLineDash([6 / v.z, 4 / v.z]);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.setLineDash([]);
    const L = Math.hypot(b.x - a.x, b.y - a.y);
    ctx.fillStyle = TEMA.preview; ctx.font = `bold ${13 / v.z}px system-ui, sans-serif`;
    ctx.fillText(`${Math.round(L)} cm`, (a.x + b.x) / 2, (a.y + b.y) / 2 - 14 / v.z);
    ctx.beginPath(); ctx.arc(a.x, a.y, 5 / v.z, 0, Math.PI * 2); ctx.fill();
  }
  if (e.canoTrazo && e.canoTrazo.length) {
    const pts = e.cursor ? [...e.canoTrazo, e.cursor] : e.canoTrazo;
    ctx.strokeStyle = TEMA.preview; ctx.lineWidth = 2.5 / v.z; ctx.setLineDash([6 / v.z, 4 / v.z]);
    ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (const q of pts.slice(1)) ctx.lineTo(q.x, q.y); ctx.stroke();
    ctx.setLineDash([]); ctx.fillStyle = TEMA.preview;
    for (const q of e.canoTrazo) { ctx.beginPath(); ctx.arc(q.x, q.y, 4 / v.z, 0, Math.PI * 2); ctx.fill(); }
  }
  // Con la herramienta de caño se resaltan los puntos de unión disponibles (bocas, llaves, tomas).
  if (e.canoTrazo && e.cursor) {
    ctx.save(); ctx.setLineDash([]); ctx.lineWidth = 1.5 / v.z; ctx.strokeStyle = TEMA.preview;
    for (const q of p.puntos) { ctx.beginPath(); ctx.arc(q.x, q.y, 11 / v.z, 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
  }
  // Lugares donde se pisan dos caños (revisión previa al 3D)
  (e.choques || []).forEach((c, i) => {
    const r = Math.max(20, 14 / v.z);
    ctx.save(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,59,48,0.22)'; ctx.strokeStyle = '#ff3b30'; ctx.lineWidth = 3 / v.z;
    ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ff3b30'; ctx.font = `700 ${14 / v.z}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillText(String(i + 1), c.x, c.y - r - 2 / v.z);
    ctx.restore();
  });
  // Cursor con snap
  if (e.cursor) {
    const sobrePunto = e.canoTrazo && p.puntos.some((q) => Math.hypot(q.x - e.cursor.x, q.y - e.cursor.y) < 0.5);
    ctx.strokeStyle = sobrePunto ? '#ffd400' : TEMA.preview; ctx.lineWidth = (sobrePunto ? 3 : 1.5) / v.z;
    ctx.beginPath(); ctx.arc(e.cursor.x, e.cursor.y, (sobrePunto ? 14 : 6) / v.z, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

/**
 * Elemento bajo (wx,wy). tol en cm.
 * Prioridad: tableros, puntos, caños manuales, tramos automáticos (si !sinTramos),
 * muebles (si capa activa), aberturas, muros, ambiente.
 */
export function elementoEn(p, derivados, wx, wy, tol, sinTramos) {
  const cap = p.capas || {};
  const ver = (k) => cap[k] !== false;
  if (p.tablero && ver('electrico') && Math.hypot(p.tablero.x - wx, p.tablero.y - wy) <= 14 + tol) return { tipo: 'tablero', id: 'tablero' };
  for (const s of ver('electrico') ? p.seccionales || [] : []) if (Math.hypot(s.x - wx, s.y - wy) <= 14 + tol) return { tipo: 'seccional', id: s.id };
  const P = { x: wx, y: wy };
  let mejor = null;
  for (const q of ver('electrico') ? p.puntos : []) {
    const d = Math.hypot(q.x - wx, q.y - wy);
    if (d <= Math.max(tol, 14) && (!mejor || d < mejor.d)) mejor = { tipo: 'punto', id: q.id, d };
  }
  if (mejor) {
    // Llaves en el mismo punto: se elige la palanca hacia la que se tocó (palanca base a −45°, más su giro).
    const base = p.puntos.find((q) => q.id === mejor.id);
    const grupo = base ? p.puntos.filter((q) => q.tipo === base.tipo && Math.hypot(q.x - base.x, q.y - base.y) < 1) : [];
    if (grupo.length > 1 && Math.hypot(base.x - wx, base.y - wy) > 6) {
      const ang = Math.atan2(wy - base.y, wx - base.x);
      const dif = (q) => { const d = Math.abs((((ang - (-Math.PI / 4 + ((q.rot || 0) * Math.PI) / 180)) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) - Math.PI); return d; };
      const m = grupo.reduce((a, b) => (dif(b) < dif(a) ? b : a), grupo[0]);
      return { tipo: 'punto', id: m.id, d: mejor.d };
    }
    return mejor;
  }
  for (const c of ver('cotas') ? p.cotas || [] : []) {
    const g = geometriaCota(c), pr = projectOnSegment(P, g.A, g.B);
    if (pr.d <= Math.max(tol, 6) && (!mejor || pr.d < mejor.d)) mejor = { tipo: 'cota', id: c.id, d: pr.d };
  }
  if (mejor) return mejor;
  for (const m of ver('canos') ? p.canerias || [] : []) {
    for (let i = 1; i < m.pts.length; i++) {
      const pr = projectOnSegment(P, m.pts[i - 1], m.pts[i]);
      if (pr.d <= Math.max(tol, 6) && (!mejor || pr.d < mejor.d)) mejor = { tipo: 'caneria', id: m.id, d: pr.d };
    }
  }
  if (mejor) return mejor;
  if (!sinTramos && ver('canos')) {
    for (const k of canos(p, derivados)) {
      k.tramos.forEach((tr, ti) => {
        const id = k.claves[ti];
        if (!id || (p.canerias || []).some((m) => m.id === id)) return;
        for (let i = 1; i < tr.length; i++) {
          const pr = projectOnSegment(P, tr[i - 1], tr[i]);
          if (pr.d <= Math.max(tol * 0.6, 5) && (!mejor || pr.d < mejor.d)) mejor = { tipo: 'tramo', id, d: pr.d, circuito: k.circuito };
        }
      });
    }
    if (mejor) return mejor;
  }
  // Muebles: solo si la capa está visible.
  if (p.capas && p.capas.muebles) {
    for (const mu of p.muebles || []) {
      const ang = -((mu.rot || 0) * Math.PI) / 180;
      const dx = wx - mu.x, dy = wy - mu.y;
      const lx = dx * Math.cos(ang) - dy * Math.sin(ang);
      const ly = dx * Math.sin(ang) + dy * Math.cos(ang);
      if (Math.abs(lx) <= mu.ancho / 2 + tol && Math.abs(ly) <= mu.alto / 2 + tol) {
        const d = Math.max(Math.abs(lx) - mu.ancho / 2, Math.abs(ly) - mu.alto / 2);
        if (!mejor || d < mejor.d) mejor = { tipo: 'mueble', id: mu.id, d };
      }
    }
    if (mejor) return mejor;
  }
  for (const o of ver('muros') ? p.aberturas : []) {
    const m = p.muros.find((r) => r.id === o.muro);
    if (!m) continue;
    const [s0, s1] = intervaloAbertura(m, o);
    const pr = projectOnSegment(P, puntoEnMuro(m, s0), puntoEnMuro(m, s1));
    if (pr.d <= Math.max(tol, (m.esp || ESPESOR) / 2 + 4) && (!mejor || pr.d < mejor.d)) mejor = { tipo: 'abertura', id: o.id, d: pr.d };
  }
  if (mejor) return mejor;
  for (const m of ver('muros') ? p.muros : []) {
    const pr = projectOnSegment(P, { x: m.x1, y: m.y1 }, { x: m.x2, y: m.y2 });
    if (pr.d <= Math.max(tol, (m.esp || ESPESOR) / 2) && (!mejor || pr.d < mejor.d)) mejor = { tipo: 'muro', id: m.id, d: pr.d, t: pr.t };
  }
  if (mejor) return mejor;
  for (const a of derivados) if (pointInPolygon(P, a.poly)) return { tipo: 'ambiente', id: a.id, d: 0 };
  return null;
}