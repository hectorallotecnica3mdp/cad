// import-cad.js — arma un estado del simulador a partir de un proyecto del CAD
// (https://hectorallotecnica3mdp.github.io/cad-electrico-domiciliario/).
//
// Formato de entrada (descriptor v1):
//   { v: 1, nombre: "Casa", circuitos: [
//       { id, nombre, tipo: "IUG"|"TUG"|"TUE", proteccion: 16,
//         puntos: [{ id, tipo: "luz"|"aplique"|"ventilador"|"ventiladorluz"|"extractor"|"interruptor"|"combinacion"|"toma1"|"toma2"|"aire"|"cocina", x, y, nombre?, num?, ambiente? }] } ] }
// Descriptor v2 (opcional): { v: 2, sistema: "mono"|"tri", general: 40, diferencial: 63,
//   circuitos: [{ ..., fase: "R"|"S"|"T" }] }. Con sistema "tri" se arma un tablero trifásico:
//   alimentación 3F+N, medidor trifásico, interruptor principal, general y diferencial tetrapolares, y cada
//   termomagnética bipolar toma su fase (R, S o T) del diferencial.
// Se transporta por URL como  #cad=<JSON en base64url>.
import { createInitialState, loadDefaults } from "./simulator.js?v=16";

const BASE_IDS = new Set(["source", "meter", "principal", "main", "differential"]);
const SWITCH_TYPES = new Set(["interruptor", "combinacion"]);

const BREAKER_X0 = 460;
const BREAKER_STEP = 130;
const ROW_X0_MIN = 200;
const ROWS_Y0_BASE = 880;
const ROW_STEP = 340; // alto de una fila de riel DIN del tablero
const RAIL_MAX = 8; // protecciones por fila de riel
// Barra de PAT (bajo el tablero, a la izquierda) y jabalina: los PE de las tomas suben por el carril de tierra hasta la barra.
const PAT_Y = 440;
const WRAP_X = 1700; // ancho máximo de una fila antes de partirla en otra banda
const MIN_WIDTH = 1400;

export function encodeCad(descriptor) {
  const bytes = new TextEncoder().encode(JSON.stringify(descriptor));
  let bin = "";
  for (const byte of bytes) bin += String.fromCharCode(byte);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeCad(text) {
  const clean = String(text).replace(/-/g, "+").replace(/_/g, "/");
  const padded = clean + "=".repeat((4 - (clean.length % 4)) % 4);
  const bin = atob(padded);
  const bytes = Uint8Array.from(bin, (char) => char.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

export function readCadFromHash(hash) {
  const raw = String(hash || "").replace(/^#/, "");
  if (!raw) return null;
  const encoded = new URLSearchParams(raw).get("cad");
  if (!encoded) return null;
  try {
    const descriptor = decodeCad(encoded);
    return descriptor && Array.isArray(descriptor.circuitos) ? descriptor : null;
  } catch {
    return null;
  }
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
/** El número chico del CAD (mismo en la llave y en la luz que enciende) se agrega al nombre. */
const conNumero = (nombre, num) => (num ? `${nombre} ${num}` : nombre);
/** Con ambiente: «Llave Living-comedor 3» / «Living-comedor 3»; sin ambiente se mantiene el nombre genérico. */
const conAmbiente = (generico, amb, num, prefijo = "") => conNumero(amb ? `${prefijo}${amb}` : generico, num);

// ---- Base trifásica (alimentación 3F+N → medidor → principal 4P → general 4P → diferencial 4P) ----
const PHASE_IDS = ["R", "S", "T"];
export const POLE_X = [26, 78, 130, 182]; // R, S, T, N dentro de un módulo tetrapolar
const TRI = {
  source: { x: 30, y: 100 },
  meter: { x: 180, y: 50 },
  principal: { x: 500, y: 70 },
  main: { x: 190, y: 420 },
  differential: { x: 470, y: 420 },
  breakerX0: 730,
};
const SRC_Y = [26, 52, 78, 104]; // terminales de source3 (borde derecho, x = 100)
const METER_IN_X = [25, 55, 85, 115];
const METER_OUT_X = [145, 175, 205, 235];
const POLES = ["R", "S", "T", "N"];
const KIND_BY_POLE = ["phase", "phaseS", "phaseT", "neutral"]; // solo para colorear los cables de la maqueta
const poleName = (i, side, suffix = "") => (i < 3 ? `phase${POLES[i]}${side}` : `neutral${side}`) + suffix;

export function createTriBase(descriptor = {}) {
  const general = descriptor.general ? ` · ${descriptor.general} A` : "";
  const dif = descriptor.diferencial ? ` · ${descriptor.diferencial} A / 30 mA` : "";
  const devices = [
    { id: "source", type: "source3", name: "Alimentación 3F+N", x: TRI.source.x, y: TRI.source.y },
    { id: "meter", type: "meter3", name: "Medidor trifásico", x: TRI.meter.x, y: TRI.meter.y },
    { id: "principal", type: "breaker4", name: "Principal 4P", x: TRI.principal.x, y: TRI.principal.y, closed: true },
    { id: "main", type: "breaker4", name: `General 4P${general}`, x: TRI.main.x, y: TRI.main.y, closed: true },
    { id: "differential", type: "differential4", name: `Diferencial 4P${dif}`, x: TRI.differential.x, y: TRI.differential.y, closed: true },
  ];
  const wires = [];
  let n = 1;
  const add = (from, to, kind, via) => wires.push({ id: `wire-${n++}`, from, to, circuitId: "general", kind, via, curved: via.length > 0 });
  for (let i = 0; i < 4; i += 1) {
    const kind = KIND_BY_POLE[i];
    const sy = TRI.source.y + SRC_Y[i];
    const mx = TRI.meter.x + METER_IN_X[i];
    // alimentación → medidor
    add(`source:${i < 3 ? `phase${POLES[i]}` : "neutral"}`, `meter:${poleName(i, "In")}`, kind,
      [{ x: 170 - 10 * i, y: sy }, { x: 170 - 10 * i, y: 246 + 12 * i }, { x: mx, y: 246 + 12 * i }]);
    // medidor → principal
    const ox = TRI.meter.x + METER_OUT_X[i];
    const px = TRI.principal.x + POLE_X[i];
    add(`meter:${poleName(i, "Out")}`, `principal:${poleName(i, "In")}`, kind,
      [{ x: ox, y: 324 - 8 * i }, { x: 490 - 10 * i, y: 324 - 8 * i }, { x: 490 - 10 * i, y: 75 - 10 * i }, { x: px, y: 75 - 10 * i }]);
    // principal → general
    const mxn = TRI.main.x + POLE_X[i];
    add(`principal:${poleName(i, "Out")}`, `main:${poleName(i, "In")}`, kind,
      [{ x: px, y: 336 + 8 * i }, { x: 170 + 10 * i, y: 336 + 8 * i }, { x: 170 + 10 * i, y: 410 - 10 * i }, { x: mxn, y: 410 - 10 * i }]);
    // general → diferencial
    const dx = TRI.differential.x + POLE_X[i];
    add(`main:${poleName(i, "Out")}`, `differential:${poleName(i, "In")}`, kind,
      [{ x: mxn, y: 700 - 6 * i }, { x: 446 - 12 * i, y: 700 - 6 * i }, { x: 446 - 12 * i, y: 410 - 10 * i }, { x: dx, y: 410 - 10 * i }]);
  }
  return { devices, wires, nextWireId: n };
}

// Agrupa las llaves con la lámpara más cercana; las lámparas sin llave comparten
// el mando del grupo más próximo y, si no hay llaves, quedan siempre conectadas.
const esVent = (p) => p.tipo === "ventilador" || p.tipo === "ventiladorluz" || p.tipo === "extractor";

export function agruparIluminacion(puntos, avisos = []) {
  const lamps = puntos.filter((p) => p.tipo === "luz" || p.tipo === "aplique" || p.tipo === "ventilador" || p.tipo === "ventiladorluz" || p.tipo === "extractor");
  const switches = puntos.filter((p) => SWITCH_TYPES.has(p.tipo));
  if (!lamps.length) return switches.length ? [{ switches, lamps: [] }] : [];
  if (!switches.length) return [{ switches: [], lamps }];

  const byLamp = new Map();
  for (const sw of switches) {
    // Si el CAD indica qué luces comanda la llave (las de su habitación o con su mismo número), se usan esas;
    // si no (descriptores anteriores), se busca la lámpara más cercana.
    const indicadas = Array.isArray(sw.comanda) ? lamps.filter((l) => sw.comanda.includes(l.id)) : [];
    if (Array.isArray(sw.comanda) && !indicadas.length) {
      avisos.push("Una llave no comanda ninguna luz (no hay un centro o aplique de su circuito en su habitación): no se simuló.");
      continue;
    }
    const targets = indicadas.length ? indicadas : [lamps.reduce((best, l) => (dist(sw, l) < dist(sw, best) ? l : best), lamps[0])];
    const key = targets[0].id;
    if (!byLamp.has(key)) byLamp.set(key, { switches: [], lamps: [...targets] });
    byLamp.get(key).switches.push(sw);
  }
  const groups = [...byLamp.values()];
  if (!groups.length) return [{ switches: [], lamps }];
  const asignadas = new Set(groups.flatMap((g) => g.lamps.map((l) => l.id)));
  for (const lamp of lamps) {
    if (asignadas.has(lamp.id)) continue;
    const target = groups.reduce((best, g) => (dist(lamp, g.lamps[0]) < dist(lamp, best.lamps[0]) ? g : best), groups[0]);
    target.lamps.push(lamp);
  }
  groups.forEach((g) => {
    const combos = g.switches.filter((s) => s.tipo === "combinacion");
    const simples = g.switches.filter((s) => s.tipo === "interruptor");
    let chain;
    if (combos.length >= 2) {
      chain = combos;
      if (simples.length) avisos.push("Un grupo mezcla interruptor y combinación: se simuló solo la combinación.");
    } else {
      chain = [g.switches[0]];
      if (g.switches.length > 1) avisos.push("Varias llaves sobre la misma luz: se simuló una sola.");
    }
    g.switches = chain;
  });
  groups.sort((a, b) => a.lamps[0].x - b.lamps[0].x || a.lamps[0].y - b.lamps[0].y);
  return groups;
}

// Reemplaza los cables que salen juntos de un mismo borne por una cadena: borne → primera caja → segunda caja → …
// Eléctricamente es lo mismo, y en ningún borne quedan más de dos cables.
export function derivarEnCajas(wires, circuitos) {
  const porBorne = new Map();
  for (const w of wires) {
    if (!circuitos.has(w.circuitId) || (w.kind !== "phase" && w.kind !== "neutral")) continue;
    if (!porBorne.has(w.from)) porBorne.set(w.from, []);
    porBorne.get(w.from).push(w);
  }
  // Puntos por los que un cable llega a su caja: el que ya va por el carril horizontal, o ese y la bajada.
  const llegada = (via) => {
    const n = via.length;
    if (!n) return [];
    return n < 2 || via[n - 1].y === via[n - 2].y ? [via[n - 1]] : [via[n - 2], via[n - 1]];
  };
  for (const grupo of porBorne.values()) {
    if (grupo.length < 2) continue;
    const originales = grupo.map((w) => ({ to: w.to, via: w.via }));
    for (let i = 1; i < grupo.length; i += 1) {
      const antes = llegada(originales[i - 1].via), ahora = llegada(originales[i].via);
      let salto = [];
      if (antes.length && ahora.length && antes[0].y !== ahora[0].y) {
        const x = originales[i].via[1]?.x ?? antes[0].x; // otra fila: baja por el carril del circuito
        salto = [{ x, y: antes[0].y }, { x, y: ahora[0].y }];
      }
      grupo[i].from = originales[i - 1].to;
      // El cable que sigue a la otra caja va apenas corrido del que llega, para que se vean los dos en el borne.
      const salida = antes.slice().reverse().map((p) => ({ x: p.x + 8, y: p.y - 8 }));
      const fin = salida[salida.length - 1];
      const codo = fin && ahora.length && !salto.length ? [{ x: ahora[0].x, y: fin.y }] : [];
      grupo[i].via = [...salida, ...codo, ...salto.map((p, j) => (j === 0 ? { x: p.x, y: p.y - 8 } : p)), ...ahora];
      grupo[i].curved = grupo[i].via.length > 0;
    }
  }
}

export function buildStateFromCad(descriptor) {
  const avisos = [];
  const tri = descriptor.sistema === "tri";
  const mono = createInitialState();
  const triBase = tri ? createTriBase(descriptor) : null;
  const devices = tri ? triBase.devices : mono.devices.filter((d) => BASE_IDS.has(d.id)).map((d) => ({ ...d }));
  const wires = tri ? triBase.wires : mono.wires.filter((w) => BASE_IDS.has(w.from.split(":")[0]) && BASE_IDS.has(w.to.split(":")[0])).map((w) => ({ ...w }));
  const breakerX0 = tri ? TRI.breakerX0 : BREAKER_X0;
  // los dos de cabecera y el diferencial muestran los valores del plano
  for (const d of devices) {
    if ((d.id === "main" || d.id === "principal") && Number(descriptor.general) > 0) d.amps = Number(descriptor.general);
    if (d.id === "differential" && Number(descriptor.diferencial) > 0) d.amps = Number(descriptor.diferencial);
  }
  let wireId = 1000;
  const wire = (from, to, circuitId, kind, via = []) => {
    wires.push({ id: `wire-${wireId++}`, from, to, circuitId, kind, via, curved: via.length > 0 });
  };

  // Diferencial opcional del tablero principal: va entre la térmica principal y el general del seccional.
  const dp = descriptor.difPrincipal && Number(descriptor.difPrincipal.a) > 0 ? descriptor.difPrincipal : null;
  if (dp) {
    for (let i = wires.length - 1; i >= 0; i -= 1) {
      if (wires[i].from.startsWith("principal:") && wires[i].to.startsWith("main:")) wires.splice(i, 1);
    }
    const tipo = { demorado: "demorado", selectivo: "selectivo", instantaneo: "instantáneo" }[dp.tipo] || "demorado";
    const at = tri ? { x: 730, y: 70 } : { x: 700, y: 70 };
    devices.push({ id: "difprin", type: tri ? "differential4" : "differential", name: `Dif. ${dp.a} A / ${Number(dp.mA) || 30} mA ${tipo}`, x: at.x, y: at.y, closed: true, amps: Number(dp.a), circuitId: "general" });
    if (tri) {
      for (let i = 0; i < 4; i += 1) {
        const px = TRI.principal.x + POLE_X[i], dx = at.x + POLE_X[i], mx = TRI.main.x + POLE_X[i];
        const lado = 724 - 4 * i;
        wire(`principal:${poleName(i, "Out")}`, `difprin:${poleName(i, "In")}`, "general", KIND_BY_POLE[i],
          [{ x: px, y: 336 + 6 * i }, { x: lado, y: 336 + 6 * i }, { x: lado, y: 62 - 8 * i }, { x: dx, y: 62 - 8 * i }]);
        wire(`difprin:${poleName(i, "Out")}`, `main:${poleName(i, "In")}`, "general", KIND_BY_POLE[i],
          [{ x: dx, y: 366 + 6 * i }, { x: 170 + 10 * i, y: 366 + 6 * i }, { x: 170 + 10 * i, y: 410 - 10 * i }, { x: mx, y: 410 - 10 * i }]);
      }
    } else {
      wire("principal:phaseOut", "difprin:phaseIn", "general", "phase",
        [{ x: 536, y: 337 }, { x: 676, y: 337 }, { x: 676, y: 45 }, { x: at.x + 87, y: 45 }]);
      wire("principal:neutralOut", "difprin:neutralIn", "general", "neutral",
        [{ x: 588, y: 345 }, { x: 686, y: 345 }, { x: 686, y: 55 }, { x: at.x + 27, y: 55 }]);
      wire("difprin:phaseOut", "main:phaseIn", "general", "phase",
        [{ x: at.x + 87, y: 362 }, { x: 175, y: 362 }, { x: 175, y: 405 }, { x: 218, y: 405 }]);
      wire("difprin:neutralOut", "main:neutralIn", "general", "neutral",
        [{ x: at.x + 27, y: 372 }, { x: 270, y: 372 }, { x: 270, y: 405 }]);
    }
  }

  const circuitos = (descriptor.circuitos || []).filter((c) => (c.puntos || []).length > 0);
  const n = circuitos.length;
  const circuits = [];
  // Filas de riel: hasta 8 protecciones por fila; en tableros grandes, dos o tres filas.
  const nRows = n <= RAIL_MAX ? 1 : n <= RAIL_MAX * 2 ? 2 : 3;
  const perRail = Math.max(1, Math.ceil(n / nRows));
  const step = perRail > 1 ? Math.min(6, 32 / perRail) : 6;
  const dps = descriptor.dps && Number(descriptor.dps.a) > 0 ? descriptor.dps : null;
  const railsTotal = nRows + (dps ? 1 : 0); // el DPS va en su propia fila de riel, debajo de las protecciones de los circuitos
  const extra = (railsTotal - 1) * ROW_STEP;
  let rowY = ROWS_Y0_BASE + extra;
  let maxX = 0;

  // Barra de PAT: un borne por cada toma (cada tierra llega a su propio borne) y un borne hacia la jabalina.
  const esCargaFija = (p) => p.tipo === "cargaunica" || p.tipo === "cargaespecifica";
  const isSocketItem = (p) => !SWITCH_TYPES.has(p.tipo) && p.tipo !== "luz" && p.tipo !== "aplique" && p.tipo !== "ventilador" && p.tipo !== "ventiladorluz" && p.tipo !== "extractor";
  const nPE = Math.max(1, circuitos.filter((c) => c.tipo !== "IUG").reduce((t, c) => t + c.puntos.filter(isSocketItem).length, 0));
  const nPEtot = nPE + (dps ? 1 : 0); // la descarga del DPS ocupa el último borne de la barra
  const lanePitch = Math.max(2, Math.min(5, Math.floor(70 / nPEtot)));
  const barX = 34 + lanePitch * nPEtot + 28; // lugar para que las tierras entren derechas
  const pitch = Math.max(11, Math.min(18, Math.floor(240 / nPEtot)));
  const barH = 30 + nPEtot * pitch;
  const gx0 = barX + 26 + 70; // carriles verticales de fase/neutro: a la derecha de la barra y de la jabalina
  const gxStep = Math.min(12, 200 / Math.max(n, 1));
  const ROW_X0 = Math.max(ROW_X0_MIN, Math.round(gx0 + gxStep * n + 30));
  const rodX = barX - 4;
  const rodY = 780 + extra;
  devices.push({ id: "patbar", type: "patBar", name: "BARRA DE PAT", x: barX, y: PAT_Y, circuitId: "general", terminalCount: nPEtot, pitch });
  devices.push({ id: "jabalina", type: "earth", rod: true, name: "Jabalina", x: rodX, y: rodY, circuitId: "general" });
  wire("patbar:rod", "jabalina:earth", "general", "earth",
    [{ x: barX + 36, y: PAT_Y + barH - 12 }, { x: barX + 36, y: rodY - 7 }, { x: rodX + 40, y: rodY - 7 }]);
  let peIndex = 0; // cada toma toma su borne (y su carril) de la barra de PAT, de izquierda a derecha y de arriba abajo

  // DPS (protector contra sobretensiones) del esquema del tablero: sale del general, antes del diferencial,
  // con su termomagnética propia, y descarga a la barra de PAT.
  let dpsEnd = 0;
  if (dps) {
    const dby = 420 + nRows * ROW_STEP;
    const mainDev = devices.find((d) => d.id === "main");
    const itmW = tri ? 208 : 104;
    const itmX = breakerX0;
    const dpsX = itmX + itmW + 30;
    const poleKinds = tri ? KIND_BY_POLE : ["phase", "neutral"];
    const nP = poleKinds.length;
    const tName = (i, side) => (tri ? poleName(i, side) : `${i === 0 ? "phase" : "neutral"}${side}`);
    const tX = (i) => (tri ? POLE_X[i] : i === 0 ? 26 : 78);
    devices.push({ id: "dps-itm", type: tri ? "breaker4" : "breaker", name: `ITM DPS · ${dps.a} A`, x: itmX, y: dby, closed: true, circuitId: "general" });
    devices.push({ id: "dps", type: tri ? "dps4" : "dps", name: `DPS · ${dps.kA || 10} kA`, x: dpsX, y: dby, kA: dps.kA || 10, circuitId: "general" });
    for (let i = 0; i < nP; i += 1) {
      const ox = mainDev.x + tX(i);
      const feedY = dby + 300 + 4 * i;
      const gx1 = itmX - 24 + 4 * i;
      wire(`main:${tName(i, "Out")}`, `dps-itm:${tName(i, "In")}`, "general", poleKinds[i],
        [{ x: ox, y: feedY }, { x: gx1, y: feedY }, { x: gx1, y: dby - 22 - 4 * i }, { x: itmX + tX(i), y: dby - 22 - 4 * i }]);
      const gx2 = itmX + itmW + 6 + 6 * i;
      wire(`dps-itm:${tName(i, "Out")}`, `dps:${tName(i, "In")}`, "general", poleKinds[i],
        [{ x: itmX + tX(i), y: dby + 262 + 5 * i }, { x: gx2, y: dby + 262 + 5 * i }, { x: gx2, y: dby - 14 - 4 * i }, { x: dpsX + tX(i), y: dby - 14 - 4 * i }]);
    }
    const laneXd = 34 + lanePitch * (nPEtot - 1);
    const yTd = PAT_Y + 22 + (nPEtot - 1) * pitch;
    const ex = dpsX + (tri ? 104 : 52);
    wire("dps:earth", `patbar:earth${nPEtot}`, "general", "earth", [{ x: ex, y: dby + 284 }, { x: laneXd, y: dby + 284 }, { x: laneXd, y: yTd }]);
    dpsEnd = dpsX + itmW;
  }

  // Barra de neutro, a la derecha de las térmicas: un solo cable llega del diferencial y de ella sale uno a cada térmica
  // (en un borne no entran más de uno o dos cables).
  const nbX = breakerX0 + BREAKER_STEP * Math.max(perRail - 1, 0) + 104 + 70 + 4 * n; // lugar para que entren derechos
  const nbPitch = 18;
  const porFase = new Map(); // en trifásica, térmicas ya alimentadas por cada fase
  const enFase = (f) => circuitos.filter((c, k) => (PHASE_IDS.includes(c.fase) ? c.fase : PHASE_IDS[k % 3]) === f).length;
  // En monofásico, con más de dos térmicas la fase del diferencial va a una barra de fase (en un borne entran dos cables como mucho).
  const conBarraFase = !tri && n > 2;
  const pbX = nbX + 26 + 56 + 2 * n;
  const nbEnd = n ? (conBarraFase ? pbX + 60 : nbX + 70) : 0;
  if (conBarraFase) {
    devices.push({ id: "pbar", type: "phaseBar", name: "BARRA DE FASE", x: pbX, y: 420, circuitId: "general", terminalCount: n, pitch: nbPitch });
    wire("differential:phaseOut", "pbar:phaseIn", "general", "phase", [{ x: 405, y: 700 }, { x: pbX + 13, y: 700 }]);
  }
  if (n) {
    devices.push({ id: "nbar", type: "neutralBar", name: "BARRA DE NEUTRO", x: nbX, y: 420, circuitId: "general", terminalCount: n, pitch: nbPitch });
    const nx = tri ? TRI.differential.x + POLE_X[3] : 345;
    const yf = 690;
    wire("differential:neutralOut", "nbar:neutralIn", "general", "neutral",
      [{ x: nx, y: yf }, { x: nbX + 13, y: yf }]);
  }

  circuitos.forEach((c, k) => {
    const rail = Math.floor(k / perRail);
    const col = k % perRail;
    const bx = breakerX0 + BREAKER_STEP * col;
    const by = 420 + rail * ROW_STEP;
    const fase = PHASE_IDS.includes(c.fase) ? c.fase : PHASE_IDS[k % 3];
    const breakerId = `breaker-${c.id}`;
    const label = `${c.nombre || c.tipo} · ${c.proteccion || "?"} A`;
    const name = tri ? `${c.tipo} · ${c.proteccion || "?"} A · ${fase}` : label.length > 16 ? `${c.tipo} · ${c.proteccion} A` : label;
    devices.push({ id: breakerId, type: "breaker", name, x: bx, y: by, closed: true, circuitId: c.id });

    // Alimentación desde el diferencial: la fase sube por la izquierda de cada protección (en trifásica, R, S o T).
    if (tri) {
      const pole = PHASE_IDS.indexOf(fase);
      const previa = porFase.get(fase);
      if (previa && enFase(fase) > 2) {
        // Más de dos térmicas en la misma fase: se puentean de una a la siguiente.
        const y1 = previa.by - 22, y2 = by - 22;
        const salto = y1 === y2 ? [] : [{ x: breakerX0 - 30, y: y1 }, { x: breakerX0 - 30, y: y2 }];
        wire(`${previa.id}:phaseIn`, `${breakerId}:phaseIn`, "general", KIND_BY_POLE[pole],
          [{ x: previa.bx + 26, y: y1 }, ...salto, { x: bx + 26, y: y2 }]);
      } else {
        const feed = 680 + rail * ROW_STEP + col * Math.min(4, 30 / perRail);
        const fx = TRI.differential.x + POLE_X[pole];
        wire(`differential:phase${fase}Out`, `${breakerId}:phaseIn`, "general", KIND_BY_POLE[pole],
          [{ x: fx, y: feed }, { x: bx - 20, y: feed }, { x: bx - 20, y: by - 22 }, { x: bx + 26, y: by - 22 }]);
      }
      porFase.set(fase, { id: breakerId, bx, by });
    } else if (conBarraFase) {
      const gxF = pbX - 40 - 2 * k;
      const yF = by - 22 + (col % 6);
      wire(`pbar:phase${k + 1}`, `${breakerId}:phaseIn`, "general", "phase",
        [{ x: gxF, y: 442 + k * nbPitch }, { x: gxF, y: yF }, { x: bx + 26, y: yF }]);
    } else {
      const feed = 680 + rail * ROW_STEP + col * 4;
      wire("differential:phaseOut", `${breakerId}:phaseIn`, "general", "phase",
        [{ x: 405, y: feed }, { x: bx - 20, y: feed }, { x: bx - 20, y: by - 22 }, { x: bx + 26, y: by - 22 }]);
    }
    // El neutro viene de su borne de la barra y entra por arriba.
    const gxBar = nbX - 40 - 4 * k;
    const yN = by - 31 - (col % 6) * 2;
    wire(`nbar:neutral${k + 1}`, `${breakerId}:neutralIn`, "general", "neutral",
      [{ x: gxBar, y: 442 + k * nbPitch }, { x: gxBar, y: yN }, { x: bx + 78, y: yN }]);

    const laneP = 712 + rail * ROW_STEP + col * step;
    const laneN = laneP + step / 2;
    const gxP = gx0 + gxStep * k;
    const gxN = gxP + gxStep / 2;
    const out = { p: { x: bx + 26 }, n: { x: bx + 78 } };

    const circuit = { id: c.id, name: c.nombre || c.tipo, tipo: c.tipo, breakerId, lampIds: [], ...(c.seccion ? { seccion: c.seccion } : {}), ...(tri ? { fase } : {}) };
    circuits.push(circuit);
    const pts = c.puntos;
    let height = 0;

    if (c.tipo === "IUG") {
      const rowYBase = rowY;
      const groups = agruparIluminacion(pts, avisos);
      let x0 = ROW_X0;
      let banda = 0;
      groups.forEach((g, gi) => {
        // Si la fila se hace muy larga, el grupo sigue en una banda nueva debajo.
        const anchoGrupo = (g.switches.length ? g.switches.length * 150 + 40 : 0) + Math.max(g.lamps.length, 1) * 130 + 60;
        if (x0 > ROW_X0 && x0 + anchoGrupo > WRAP_X) { banda += 1; x0 = ROW_X0; }
        const rowY = rowYBase + banda * 270;
        const ys = rowY + 110;
        const yl = rowY + 50;
        const bus = rowY + 225;
        const m = g.switches.length;
        const chain = [];
        g.switches.forEach((sw, j) => {
          const sx = x0 + j * 150;
          const isCombo = m >= 2;
          const id = `sw-${c.id}-${gi}-${j}`;
          if (!isCombo) {
            devices.push({ id, type: "simple", name: conAmbiente("Llave simple", sw.ambiente, sw.num, "Llave "), x: sx, y: ys, closed: false, circuitId: c.id });
          } else if (j === 0) {
            devices.push({ id, type: "combination", name: (sw.ambiente ? `${conNumero(sw.ambiente, sw.num)} A` : conNumero("Combinación A", sw.num)), x: sx, y: ys, position: false, circuitId: c.id });
          } else if (j === m - 1) {
            devices.push({ id, type: "combination", name: (sw.ambiente ? `${conNumero(sw.ambiente, sw.num)} B` : conNumero("Combinación B", sw.num)), x: sx, y: ys, position: false, flipped: true, circuitId: c.id });
          } else {
            devices.push({ id, type: "cross", name: conAmbiente("Llave de cruz", sw.ambiente, sw.num, "Cruz "), x: sx, y: ys, position: false, circuitId: c.id });
          }
          chain.push({ id, x: sx });
        });
        const lampX0 = x0 + (m ? m * 150 + 40 : 0);
        const lampList = g.lamps.map((l, li) => {
          const lx = lampX0 + li * 130;
          const id = `lamp-${c.id}-${gi}-${li}`;
          devices.push({ id, type: "lamp", name: l.nombre ? conNumero(l.nombre, l.num) : conAmbiente(l.tipo === "aplique" ? "Aplique" : esVent(l) ? (l.tipo === "ventiladorluz" ? "Ventilador con luz" : l.tipo === "extractor" ? "Extractor" : "Ventilador") : "Luz", l.ambiente, l.num, l.tipo === "aplique" ? "Aplique " : esVent(l) ? (l.tipo === "extractor" ? "Extractor " : "Ventilador ") : ""), x: lx, y: yl, powerW: l.tipo === "ventiladorluz" ? 135 : l.tipo === "extractor" ? 80 : l.tipo === "ventilador" ? 75 : loadDefaults.lamp.powerW, circuitId: c.id, ...(esVent(l) ? { fan: true } : {}), ...(l.tipo === "ventiladorluz" ? { fanLight: true } : {}), ...(l.tipo === "extractor" ? { extractor: true } : {}) });
          circuit.lampIds.push(id);
          return { id, x: lx };
        });

        if (m) {
          const first = chain[0];
          const inTerminal = m >= 2 ? "common" : "in";
          wire(`${breakerId}:phaseOut`, `${first.id}:${inTerminal}`, c.id, "phase",
            [{ x: out.p.x, y: laneP }, { x: gxP, y: laneP }, { x: gxP, y: rowY + 25 }, { x: first.x - 25, y: rowY + 25 }, { x: first.x - 25, y: ys + 43 }]);
          if (m >= 2) {
            for (let j = 0; j < m - 1; j += 1) {
              const a = chain[j].id, b = chain[j + 1].id;
              const aIsFirst = j === 0, bIsLast = j + 1 === m - 1;
              const aOut = aIsFirst ? ["travelerA", "travelerB"] : ["rightA", "rightB"];
              const bIn = bIsLast ? ["travelerA", "travelerB"] : ["leftA", "leftB"];
              wire(`${a}:${aOut[0]}`, `${b}:${bIn[0]}`, c.id, "traveler");
              wire(`${a}:${aOut[1]}`, `${b}:${bIn[1]}`, c.id, "traveler");
            }
          }
          const last = chain[m - 1];
          const outTerminal = m >= 2 ? "common" : "out";
          const outX = m >= 2 ? last.x + 112 : last.x + 90;
          lampList.forEach((l) => {
            wire(`${last.id}:${outTerminal}`, `${l.id}:phase`, c.id, "phase",
              [{ x: outX + 20, y: ys + 43 }, { x: outX + 20, y: bus }, { x: l.x + 52, y: bus }]);
          });
        } else {
          lampList.forEach((l) => {
            wire(`${breakerId}:phaseOut`, `${l.id}:phase`, c.id, "phase",
              [{ x: out.p.x, y: laneP }, { x: gxP, y: laneP }, { x: gxP, y: bus }, { x: l.x + 52, y: bus }]);
          });
        }
        lampList.forEach((l) => {
          wire(`${breakerId}:neutralOut`, `${l.id}:neutral`, c.id, "neutral",
            [{ x: out.n.x, y: laneN }, { x: gxN, y: laneN }, { x: gxN, y: rowY + 10 }, { x: l.x - 18, y: rowY + 10 }, { x: l.x - 18, y: yl + 122 }]);
        });
        x0 = lampX0 + Math.max(lampList.length, 1) * 130 + 60;
        maxX = Math.max(maxX, x0);
      });
      height = (banda + 1) * 270 - 10;
    } else {
      const perRow = 8;
      const items = pts.filter(isSocketItem);
      const slot = c.tipo === "TUE" ? 330 : 160;
      const rows = Math.max(1, Math.ceil(items.length / (c.tipo === "TUE" ? 4 : perRow)));
      const perThis = Math.ceil(items.length / rows) || 1;
      for (let r = 0; r < rows; r += 1) {
        const Y = rowY + r * 270;
        const chunk = items.slice(r * perThis, (r + 1) * perThis);
        chunk.forEach((p, i) => {
          const sx = ROW_X0 + i * slot + (c.tipo === "TUE" ? 170 : 0);
          const sy = Y + 50;
          const sid = `socket-${c.id}-${r}-${i}`;
          if (esCargaFija(p)) {
            // ACU / OCE: conexión fija (sin toma): el circuito llega directo a la carga y su PE a la barra de PAT.
            const lid = `load-${c.id}-${r}-${i}`;
            const lx = ROW_X0 + i * slot;
            const nombre = p.nombre || (p.tipo === "cargaunica" ? "Carga única" : "Carga específica");
            devices.push({ id: lid, type: "fixedLoad", name: p.ambiente ? `${nombre} ${p.ambiente}` : nombre, x: lx, y: sy, powerW: p.va || loadDefaults.fixedLoad.powerW, circuitId: c.id });
            const yp = Y + 180, ye = Y + 195, yn = Y + 210;
            wire(`${breakerId}:phaseOut`, `${lid}:phase`, c.id, "phase", [{ x: out.p.x, y: laneP }, { x: gxP, y: laneP }, { x: gxP, y: yp }, { x: lx + 25, y: yp }]);
            wire(`${breakerId}:neutralOut`, `${lid}:neutral`, c.id, "neutral", [{ x: out.n.x, y: laneN }, { x: gxN, y: laneN }, { x: gxN, y: yn }, { x: lx + 95, y: yn }]);
            peIndex += 1;
            const laneXc = 34 + lanePitch * (peIndex - 1);
            const yTc = PAT_Y + 22 + (peIndex - 1) * pitch;
            wire(`${lid}:earth`, `patbar:earth${peIndex}`, c.id, "earth", [{ x: lx + 60, y: ye }, { x: laneXc, y: ye }, { x: laneXc, y: yTc }]);
            maxX = Math.max(maxX, lx + 150);
            return;
          }
          devices.push({ id: sid, type: "socket", name: p.nombre || (c.tipo === "TUE" ? (p.tipo === "toma2" ? "Toma doble" : "Toma") : conNumero(p.ambiente ? `Toma ${p.ambiente}` : (p.tipo === "toma2" ? "Toma doble" : "Toma"), p.num)), x: sx, y: sy, circuitId: c.id });
          if (c.tipo === "TUE") {
            const type = p.tipo === "cocina" ? "stove" : p.tipo === "aire" ? "airConditioner" : "heater";
            const ax = sx - 170;
            devices.push({
              id: `load-${c.id}-${r}-${i}`, type, name: p.ambiente ? `${loadDefaults[type].name} ${p.ambiente}` : loadDefaults[type].name, x: ax, y: sy,
              powerW: p.va || loadDefaults[type].powerW, circuitId: c.id,
              plug: { x: sx + 55, y: sy + 35, socketId: sid },
            });
          }
          const yp = Y + 180, ye = Y + 195, yn = Y + 210;
          wire(`${breakerId}:phaseOut`, `${sid}:phase`, c.id, "phase",
            [{ x: out.p.x, y: laneP }, { x: gxP, y: laneP }, { x: gxP, y: yp }, { x: sx + 15, y: yp }]);
          wire(`${breakerId}:neutralOut`, `${sid}:neutral`, c.id, "neutral",
            [{ x: out.n.x, y: laneN }, { x: gxN, y: laneN }, { x: gxN, y: yn }, { x: sx + 95, y: yn }]);
          // El PE de cada toma sube por su propio carril hasta su borne de la barra de PAT.
          peIndex += 1;
          const laneX = 34 + lanePitch * (peIndex - 1);
          const yT = PAT_Y + 22 + (peIndex - 1) * pitch;
          wire(`${sid}:earth`, `patbar:earth${peIndex}`, c.id, "earth",
            [{ x: sx + 55, y: ye }, { x: laneX, y: ye }, { x: laneX, y: yT }]);
          maxX = Math.max(maxX, sx + 130);
        });
      }
      height = rows * 270 - 10;
    }
    rowY += height + 40;
  });

  // De cada térmica (y de cada llave) sale un solo cable a la primera caja; de ahí se empalma a la siguiente.
  derivarEnCajas(wires, new Set(circuits.map((c) => c.id)));

  if (tri) {
    // Los cables de línea de cada circuito llevan el color de su fase.
    wires.forEach((w) => {
      const c = circuits.find((x) => x.id === w.circuitId);
      if (c && w.kind === "phase") w.kind = KIND_BY_POLE[PHASE_IDS.indexOf(c.fase)];
    });
  }
  const lastBreakerEnd = Math.max(breakerX0 + BREAKER_STEP * Math.max(perRail - 1, 0) + 104, dpsEnd, nbEnd);
  const panelWidth = Math.max(950, lastBreakerEnd + 60 - 24);
  const layout = {
    tri,
    seccionLinea: descriptor.seccionLinea || "4",
    panelWidth,
    panelRows: railsTotal,
    perRail,
    width: Math.max(MIN_WIDTH, maxX + 80, panelWidth + 60, ...devices.map((d) => d.x + 200)),
    height: Math.max(1440, rowY + 40),
  };

  return {
    devices,
    wires,
    nextDeviceId: 1,
    nextWireId: wireId + 1,
    circuits,
    layout,
    meta: { nombre: descriptor.nombre || "Proyecto del CAD", avisos },
  };
}
