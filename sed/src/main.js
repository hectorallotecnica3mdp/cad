import {
  addDevice,
  connectTerminals,
  connectPlug,
  createInitialState,
  disconnectWire,
  getCircuitView,
  getCircuits,
  getLampStates,
  getLoadStates,
  getTerminalNames,
  hasShortCircuit,
  loadDefaults,
  moveWireBend,
  moveDevice,
  movePlug,
  plugTypes,
  resetProtections,
  resolveShortCircuit,
  setDevicePower,
  toggleDevice,
  toggleWireCurve,
} from "./simulator.js?v=16";
import { buildStateFromCad, readCadFromHash } from "./import-cad.js?v=22";
import { measureContinuity, measureCurrent, measureVoltage } from "./measurements.js?v=4";

const svgNamespace = "http://www.w3.org/2000/svg";
const schematicDimensions = { width: 1400, height: 1440 };
const cadImport = readCadFromHash(location.hash);

const geometry = {
  source: {
    width: 100,
    height: 86,
    terminals: {
      phase: { x: 100, y: 28 },
      neutral: { x: 100, y: 60 },
    },
  },
  meter: {
    width: 180,
    height: 245,
    terminals: {
      phaseIn: { x: 47, y: 174 },
      phaseOut: { x: 75, y: 174 },
      neutralIn: { x: 105, y: 174 },
      neutralOut: { x: 133, y: 174 },
    },
  },
  dps: {
    width: 104,
    height: 254,
    terminals: { phaseIn: { x: 26, y: 23 }, neutralIn: { x: 78, y: 23 }, earth: { x: 52, y: 231 } },
  },
  dps4: {
    width: 208,
    height: 254,
    terminals: { phaseRIn: { x: 26, y: 23 }, phaseSIn: { x: 78, y: 23 }, phaseTIn: { x: 130, y: 23 }, neutralIn: { x: 182, y: 23 }, earth: { x: 104, y: 231 } },
  },
  breaker: {
    width: 104,
    height: 254,
    terminals: {
      phaseIn: { x: 26, y: 23 },
      neutralIn: { x: 78, y: 23 },
      phaseOut: { x: 26, y: 231 },
      neutralOut: { x: 78, y: 231 },
    },
  },
  differential: {
    width: 112,
    height: 260,
    terminals: {
      phaseIn: { x: 87, y: 19 },
      neutralIn: { x: 27, y: 19 },
      phaseOut: { x: 87, y: 240 },
      neutralOut: { x: 27, y: 240 },
    },
  },
  simple: {
    width: 90,
    height: 86,
    terminals: {
      in: { x: 0, y: 43 },
      out: { x: 90, y: 43 },
    },
  },
  combination: {
    width: 112,
    height: 86,
    terminals: {
      common: { x: 0, y: 43 },
      travelerA: { x: 112, y: 28 },
      travelerB: { x: 112, y: 58 },
    },
  },
  cross: {
    width: 110,
    height: 86,
    terminals: {
      leftA: { x: 0, y: 28 },
      leftB: { x: 0, y: 58 },
      rightA: { x: 110, y: 28 },
      rightB: { x: 110, y: 58 },
    },
  },
  lamp: {
    width: 104,
    height: 150,
    terminals: {
      phase: { x: 52, y: 150 },
      neutral: { x: 30, y: 122 },
    },
  },
  socket: {
    width: 110,
    height: 110,
    terminals: {
      phase: { x: 15, y: 110 },
      earth: { x: 55, y: 110 },
      neutral: { x: 95, y: 110 },
    },
  },
  earth: {
    width: 80,
    height: 85,
    terminals: { earth: { x: 40, y: 0 } },
  },
  // Barra de puesta a tierra del tablero: a ella llegan todos los PE y de ella sale el conductor a la jabalina.
  phaseBar: {
    width: 26,
    height: 46,
    terminals: { phaseIn: { x: 13, y: 34 } },
  },
  neutralBar: {
    width: 26,
    height: 46,
    terminals: { neutralIn: { x: 13, y: 34 } },
  },
  patBar: {
    width: 120,
    height: 46,
    terminals: { earth: { x: 12, y: 46 } },
  },
};
for (const type of ["stove", "airConditioner", "heater", "fixedLoad"]) {
  geometry[type] = {
    width: 120,
    height: 100,
    terminals: {
      phase: { x: 25, y: 100 },
      earth: { x: 60, y: 100 },
      neutral: { x: 95, y: 100 },
    },
  };
}

// Módulos trifásicos: cuatro polos (L1, L2, L3, N) en un mismo módulo.
const poles4 = (xs, yIn, yOut) => {
  const out = {};
  ["R", "S", "T", "N"].forEach((pole, i) => {
    const base = pole === "N" ? "neutral" : `phase${pole}`;
    out[`${base}In`] = { x: xs[i], y: yIn };
    out[`${base}Out`] = { x: xs[i], y: yOut };
  });
  return out;
};
geometry.source3 = {
  width: 100,
  height: 130,
  terminals: { phaseR: { x: 100, y: 26 }, phaseS: { x: 100, y: 52 }, phaseT: { x: 100, y: 78 }, neutral: { x: 100, y: 104 } },
};
geometry.meter3 = { width: 260, height: 245, terminals: poles4([25, 55, 85, 115], 174, 174) };
Object.assign(geometry.meter3.terminals, {
  phaseROut: { x: 145, y: 174 }, phaseSOut: { x: 175, y: 174 }, phaseTOut: { x: 205, y: 174 }, neutralOut: { x: 235, y: 174 },
});
geometry.breaker4 = { width: 208, height: 254, terminals: poles4([26, 78, 130, 182], 23, 231) };
geometry.differential4 = { width: 208, height: 254, terminals: poles4([26, 78, 130, 182], 23, 231) };
const PROTECTION_TYPES = new Set(["breaker", "differential", "breaker4", "differential4", "dps", "dps4"]);
const TOGGLE_TYPES = new Set(["simple", "combination", "cross", ...PROTECTION_TYPES]);
const isSourceType = (type) => type === "source" || type === "source3";

const shortTerminalNames = {
  phaseR: "L1", phaseS: "L2", phaseT: "L3",
  phaseRIn: "L1", phaseSIn: "L2", phaseTIn: "L3",
  phaseROut: "L1′", phaseSOut: "L2′", phaseTOut: "L3′",
  phase: "L",
  neutral: "N",
  earth: "PE",
  in: "IN",
  out: "OUT",
  phaseIn: "L",
  neutralIn: "N",
  phaseOut: "L′",
  neutralOut: "N′",
  common: "C",
  travelerA: "1",
  travelerB: "2",
  leftA: "1",
  leftB: "2",
  rightA: "3",
  rightB: "4",
};

const typeNames = {
  source: "Alimentación",
  source3: "Alimentación trifásica",
  meter3: "Medidor trifásico",
  breaker4: "Interruptor termomagnético tetrapolar",
  differential4: "Diferencial tetrapolar",
  meter: "Medidor monofásico",
  breaker: "Interruptor termomagnético",
  differential: "Diferencial",
  simple: "Interruptor simple",
  combination: "Combinación",
  cross: "Llave de cruz",
  lamp: "Lámpara",
  stove: "Cocina eléctrica",
  airConditioner: "Aire acondicionado",
  heater: "Caloventor",
  fixedLoad: "Carga de conexión fija",
  socket: "Tomacorriente 2P+T",
  earth: "Tierra de protección",
  dps: "Protector contra sobretensiones (DPS)",
  dps4: "Protector contra sobretensiones (DPS) tetrapolar",
  patBar: "Barra de puesta a tierra",
  neutralBar: "Barra de neutro",
  phaseBar: "Barra de fase",
};

let state = cadImport ? buildStateFromCad(cadImport) : createInitialState();
if (state.layout) {
  Object.assign(schematicDimensions, { width: state.layout.width, height: state.layout.height });
}
let selectedTerminal = null;
let draftWirePoints = [];
let selectedWireId = null;
let selectedDeviceId = null;
let drag = null;
let meterVisible = true;
let meterMode = "voltage";
let meterWireId = null;
const probes = {
  red: { x: 1230, y: 270, contact: null },
  black: { x: 1320, y: 270, contact: null },
};
// La pinza abraza un solo conductor, sin abrir el circuito.
const clamp = { x: 940, y: 200, contact: null };
let zoomScale = 1;
let fitZoomEnabled = true;
let hintMessage =
  "Los circuitos del ejemplo están conectados. Accioná una llave para probarlos.";

const elements = {
  simulationStatus: document.querySelector("#simulation-status"),
  houseStatus: document.querySelector("#house-status"),
  viewport: document.querySelector(".canvas-viewport"),
  svg: document.querySelector("#schematic"),
  panelLayer: document.querySelector("#panel-layer"),
  wireHitLayer: document.querySelector("#wire-hit-layer"),
  deviceLayer: document.querySelector("#device-layer"),
  wireLayer: document.querySelector("#wire-layer"),
  lampLayer: document.querySelector("#lamp-layer"),
  lampConnectionLayer: document.querySelector("#lamp-connection-layer"),
  terminalLayer: document.querySelector("#terminal-layer"),
  plugLayer: document.querySelector("#plug-layer"),
  multimeterLayer: document.querySelector("#multimeter-layer"),
  zoomLabel: document.querySelector("#zoom-label"),
  zoomIn: document.querySelector("#zoom-in"),
  zoomOut: document.querySelector("#zoom-out"),
  zoomFit: document.querySelector("#zoom-fit"),
  editorHint: document.querySelector("#editor-hint"),
  removeWire: document.querySelector("#remove-wire"),
  resetButton: document.querySelector("#reset-button"),
  curveWire: document.querySelector("#curve-wire"),
  cancelWire: document.querySelector("#cancel-wire"),
  meterMode: document.querySelector("#multimeter-mode"),
  meterReading: document.querySelector("#multimeter-reading"),
  meterHelp: document.querySelector("#multimeter-help"),
  toggleMeter: document.querySelector("#toggle-multimeter"),
  toggleClamp: document.querySelector("#toggle-clamp"),
  powerForm: document.querySelector("#power-form"),
  powerLabel: document.querySelector("#power-label"),
  powerInput: document.querySelector("#power-input"),
  powerSave: document.querySelector("#power-save"),
  powerMessage: document.querySelector("#power-message"),
  faultAlert: document.querySelector("#fault-alert"),
  faultMessage: document.querySelector("#fault-message"),
  dismissFault: document.querySelector("#dismiss-fault"),
  floatingMeter: document.querySelector("#floating-meter"),
  floatingReading: document.querySelector("#floating-reading"),
  floatingTitle: document.querySelector("#floating-title"),
  floatingHelp: document.querySelector("#floating-help"),
};

function svgElement(name, attributes = {}, textContent = "") {
  const element = document.createElementNS(svgNamespace, name);
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, String(value));
  }
  if (textContent) element.textContent = textContent;
  return element;
}

function addRect(parent, x, y, width, height, className, rx = 4) {
  parent.append(
    svgElement("rect", { x, y, width, height, rx, class: className }),
  );
}

function addLine(parent, x1, y1, x2, y2, className) {
  parent.append(svgElement("line", { x1, y1, x2, y2, class: className }));
}

function addText(parent, x, y, text, className, anchor = "middle") {
  parent.append(
    svgElement(
      "text",
      { x, y, class: className, "text-anchor": anchor },
      text,
    ),
  );
}

/** Barra de PAT vertical: un borne por tierra, a la izquierda; el borne «rod» (a la jabalina) abajo a la derecha. */
export function patBarLayout(device) {
  const n = Math.max(1, device.terminalCount || 1);
  const pitch = device.pitch || 18;
  const height = 30 + n * pitch;
  const terminals = { rod: { x: 26, y: height - 12 } };
  for (let i = 0; i < n; i += 1) terminals[`earth${i + 1}`] = { x: 0, y: 22 + i * pitch };
  if (device.type === "neutralBar" || device.type === "phaseBar") {
    const polo = device.type === "phaseBar" ? "phase" : "neutral";
    const bornes = { [`${polo}In`]: { x: 13, y: height - 12 } };
    for (let i = 0; i < n; i += 1) bornes[`${polo}${i + 1}`] = terminals[`earth${i + 1}`];
    return { width: 26, height, pitch, n, terminals: bornes };
  }
  return { width: 26, height, pitch, n, terminals };
}

function terminalOffsets(device) {
  if (device.type === "patBar" || device.type === "neutralBar" || device.type === "phaseBar") return patBarLayout(device).terminals;
  const points = geometry[device.type].terminals;
  if (device.type !== "combination" || !device.flipped) return points;
  return {
    common: { x: geometry.combination.width, y: 43 },
    travelerA: { x: 0, y: 28 },
    travelerB: { x: 0, y: 58 },
  };
}

function terminalPoint(device, terminalName) {
  const point = terminalOffsets(device)[terminalName];
  if (!point) {
    throw new RangeError(`El terminal ${terminalName} no existe en ${device.id}.`);
  }
  return { x: device.x + point.x, y: device.y + point.y };
}

function terminalReference(deviceId, terminalName) {
  return `${deviceId}:${terminalName}`;
}

function terminalFromReference(reference) {
  const separator = reference.indexOf(":");
  return {
    deviceId: reference.slice(0, separator),
    terminalName: reference.slice(separator + 1),
  };
}

function componentGroup(device, lampStates, loadStates = {}) {
  const group = svgElement("g", {
    class: `device-group${selectedDeviceId === device.id ? " is-selected" : ""}`,
    "data-device-id": device.id,
    "data-device-type": device.type,
    transform: `translate(${device.x} ${device.y})`,
    role: "button",
    tabindex: 0,
    "aria-label": `${typeNames[device.type]}: ${device.name}. Arrastrá para mover.`,
  });
  group.append(svgElement("title", {}, `${typeNames[device.type]} · ${device.name}`));

  if (device.type === "source") {
    drawSource(group, device);
  } else if (device.type === "source3") {
    drawSource3(group, device);
  } else if (device.type === "meter3") {
    drawMeter3(group, device);
  } else if (device.type === "dps" || device.type === "dps4") {
    drawDPS(group, device);
  } else if (device.type === "breaker4" || device.type === "differential4") {
    drawProtection4(group, device, device.type === "differential4");
  } else if (device.type === "meter") {
    drawMeter(group);
  } else if (device.type === "breaker") {
    drawBreaker(group, device);
  } else if (device.type === "differential") {
    drawDifferential(group, device);
  } else if (device.type === "simple" || device.type === "combination") {
    drawWallSwitch(group, device);
  } else if (device.type === "cross") {
    drawCrossSwitch(group, device);
  } else if (device.type === "lamp") {
    drawLamp(group, device, Boolean(lampStates[device.id]));
  } else if (device.type === "socket") {
    drawSocket(group, device);
  } else if (device.type === "patBar") {
    drawPatBar(group, device);
  } else if (device.type === "neutralBar" || device.type === "phaseBar") {
    drawNeutralBar(group, device);
  } else if (device.type === "earth") {
    drawEarth(group, device);
  } else if (loadDefaults[device.type]) {
    drawAppliance(group, device, Boolean(loadStates[device.id]));
  }

  function drawSocket(group, device) {
    addText(group, 55, -9, device.name, "device-label");
    addRect(group, 3, 0, 104, 100, "socket-plate", 9);
    addRect(group, 24, 11, 62, 78, "socket-inset", 6);
    addLine(group, 39, 38, 48, 48, "socket-slot");
    addLine(group, 71, 38, 62, 48, "socket-slot");
    addLine(group, 55, 60, 55, 73, "socket-slot");
  }

  function drawEarth(group, device) {
    addText(group, 40, -12, device.name, "device-label");
    if (device.rod) {
      // jabalina: varilla clavada en el suelo (línea de superficie con rayado) y su punta
      addLine(group, 40, 0, 40, 26, "earth-symbol");
      addLine(group, 10, 26, 70, 26, "earth-symbol");
      [16, 28, 40, 52, 64].forEach((x) => addLine(group, x, 26, x - 8, 36, "earth-symbol"));
      addLine(group, 40, 26, 40, 84, "earth-symbol");
      addLine(group, 40, 84, 36, 76, "earth-symbol");
      addLine(group, 40, 84, 44, 76, "earth-symbol");
      return;
    }
    addLine(group, 40, 0, 40, 36, "earth-symbol");
    addLine(group, 14, 36, 66, 36, "earth-symbol");
    addLine(group, 21, 47, 59, 47, "earth-symbol");
    addLine(group, 30, 58, 50, 58, "earth-symbol");
  }

  function drawPatBar(group, device) {
    const L = patBarLayout(device);
    addRect(group, -10, -26, L.width + 62, L.height + 38, "pat-halo", 8);
    addText(group, 13, -12, "BARRA DE PAT", "pat-label");
    addRect(group, 0, 0, L.width, L.height, "pat-bar", 4);
    for (let i = 0; i < L.n; i += 1) {
      const y = 22 + i * L.pitch;
      addRect(group, 8, y - 4, 10, 8, "pat-screw", 4);
      addText(group, L.width + 6, y + 3, String(i + 1), "pat-num", "start");
    }
    addRect(group, 8, L.height - 16, 10, 8, "pat-screw", 4);
    addText(group, L.width + 6, L.height - 8, "↓ jabalina", "pat-num", "start");
  }

  function drawNeutralBar(group, device) {
    const L = patBarLayout(device);
    const fase = device.type === "phaseBar";
    const c = fase ? "f" : "n";
    addRect(group, -10, -26, L.width + 36, L.height + 38, `${c}-halo`, 8);
    addText(group, 13, -12, fase ? "FASE" : "NEUTRO", `${c}-label`);
    addRect(group, 0, 0, L.width, L.height, `${c}-bar`, 4);
    for (let i = 0; i < L.n; i += 1) {
      const y = 22 + i * L.pitch;
      addRect(group, 8, y - 4, 10, 8, "pat-screw", 4);
      addText(group, L.width + 6, y + 3, String(i + 1), `${c}-num`, "start");
    }
    addRect(group, 8, L.height - 16, 10, 8, "pat-screw", 4);
  }

  function drawAppliance(group, device, isOn) {
    const { width } = geometry[device.type];
    addText(group, width / 2, -9, device.name, "device-label");
    addRect(group, 2, 0, width - 4, 94, "appliance-body", 7);
    addRect(group, 12, 12, width - 24, 38, "appliance-screen", 4);
    addText(group, width / 2, 36, isOn ? "EN SERVICIO" : "APAGADO", "protection-test-label");
    addText(group, width / 2, 70, `${device.powerW} W`, "appliance-label");
  }

  return group;
}

function drawSource(group) {
  addText(group, 50, -9, "ALIMENTACIÓN", "device-label");
  addRect(group, 4, 0, 92, 82, "device-body source-body", 6);
  addRect(group, 12, 9, 76, 17, "device-inset", 3);
  addText(group, 50, 21, "RED", "device-marking");
  addLine(group, 21, 41, 79, 41, "device-detail");
  addText(group, 26, 34, "L", "device-marking");
  addText(group, 26, 69, "N", "device-marking");
  addLine(group, 25, 50, 75, 50, "device-detail");
  addRect(group, 28, 57, 44, 13, "source-neutral", 2);
}

function drawSource3(group) {
  const { width, height } = geometry.source3;
  addText(group, 50, -9, "ALIMENTACIÓN 3F+N", "device-label");
  addRect(group, 4, 0, width - 8, height - 4, "device-body source-body", 6);
  addRect(group, 12, 7, width - 24, 13, "device-inset", 3);
  addText(group, 50, 17, "RED TRIFÁSICA", "device-marking");
  ["R", "S", "T"].forEach((pole, i) => {
    const y = geometry.source3.terminals[`phase${pole}`].y;
    addLine(group, 21, y, 96, y, "device-detail");
    addText(group, 34, y - 3, `L${i + 1}`, "device-marking");
  });
  const yn = geometry.source3.terminals.neutral.y;
  addLine(group, 21, yn, 96, yn, "device-detail");
  addText(group, 34, yn - 3, "N", "device-marking");
}

function drawMeter3(group) {
  const { width, height } = geometry.meter3;
  addRect(group, 0, 0, width, height, "device-body source-body", 8);
  addText(group, width / 2, 15, "MEDIDOR TRIFÁSICO", "device-marking");
  addRect(group, 22, 22, width - 44, 58, "device-inset", 4);
  addText(group, width / 2, 47, "kWh", "protection-test-label");
  addText(group, width / 2, 68, "3 × 220/380 V · 4 hilos", "device-marking");
  addRect(group, 14, 150, width - 28, 50, "breaker-seam", 3);
  addText(group, 70, 215, "ENTRADA", "device-marking");
  addText(group, 190, 215, "SALIDA", "device-marking");
  addLine(group, 130, 150, 130, 200, "device-detail");
}

/**
 * Termomagnética (ITM) de riel DIN con aspecto real: cuerpo blanco con zonas de bornes más oscuras, entradas de cable,
 * bornes de tornillo plateados, curva y corriente nominal impresas, poder de corte, y una maneta negra que une todos los polos.
 * La maneta arriba = cerrado (indicador rojo, «I»); abajo = abierto (indicador verde, «O»).
 */
function drawMCB(group, { width, height, closed, xs, ys, top, bottom, rated, curve = "C", ariaPoles, diff = null, dps = null, xsBottom = null }) {
  const g = svgElement("g", {
    class: "protection-illustration mcb",
    role: "img",
    "aria-label": `Termomagnética ${ariaPoles}, posición ${closed ? "cerrada" : "abierta"}`,
  });
  const fill = (el, value) => { el.setAttribute("style", `fill:${value}`); return el; };
  const rect = (x, y, w, h, rx, style, className = "") => {
    const el = svgElement("rect", { x, y, width: w, height: h, rx, class: className });
    el.setAttribute("style", style);
    g.append(el);
    return el;
  };
  const line = (x1, y1, x2, y2, stroke, w = 1) => {
    const el = svgElement("line", { x1, y1, x2, y2 });
    el.setAttribute("style", `stroke:${stroke};stroke-width:${w}`);
    g.append(el);
  };
  const text = (x, y, t, style, anchor = "middle") => {
    const el = svgElement("text", { x, y, "text-anchor": anchor }, t);
    el.setAttribute("style", style);
    g.append(el);
  };
  // cuerpo y zonas de bornes
  rect(0, 0, width, height, 6, "fill:url(#mcb-body);stroke:#b9bcb4;stroke-width:1.2", "breaker-case");
  rect(1, 1, width - 2, 50, 5, "fill:url(#mcb-term);stroke:#aeb1a9;stroke-width:.8");
  rect(1, height - 51, width - 2, 50, 5, "fill:url(#mcb-term);stroke:#aeb1a9;stroke-width:.8");
  const poleW = width / xs.length;
  const xb = xsBottom || xs;
  xs.forEach((x, i) => {
    rect(x - 10, 3, 20, 6, 2, "fill:#262928");           // entrada de cable (arriba)
    if (!xsBottom) rect(x - 10, height - 9, 20, 6, 2, "fill:#262928");  // entrada de cable (abajo)
    if (i > 0) line(i * poleW, 52, i * poleW, height - 52, "#b5b8b0", 1);
    if (i > 0) line(i * poleW + 1, 52, i * poleW + 1, height - 52, "#ffffff", .8);
  });
  if (xsBottom) for (const x of xsBottom) rect(x - 10, height - 9, 20, 6, 2, "fill:#262928");
  for (const [row, list] of [[ys[0], xs], [ys[1], xb]]) {
    for (const x of list) {
      const c = svgElement("circle", { cx: x, cy: row, r: 11 });
      c.setAttribute("style", "fill:url(#mcb-screw);stroke:#4a514b;stroke-width:1.6");
      g.append(c);
      line(x - 6, row, x + 6, row, "#1d221f", 2.6);
      line(x, row - 6, x, row + 6, "#1d221f", 2.6);
    }
  }
  xs.forEach((x, i) => {
    text(x, 45, top[i], "fill:#3d443f;font:700 7px 'Segoe UI',sans-serif");
  });
  xb.forEach((x, i) => {
    text(x, height - 37, bottom[i], "fill:#3d443f;font:700 7px 'Segoe UI',sans-serif");
  });
  // impresiones y maneta
  const cx = width / 2;
  if (dps) {
    text(cx, 80, "DPS", "fill:#1f2326;font:800 28px 'Segoe UI',Arial,sans-serif;letter-spacing:1px");
    rect(cx - 36, 88, 72, 15, 3, "fill:none;stroke:#2c3135;stroke-width:1.1");
    text(cx, 99, `Tipo 2 · ${dps.kA} kA`, "fill:#1f2326;font:700 9px 'Segoe UI',sans-serif");
    text(cx, 115, "PROTECTOR DE SOBRETENSIONES", "fill:#4a514c;font:600 5.6px 'Segoe UI',sans-serif");
    text(cx, 124, "IEC 61643-11 · Uc 275 V~", "fill:#4a514c;font:600 6px 'Segoe UI',sans-serif");
    // cartuchos enchufables (uno por polo) con su ventanilla indicadora: verde = protector en buen estado
    const cw = width / xs.length;
    xs.forEach((x, i) => {
      rect(i * cw + 6, 134, cw - 12, 66, 5, "fill:#eef1ec;stroke:#9aa098;stroke-width:1.2");
      rect(i * cw + 12, 142, cw - 24, 10, 2, "fill:#2fb552;stroke:#176b30;stroke-width:1");
      rect(i * cw + 16, 160, cw - 32, 28, 3, "fill:#d9ddd6;stroke:#b0b5ad;stroke-width:.8");
      line(i * cw + 20, 166, i * cw + cw - 20, 166, "#aeb3aa", 1); line(i * cw + 20, 172, i * cw + cw - 20, 172, "#aeb3aa", 1); line(i * cw + 20, 178, i * cw + cw - 20, 178, "#aeb3aa", 1);
    });
    text(cx, 214, "OK", "fill:#2a9d4b;font:700 8px 'Segoe UI',sans-serif");
    group.append(g);
    return;
  }
  if (diff) {
    text(cx, 82, diff.mA, "fill:#1f2326;font:800 24px 'Segoe UI',Arial,sans-serif");
    rect(cx - 26, 90, 52, 15, 3, "fill:none;stroke:#2c3135;stroke-width:1.1");
    text(cx, 101, `${diff.amps} A · AC`, "fill:#1f2326;font:700 9.5px 'Segoe UI',sans-serif");
    text(cx, 117, "INTERRUPTOR DIFERENCIAL", "fill:#4a514c;font:600 6.3px 'Segoe UI',sans-serif");
    text(cx, 126, "IEC 61008-1 · 230/400 V~", "fill:#4a514c;font:600 6.3px 'Segoe UI',sans-serif");
    // botón de prueba azul
    const bx = xs.length > 2 ? xs[xs.length - 2] : xs[xs.length - 1];
    rect(bx - 15, 134, 30, 20, 4, "fill:#2d6fb5;stroke:#143b66;stroke-width:1.2");
    text(bx, 148, "T", "fill:#fff;font:800 11px 'Segoe UI',sans-serif");
    // maneta de un solo módulo (el primero)
    const lw = poleW - 8;
    rect(4, 158, lw + 4, 56, 5, "fill:#151718;stroke:#0b0c0d;stroke-width:1");
    const hy = closed ? 160 : 186;
    rect(6, hy, lw, 26, 4, "fill:url(#mcb-lever);stroke:#050606;stroke-width:1");
    for (const dy of [5, 10, 15]) line(10, hy + dy, lw - 2, hy + dy, "#4b5054", 1);
    rect(6 + lw / 2 - 9, hy + (closed ? 19 : 3), 18, 4, 1.5, closed ? "fill:#e0392f" : "fill:#2fb552");
    text(lw / 2 + 6, 156, "I", "fill:#c23a30;font:700 8px 'Segoe UI',sans-serif");
    text(lw / 2 + 6, 224, "O", "fill:#2a9d4b;font:700 8px 'Segoe UI',sans-serif");
    // ventanilla indicadora
    rect(width - 28, 170, 20, 12, 2, closed ? "fill:#e0392f;stroke:#222" : "fill:#2fb552;stroke:#222");
    group.append(g);
    return;
  }
  text(cx, 92, `${curve}${rated || ""}`, "fill:#1f2326;font:800 29px 'Segoe UI',Arial,sans-serif;letter-spacing:.5px");
  rect(cx - 24, 100, 48, 15, 3, "fill:none;stroke:#2c3135;stroke-width:1.1");
  text(cx, 111, "4500", "fill:#1f2326;font:700 10px 'Segoe UI',sans-serif");
  text(cx, 127, `IEC 60898-1 · ${width > 150 ? "400" : "230"} V~`, "fill:#4a514c;font:600 6.3px 'Segoe UI',sans-serif");
  rect(6, 134, width - 12, 62, 5, "fill:#151718;stroke:#0b0c0d;stroke-width:1");
  const handleY = closed ? 138 : 166;
  rect(9, handleY, width - 18, 26, 4, "fill:url(#mcb-lever);stroke:#050606;stroke-width:1");
  for (const dy of [5, 10, 15]) line(16, handleY + dy, width - 16, handleY + dy, "#4b5054", 1);
  rect(width / 2 - 11, handleY + (closed ? 19 : 3), 22, 4, 1.5, closed ? "fill:#e0392f" : "fill:#2fb552");
  text(width - 12, 148, "I", "fill:#ff6a5e;font:700 8px 'Segoe UI',sans-serif");
  text(width - 12, 192, "O", "fill:#52d777;font:700 8px 'Segoe UI',sans-serif");
  group.append(g);
}

function drawDPS(group, device) {
  const tri = device.type === "dps4";
  const info = { kA: device.kA || 10 };
  if (tri) drawMCB(group, { width: 208, height: 254, closed: true, xs: [26, 78, 130, 182], xsBottom: [104], ys: [23, 231], ariaPoles: "DPS tetrapolar", top: ["L1", "L2", "L3", "N"], bottom: ["PE"], dps: info });
  else drawMCB(group, { width: 104, height: 254, closed: true, xs: [26, 78], xsBottom: [52], ys: [23, 231], ariaPoles: "DPS bipolar", top: ["L", "N"], bottom: ["PE"], dps: info });
}

function drawProtection4(group, device, isDifferential) {
  const { width, height } = geometry[device.type];
  const closed = Boolean(device.closed);
  addText(group, width / 2, -9, device.name, "device-label");
  if (!isDifferential) {
    drawMCB(group, {
      width, height, closed, xs: [26, 78, 130, 182], ys: [23, 231], ariaPoles: "tetrapolar",
      top: ["1", "3", "5", "N"], bottom: ["2", "4", "6", "N"], rated: amperes(device),
    });
    addRect(group, width / 2 - 30, height + 1, 60, 14, `protection-state-bg${closed ? " is-closed" : ""}`, 7);
    addText(group, width / 2, height + 11, closed ? "CERRADO" : "ABIERTO", `protection-state${closed ? " is-closed" : ""}`);
    return;
  }
  drawMCB(group, {
    width, height, closed, xs: [26, 78, 130, 182], ys: [23, 231], ariaPoles: "tetrapolar diferencial",
    top: ["L1", "L2", "L3", "N"], bottom: ["L1", "L2", "L3", "N"], diff: diffInfo(device.name),
  });
  addRect(group, width / 2 - 30, height + 1, 60, 14, `protection-state-bg${closed ? " is-closed" : ""}`, 7);
  addText(group, width / 2, height + 11, closed ? "CERRADO" : "ABIERTO", `protection-state${closed ? " is-closed" : ""}`);
}

function drawMeter(group) {
  const { width, height } = geometry.meter;
  addText(group, width / 2, -9, "MEDIDOR MONOFÁSICO", "device-label");
  group.append(svgElement("image", {
    href: "./assets/medidor-monofasico.webp",
    x: 0,
    y: 0,
    width,
    height,
    preserveAspectRatio: "none",
    role: "img",
    "aria-label": "Imagen de un medidor monofásico electrónico",
  }));
}

function drawPanel(parent) {
  const supply = svgElement("g", { class: "supply-assembly" });
  const tri = Boolean(state.layout?.tri);
  addRect(supply, 164, 24, tri ? 292 : 212, 284, "panel-cabinet", 9);
  addText(supply, 180, 39, tri ? "CAJA DEL MEDIDOR" : "CAJA DEL MEDIDOR", "panel-heading", "start");
  // con diferencial en el principal, el marco del tablero se ensancha para contenerlo
  const conDif = state.devices.some(({ id }) => id === "difprin");
  const masAncho = conDif ? (tri ? 210 : 40) : 0;
  addRect(supply, tri ? 480 : 470, 24, (tri ? 260 : 320) + masAncho, 310, "panel-cabinet", 9);
  addRect(supply, tri ? 491 : 483, 48, (tri ? 238 : 294) + masAncho, 272, "panel-backplate", 4);
  addText(supply, tri ? 492 : 482, 39, "TABLERO PRINCIPAL", "panel-heading", "start");
  addRect(supply, tri ? 496 : 490, 190, (tri ? 226 : 280) + masAncho, 24, "din-rail", 3);
  parent.append(supply);
  const group = svgElement("g", {
    class: "panel-assembly",
    transform: "translate(0 340)",
    "aria-label": "Tablero seccional con protecciones sobre riel DIN",
  });
  const cabinetWidth = state.layout?.panelWidth || 950;
  const rows = state.layout?.panelRows || 1;
  const extra = (rows - 1) * 340;
  // Gabinete metálico con frente, bisagras y cerradura; fondo de montaje (placa) y una fila de riel DIN por cada hilera de protecciones.
  addRect(group, 24, 24, cabinetWidth, 386 + extra, "panel-cabinet", 9);
  addRect(group, 40, 45, cabinetWidth - 32, 345 + extra, "panel-backplate", 4);
  addText(group, 60, 39, rows > 1 ? `TABLERO SECCIONAL · ${rows} FILAS DE RIEL` : "TABLERO SECCIONAL", "panel-heading", "start");
  addText(group, 60, 57, "PROTECCIONES · VISTA DIDÁCTICA", "panel-subtitle", "start");
  for (const y of [70, 160, 250 + extra]) addRect(group, 18, y, 8, 34, "panel-hinge", 2);
  addRect(group, cabinetWidth + 20, 190 + extra / 2, 8, 44, "panel-lock", 3);
  for (let r = 0; r < rows; r += 1) {
    const dy = r * 340;
    addRect(group, 72, 195 + dy, cabinetWidth - 80, 24, "din-rail", 3);
    for (let x = 82; x <= cabinetWidth - 24; x += 24) addRect(group, x, 204 + dy, 7, 5, "din-rail-hole", 2);
    addText(group, cabinetWidth + 10, 160 + dy, `RIEL ${r + 1}`, "panel-subtitle", "end");
    addRect(group, 52, 370 + dy, cabinetWidth - 60, 15, "panel-wire-duct", 3);
    for (let x = 66; x <= cabinetWidth - 30; x += 18) addLine(group, x, 373 + dy, x, 382 + dy, "panel-duct-slot");
  }
  for (const [x, y] of [[34, 34], [cabinetWidth + 14, 34], [34, 400 + extra], [cabinetWidth + 14, 400 + extra]]) {
    addCircle(group, x, y, 3, "panel-fastener");
  }
  parent.append(group);
}

// Calibre que se lee en la térmica: el del nombre, el del plano o el del tablero de práctica.
const AMPERES_PRACTICA = { main: 25, principal: 25, "breaker-iluminacion": 10 };
function amperes(device) {
  return ratedFromName(device.name) || String(device.amps || AMPERES_PRACTICA[device.id] || "");
}

function drawBreaker(group, device) {
  const { width, height } = geometry.breaker;
  addText(group, width / 2, -9, device.name, "device-label");
  drawProtection(group, width, height, device.closed, false, amperes(device));
}

function drawDifferential(group, device) {
  const { width, height } = geometry.differential;
  addText(group, width / 2, -9, device.name, "device-label");
  group.__nombre = device.amps ? `${device.amps} A ${device.name}` : device.name;
  drawProtection(group, width, height, device.closed, true);
}

function diffInfo(name) {
  const t = String(name || "");
  const amps = (/(\d+)\s*A\b/.exec(t) || [])[1] || "25";
  const ma = (/(\d+)\s*mA/.exec(t) || [])[1] || "30";
  return { amps, mA: `${ma} mA` };
}

function ratedFromName(name) {
  const m = /(\d+)\s*A\b/.exec(String(name || ""));
  return m ? m[1] : "";
}

function drawProtection(group, width, height, closed, isDifferential, rated = "") {
  if (!isDifferential) {
    drawMCB(group, {
      width, height, closed, xs: [26, 78], ys: [23, 231], ariaPoles: "bipolar",
      top: ["1", "3"], bottom: ["2", "4"], rated,
    });
    addRect(group, width / 2 - 30, height + 1, 60, 14, `protection-state-bg${closed ? " is-closed" : ""}`, 7);
    addText(group, width / 2, height + 11, closed ? "CERRADO" : "ABIERTO", `protection-state${closed ? " is-closed" : ""}`);
    return;
  }
  drawMCB(group, {
    width, height, closed, xs: [27, 87], ys: [19, 240], ariaPoles: "bipolar diferencial",
    top: ["N", "1"], bottom: ["N", "2"], diff: diffInfo(group.__nombre || ""),
  });
  addRect(group, width / 2 - 30, height + 1, 60, 14, `protection-state-bg${closed ? " is-closed" : ""}`, 7);
  addText(group, width / 2, height + 11, closed ? "CERRADO" : "ABIERTO", `protection-state${closed ? " is-closed" : ""}`);
  return;
}

function drawWallSwitch(group, device) {
  const isCombination = device.type === "combination";
  const width = geometry[device.type].width;
  const height = geometry[device.type].height;
  addText(group, width / 2, -9, device.name, "device-label");
  drawWallPlate(
    group,
    width,
    height,
    isCombination ? "COMB." : device.closed ? "ON" : "OFF",
    Boolean(device.closed || device.position),
  );
}

function drawCrossSwitch(group, device) {
  const { width, height } = geometry.cross;
  addText(group, width / 2, -9, device.name, "device-label");
  drawWallPlate(group, width, height, "CRUZ", device.position);
}

function drawWallPlate(group, width, height, marking, isOn) {
  const rockerX = width / 2 - 15;
  addRect(group, 5, 0, width - 10, height - 5, "switch-plate", 6);
  addCircle(group, width / 2, 8, 1.8, "plate-screw");
  addLine(group, width / 2 - 1, 8, width / 2 + 1, 8, "screw-slot");
  addCircle(group, width / 2, height - 13, 1.8, "plate-screw");
  addLine(
    group,
    width / 2 - 1,
    height - 13,
    width / 2 + 1,
    height - 13,
    "screw-slot",
  );
  addRect(group, rockerX - 3, 17, 36, 44, "rocker-well", 5);
  addRect(
    group,
    rockerX,
    19,
    30,
    40,
    `switch-rocker${isOn ? " is-on" : ""}`,
    5,
  );
  addLine(group, rockerX + 4, 23, rockerX + 26, 23, "rocker-highlight");
  addLine(group, rockerX + 4, 55, rockerX + 26, 55, "rocker-highlight");
  addText(group, width / 2, height - 2, marking, "device-marking");
}

function drawFan(group, device, isOn) {
  const { width } = geometry.lamp;
  group.classList.toggle("lamp-group", true);
  group.classList.toggle("is-on", isOn);
  addText(group, width / 2, -9, device.name, "device-label");
  group.append(svgElement("circle", { cx: width / 2, cy: 70, r: 60, class: "lamp-glow" }));
  if (device.extractor) addCircle(group, width / 2, 70, 56, "fan-housing");
  // tres aspas a 120° y cubo central (ventilador de techo)
  for (const deg of [-20, 100, 220]) {
    const blade = device.extractor
      ? svgElement("ellipse", { cx: width / 2 + 22, cy: 70, rx: 21, ry: 8.5, class: "fan-blade" })
      : svgElement("ellipse", { cx: width / 2 + 31, cy: 70, rx: 30, ry: 12, class: "fan-blade" });
    blade.setAttribute("transform", `rotate(${deg} ${width / 2} 70)`);
    group.append(blade);
  }
  addCircle(group, width / 2, 70, device.fanLight ? 15 : 11, device.fanLight ? "fan-hub fan-hub-light" : "fan-hub");
  if (device.fanLight) {
    addLine(group, width / 2 - 8, 62, width / 2 + 8, 78, "fan-x");
    addLine(group, width / 2 - 8, 78, width / 2 + 8, 62, "fan-x");
  }
  addCircle(group, width / 2, 70, 4, "lamp-state-dot");
  addRect(group, 43, 140, 18, 8, "lamp-contact", 3);
}

function drawLamp(group, device, isOn) {
  if (device.fan) return drawFan(group, device, isOn);
  const { width } = geometry.lamp;
  group.classList.toggle("lamp-group", true);
  group.classList.toggle("is-on", isOn);
  addText(group, width / 2, -9, device.name, "device-label");
  group.append(svgElement("circle", { cx: width / 2, cy: 52, r: 52, class: "lamp-glow" }));
  group.append(
    svgElement("path", {
      d: "M52 8c-21 0-36 16-36 38 0 18 9 30 19 41 4 5 6 10 6 16h22c0-6 2-11 6-16 10-11 19-23 19-41C88 24 73 8 52 8Z",
      class: "lamp-bulb",
    }),
  );
  addRect(group, 38, 101, 28, 11, "lamp-neck", 4);
  group.append(
    svgElement("path", {
      d: "M36 108h32l4 10-3 15-6 9H41l-6-9-3-15 4-10Z",
      class: "lamp-screw",
    }),
  );
  for (const y of [114, 120, 126, 132, 138]) {
    addLine(group, 35, y, 69, y, "lamp-thread");
  }
  addRect(group, 27, 118, 9, 8, "lamp-side-contact", 2);
  addCircle(group, 32, 122, 2.5, "lamp-side-rivet");
  addRect(group, 43, 140, 18, 8, "lamp-contact", 3);
  addCircle(group, width / 2, 97, 3, "lamp-state-dot");
}

function addCircle(parent, cx, cy, r, className, extra = {}) {
  parent.append(svgElement("circle", { cx, cy, r, class: className, ...extra }));
}

function terminalLabelPosition(point, terminalName, device) {
  if (device.type === "meter" || device.type === "meter3") {
    return { x: point.x, y: point.y + 17, anchor: "middle" };
  }
  if (PROTECTION_TYPES.has(device.type)) {
    const isInput = point.y < geometry[device.type].height / 2;
    return {
      x: point.x,
      y: point.y + (isInput ? -10 : -12),
      anchor: "middle",
    };
  }
  if (device.type === "lamp") {
    if (terminalName === "neutral") {
      return {
        x: point.x - 9,
        y: point.y + 3,
        anchor: "end",
      };
    }
    return {
      x: point.x,
      y: point.y + 15,
      anchor: "middle",
    };
  }
  const isLeft =
    point.x === 0 ||
    (device.type === "combination" && device.flipped && point.x === 0);
  return {
    x: point.x + (isLeft ? -8 : 8),
    y: point.y + 3,
    anchor: isLeft ? "end" : "start",
  };
}

function drawTerminals(group, device) {
  const points = terminalOffsets(device);
  for (const terminalName of getTerminalNames(device.type, device)) {
    const point = points[terminalName];
    const reference = terminalReference(device.id, terminalName);
    const circle = svgElement("circle", {
      cx: point.x,
      cy: point.y,
      r: PROTECTION_TYPES.has(device.type) ? 11 : 6,
      class: `terminal${PROTECTION_TYPES.has(device.type) ? " photo-terminal" : ""}${selectedTerminal === reference ? " is-selected" : ""}`,
      "data-terminal-ref": reference,
      role: "button",
      tabindex: 0,
      "aria-label": `Terminal ${(shortTerminalNames[terminalName] || "N")} de ${device.name}`,
    });
    group.append(circle);
    const label = terminalLabelPosition(point, terminalName, device);
    group.append(
      svgElement(
        "text",
        {
          x: label.x,
          y: label.y,
          class: "terminal-label",
          "text-anchor": label.anchor,
        },
        (shortTerminalNames[terminalName] || "N"),
      ),
    );
  }
}

function pathForWire(wire) {
  const first = terminalFromReference(wire.from);
  const second = terminalFromReference(wire.to);
  const firstDevice = state.devices.find(({ id }) => id === first.deviceId);
  const secondDevice = state.devices.find(({ id }) => id === second.deviceId);
  if (!firstDevice || !secondDevice) return "";

  const points = [
    terminalPoint(firstDevice, first.terminalName),
    ...wire.via,
    terminalPoint(secondDevice, second.terminalName),
  ];
  if (wire.curved && points.length === 2) {
    const [start, end] = points;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const length = Math.hypot(dx, dy);
    if (length === 0) return `M${start.x},${start.y}`;

    let normalX = -dy / length;
    let normalY = dx / length;
    if (
      Math.abs(dx) >= Math.abs(dy)
        ? normalY > 0
        : normalX < 0
    ) {
      normalX *= -1;
      normalY *= -1;
    }

    const offset = Math.min(96, Math.max(42, length * 0.22), length * 0.4);
    const firstControl = {
      x: start.x + dx / 3 + normalX * offset,
      y: start.y + dy / 3 + normalY * offset,
    };
    const secondControl = {
      x: start.x + (dx * 2) / 3 + normalX * offset,
      y: start.y + (dy * 2) / 3 + normalY * offset,
    };
    return `M${start.x},${start.y} C${firstControl.x},${firstControl.y} ${secondControl.x},${secondControl.y} ${end.x},${end.y}`;
  }

  if (wire.curved && points.length > 2) {
    let path = `M${points[0].x},${points[0].y}`;
    for (let index = 1; index < points.length - 1; index += 1) {
      const previous = points[index - 1];
      const corner = points[index];
      const next = points[index + 1];
      const beforeLength = Math.hypot(corner.x - previous.x, corner.y - previous.y);
      const afterLength = Math.hypot(next.x - corner.x, next.y - corner.y);
      let radius = Math.min(34, beforeLength * 0.42, afterLength * 0.42);
      // Junto al borne el cable tiene que llegar derecho: la curva termina antes de la puntera.
      if (index === 1) radius = Math.min(radius, Math.max(4, beforeLength - 32));
      if (index === points.length - 2) radius = Math.min(radius, Math.max(4, afterLength - 32));
      if (radius === 0) {
        path += ` L${corner.x},${corner.y}`;
        continue;
      }

      const before = {
        x: corner.x + ((previous.x - corner.x) * radius) / beforeLength,
        y: corner.y + ((previous.y - corner.y) * radius) / beforeLength,
      };
      const after = {
        x: corner.x + ((next.x - corner.x) * radius) / afterLength,
        y: corner.y + ((next.y - corner.y) * radius) / afterLength,
      };
      path += ` L${before.x},${before.y} Q${corner.x},${corner.y} ${after.x},${after.y}`;
    }
    const end = points[points.length - 1];
    return `${path} L${end.x},${end.y}`;
  }

  return points
    .map((point, index) => `${index === 0 ? "M" : "L"}${point.x},${point.y}`)
    .join(" ");
}

function renderWires(views = null, lampStates = null) {
  const circuitViews =
    views ||
    Object.fromEntries(
      getCircuits(state).map((circuit) => [
        circuit.id,
        getCircuitView(state, circuit.id),
      ]),
    );
  const allLampStates = lampStates || getLampStates(state);
  const anyLampOn = Object.values(allLampStates).some(Boolean);
  elements.wireHitLayer.replaceChildren();
  elements.wireLayer.replaceChildren();

  for (const wire of state.wires) {
    const first = terminalFromReference(wire.from);
    const second = terminalFromReference(wire.to);
    const firstDevice = state.devices.find(({ id }) => id === first.deviceId);
    const secondDevice = state.devices.find(({ id }) => id === second.deviceId);
    if (!firstDevice || !secondDevice) continue;
    const path = pathForWire(wire);
    const live =
      wire.circuitId === "general"
        ? anyLampOn
        : Boolean(circuitViews[wire.circuitId]?.lampOn);
    const hitArea = svgElement("path", {
      d: path,
      class: "wire-hit-area",
      "data-wire-id": wire.id,
      "aria-label": "Seleccionar conexión para curvarla o quitarla",
    });
    const visible = svgElement("path", {
      d: path,
      class: `wire wire-${wire.kind}${live ? " is-live" : ""}${selectedWireId === wire.id ? " is-selected" : ""}`,
    });
    elements.wireHitLayer.append(hitArea);
    elements.wireLayer.append(visible);
    if (selectedWireId === wire.id) {
      const bends =
        wire.via.length > 0
          ? wire.via.map((point, index) => ({ point, index }))
          : (() => {
              const start = terminalPoint(firstDevice, first.terminalName);
              const end = terminalPoint(secondDevice, second.terminalName);
              return [{
                point: { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 },
                index: 0,
              }];
            })();
      for (const { point, index } of bends) {
        elements.wireLayer.append(
          svgElement("circle", {
            cx: point.x,
            cy: point.y,
            r: 8,
            class: "wire-bend-handle",
            "data-wire-id": wire.id,
            "data-wire-bend": index,
            role: "slider",
            tabindex: 0,
            "aria-label": "Arrastrar para mover la curva del cable",
          }),
        );
      }
    }
  }
  if (selectedTerminal && draftWirePoints.length > 0) {
    const { deviceId, terminalName } = terminalFromReference(selectedTerminal);
    const device = state.devices.find(({ id }) => id === deviceId);
    const points = [terminalPoint(device, terminalName), ...draftWirePoints];
    elements.wireLayer.append(svgElement("polyline", {
      points: points.map(({ x, y }) => `${x},${y}`).join(" "),
      class: "wire-draft",
    }));
    for (const point of draftWirePoints) {
      elements.wireLayer.append(svgElement("circle", {
        cx: point.x, cy: point.y, r: 6, class: "wire-draft-point",
      }));
    }
  }
}

function renderDevices(lampStates, loadStates) {
  elements.deviceLayer.replaceChildren();
  for (const device of state.devices) {
    if (device.type === "lamp") continue;
    elements.deviceLayer.append(componentGroup(device, lampStates, loadStates));
  }
}

function renderLamps(lampStates) {
  elements.lampLayer.replaceChildren();
  for (const device of state.devices) {
    if (device.type === "lamp") {
      elements.lampLayer.append(componentGroup(device, lampStates));
    }
  }
}

function renderLampConnectionStubs(views = null, lampStates = null) {
  elements.lampConnectionLayer.replaceChildren();
  const circuitViews =
    views ||
    Object.fromEntries(
      getCircuits(state).map((circuit) => [
        circuit.id,
        getCircuitView(state, circuit.id),
      ]),
    );
  const allLampStates = lampStates || getLampStates(state);
  const anyLampOn = Object.values(allLampStates).some(Boolean);

  for (const wire of state.wires) {
    const first = terminalFromReference(wire.from);
    const second = terminalFromReference(wire.to);
    for (const [deviceRef, otherRef, from] of [
      [first, second, true],
      [second, first, false],
    ]) {
      const device = state.devices.find(({ id }) => id === deviceRef.deviceId);
      if (device?.type !== "lamp") continue;
      const otherDevice = state.devices.find(({ id }) => id === otherRef.deviceId);
      if (!otherDevice) continue;

      const point = terminalPoint(device, deviceRef.terminalName);
      const otherPoint = from
        ? wire.via[0] || terminalPoint(otherDevice, otherRef.terminalName)
        : wire.via[wire.via.length - 1] ||
          terminalPoint(otherDevice, otherRef.terminalName);
      const length = Math.hypot(otherPoint.x - point.x, otherPoint.y - point.y);
      if (length === 0) continue;
      const stubLength = Math.min(20, length);
      const endX = point.x + ((otherPoint.x - point.x) / length) * stubLength;
      const endY = point.y + ((otherPoint.y - point.y) / length) * stubLength;
      const live =
        wire.circuitId === "general"
          ? anyLampOn
          : Boolean(circuitViews[wire.circuitId]?.lampOn);
      elements.lampConnectionLayer.append(
        svgElement("path", {
          d: `M${point.x},${point.y} L${endX},${endY}`,
          class: `wire wire-${wire.kind}${live ? " is-live" : ""}${selectedWireId === wire.id ? " is-selected" : ""}`,
        }),
      );
    }
  }
}

function renderTerminalLayer() {
  elements.terminalLayer.replaceChildren();
  for (const device of state.devices) {
    const group = svgElement("g", {
      "data-device-terminals": device.id,
      transform: `translate(${device.x} ${device.y})`,
    });
    drawFerrules(group, device);
    drawTerminals(group, device);
    elements.terminalLayer.append(group);
  }
}

function seccionDeCable(wire) {
  const propia = state.circuits?.find(({ id }) => id === wire.circuitId)?.seccion;
  const s = propia || state.layout?.seccionLinea || "4";
  // La tierra nunca es menor de 2,5 mm².
  return wire.kind === "earth" && parseFloat(String(s).replace(",", ".")) < 2.5 ? "2,5" : s;
}

// Punteras (TIFF) en la punta de cada cable que entra a un borne; donde llegan dos juntos, una puntera doble.
function drawFerrules(group, device) {
  const porBorne = new Map();
  for (const wire of state.wires) {
    for (const [ref, vecino, otro] of [
      [wire.from, wire.via[0], wire.to],
      [wire.to, wire.via[wire.via.length - 1], wire.from],
    ]) {
      const { deviceId, terminalName } = terminalFromReference(ref);
      if (deviceId !== device.id) continue;
      let hacia = vecino;
      if (!hacia) {
        const o = terminalFromReference(otro);
        const d = state.devices.find(({ id }) => id === o.deviceId);
        if (!d) continue;
        hacia = terminalPoint(d, o.terminalName);
      }
      if (!porBorne.has(terminalName)) porBorne.set(terminalName, []);
      porBorne.get(terminalName).push({ hacia, kind: wire.kind, seccion: seccionDeCable(wire) });
    }
  }
  for (const [nombre, cables] of porBorne) {
    const punto = terminalPoint(device, nombre);
    const x = punto.x - device.x, y = punto.y - device.y;
    const direcciones = new Map();
    for (const c of cables) {
      // El primer tramo es recto: se redondea al eje más cercano.
      const dx = c.hacia.x - punto.x, dy = c.hacia.y - punto.y;
      const angulo = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 180) : (dy > 0 ? 90 : 270);
      direcciones.set(angulo, c.seccion);
    }
    const doble = cables.length > 1;
    for (const [angulo, seccion] of direcciones) {
      // Tubito metálico metido en el borne y capuchón plástico del color de la sección.
      const p = svgElement("g", { class: `ferrule${doble ? " is-twin" : ""}`, transform: `translate(${x} ${y}) rotate(${angulo})` });
      const m = doble ? 7 : 4.8;
      addRect(p, 3, -2.4, 11, 4.8, "ferrule-tube", 0.8);
      p.append(svgElement("path", {
        d: `M13,-3.2 L17,${-m} L26,${-m} L26,${m} L17,${m} L13,3.2 Z`,
        class: `ferrule-collar ferrule-s${String(seccion).replace(",", "")}`,
      }));
      group.append(p);
    }
  }
}

function plugPosition(device) {
  const socket = state.devices.find(({ id }) => id === device.plug.socketId);
  return socket ? { x: socket.x + 55, y: socket.y + 35 } : device.plug;
}

function renderPlugs() {
  elements.plugLayer.replaceChildren();
  for (const device of state.devices.filter(({ plug }) => plug)) {
    const point = plugPosition(device);
    const start = { x: device.x + geometry[device.type].width, y: device.y + 50 };
    elements.plugLayer.append(svgElement("path", {
      d: `M${start.x},${start.y} C${start.x + 40},${start.y} ${point.x - 40},${point.y} ${point.x},${point.y}`,
      class: "plug-cord",
    }));
    const group = svgElement("g", {
      transform: `translate(${point.x} ${point.y}) scale(${1 / zoomScale})`,
      class: "plug",
      "data-plug": device.id,
      role: "button",
      "aria-label": `Ficha de ${device.name}. ${device.plug.socketId ? "Enchufada; arrastrá para desenchufar." : "Arrastrá hasta un tomacorriente."}`,
    });
    group.append(svgElement("title", {}, `Ficha de ${device.name}`));
    group.append(svgElement("rect", { x: -14, y: -14, width: 28, height: 28, class: "plug-hit-area" }));
    group.append(svgElement("rect", { x: -10, y: -9, width: 20, height: 20, rx: 5, class: "plug-body" }));
    for (const [x1, y1, x2, y2] of [[-5, -9, -8, -15], [5, -9, 8, -15], [0, -9, 0, -17]]) {
      group.append(svgElement("line", { x1, y1, x2, y2, class: "plug-pin" }));
    }
    if (device.plug.socketId) {
      group.append(svgElement("circle", { cx: 7, cy: 7, r: 3, class: "plug-connected" }));
    }
    elements.plugLayer.append(group);
  }
}

function socketAtPoint(point) {
  const matrix = elements.svg.getScreenCTM();
  const screen = (x, y) => ({
    x: matrix.a * x + matrix.c * y + matrix.e,
    y: matrix.b * x + matrix.d * y + matrix.f,
  });
  const target = screen(point.x, point.y);
  let closest = null;
  let bestDistance = Infinity;
  for (const device of state.devices.filter(({ type }) => type === "socket")) {
    const topLeft = screen(device.x, device.y);
    const bottomRight = screen(device.x + geometry.socket.width, device.y + geometry.socket.height);
    if (target.x < topLeft.x - 10 || target.x > bottomRight.x + 10 ||
        target.y < topLeft.y - 10 || target.y > bottomRight.y + 10) continue;
    const center = screen(device.x + 55, device.y + 50);
    const distance = Math.hypot(target.x - center.x, target.y - center.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      closest = device;
    }
  }
  return closest;
}

function contactReference(probe) {
  if (!probe.contact) return null;
  if (probe.contact.kind === "terminal") {
    const ref = terminalFromReference(probe.contact.ref);
    if (!state.devices.some(({ id }) => id === ref.deviceId)) {
      probe.contact = null;
      return null;
    }
    return probe.contact.ref;
  }
  const wire = state.wires.find(({ id }) => id === probe.contact.id);
  if (!wire) {
    probe.contact = null;
    return null;
  }
  return wire.from;
}

function probePosition(probe) {
  if (!contactReference(probe)) return { x: probe.x, y: probe.y };
  if (probe.contact.kind === "terminal") {
    const { deviceId, terminalName } = terminalFromReference(probe.contact.ref);
    const device = state.devices.find(({ id }) => id === deviceId);
    const point = terminalPoint(device, terminalName);
    probe.x = point.x;
    probe.y = point.y;
    return point;
  }
  const path = elements.wireHitLayer.querySelector(`[data-wire-id="${probe.contact.id}"]`);
  if (!path) return { x: probe.x, y: probe.y };
  const point = path.getPointAtLength(path.getTotalLength() * probe.contact.fraction);
  probe.x = point.x;
  probe.y = point.y;
  return { x: point.x, y: point.y };
}

function contactDescription(contact) {
  if (contact.kind === "wire") return `el cable ${contact.id}`;
  const { deviceId, terminalName } = terminalFromReference(contact.ref);
  const device = state.devices.find(({ id }) => id === deviceId);
  return `el borne ${(shortTerminalNames[terminalName] || "N")} de ${device.name}`;
}

function contactAtPoint(point, { onlyWires = false } = {}) {
  const matrix = elements.svg.getScreenCTM();
  const screenPoint = (x, y) => ({
    x: matrix.a * x + matrix.c * y + matrix.e,
    y: matrix.b * x + matrix.d * y + matrix.f,
  });
  const target = screenPoint(point.x, point.y);
  let closest = null;
  let distance = 18;
  for (const device of onlyWires ? [] : state.devices) {
    for (const terminalName of getTerminalNames(device.type, device)) {
      const point = terminalPoint(device, terminalName);
      const screen = screenPoint(point.x, point.y);
      const current = Math.hypot(target.x - screen.x, target.y - screen.y);
      if (current < distance) {
        distance = current;
        closest = { kind: "terminal", ref: terminalReference(device.id, terminalName) };
      }
    }
  }
  if (closest) return closest;
  distance = 12;
  for (const wire of state.wires) {
    const path = elements.wireHitLayer.querySelector(`[data-wire-id="${wire.id}"]`);
    if (!path) continue;
    const length = path.getTotalLength();
    const steps = Math.max(1, Math.ceil(length * zoomScale / 6));
    for (let i = 0; i <= steps; i++) {
      const point = path.getPointAtLength(length * i / steps);
      const screen = screenPoint(point.x, point.y);
      const current = Math.hypot(target.x - screen.x, target.y - screen.y);
      if (current < distance) {
        distance = current;
        closest = { kind: "wire", id: wire.id, fraction: i / steps };
      }
    }
  }
  return closest;
}

function meterResult() {
  if (meterMode === "current") {
    if (!meterWireId || !state.wires.some(({ id }) => id === meterWireId)) {
      meterWireId = null;
      return { display: "— A", help: "Seleccioná un cable para insertar el amperímetro en serie. Usá el zoom si hace falta." };
    }
    const result = measureCurrent(state, meterWireId);
    const wire = state.wires.find(({ id }) => id === meterWireId);
    const endpoint = (ref) => {
      const { deviceId, terminalName } = terminalFromReference(ref);
      const device = state.devices.find(({ id }) => id === deviceId);
      return `${device.name} (${(shortTerminalNames[terminalName] || "N")})`;
    };
    return result.error
      ? { display: "NO DISPONIBLE", help: result.error }
      : { display: `${result.value.toFixed(3)} A`, help: `En serie: ${endpoint(wire.from)} → ${endpoint(wire.to)}. Modelo ideal.` };
  }
  if (meterMode === "clamp") {
    if (!contactReference(clamp)) {
      return { display: "— A", help: "Arrastrá la pinza hasta un cable, o tocá el cable que querés medir." };
    }
    const result = measureCurrent(state, clamp.contact.id);
    return result.error
      ? { display: "NO DISPONIBLE", help: result.error }
      : { display: `${result.value.toFixed(2)} A`, help: "La pinza mide la corriente de un conductor sin cortar el circuito." };
  }
  const red = contactReference(probes.red);
  const black = contactReference(probes.black);
  if (!red || !black) {
    return { display: "—", help: "Arrastrá las puntas roja y negra hasta bornes o cables." };
  }
  const result = meterMode === "voltage"
    ? measureVoltage(state, red, black)
    : measureContinuity(state, red, black);
  if (result.error) return { display: "NO DISPONIBLE", help: result.error };
  return meterMode === "voltage"
    ? { display: `${result.value.toFixed(1)} V`, help: "Tensión alterna eficaz, modelo didáctico de 220 V." }
    : { display: result.value ? "CONTINUIDAD" : "SIN CONTINUIDAD", help: "Continuidad de conductores y contactos ideales; no mide resistencia de cargas." };
}

function renderMultimeter() {
  const result = meterResult();
  elements.meterReading.textContent = result.display;
  elements.floatingReading.textContent = result.display;
  elements.floatingHelp.textContent = result.help;
  elements.floatingMeter.hidden = !meterVisible;
  elements.meterHelp.textContent = meterMode === "clamp" && meterVisible ? "La lectura de la pinza sale en este visor." : result.help;
  elements.floatingTitle.textContent = meterMode === "clamp" ? "LECTURA PINZA" : "LECTURA MULTÍMETRO";
  // La pinza y el multímetro son dos instrumentos: cada uno tiene su botón y se usa uno a la vez.
  const conPinza = meterMode === "clamp" && meterVisible;
  elements.toggleMeter.textContent = meterVisible && meterMode !== "clamp" ? "Ocultar multímetro" : "Usar multímetro";
  elements.toggleClamp.textContent = conPinza ? "Quitar pinza" : "Usar pinza";
  elements.toggleClamp.setAttribute("aria-pressed", String(conPinza));
  elements.multimeterLayer.replaceChildren();
  if (!meterVisible) return;
  const layer = elements.multimeterLayer;
  addRect(layer, 990, 50, 165, 190, "instrument-body", 12);
  addText(layer, 1072, 70, "MULTÍMETRO", "instrument-text");
  addRect(layer, 1002, 81, 141, 40, "instrument-display", 3);
  addText(layer, 1072, 107, result.display.slice(0, 15), "instrument-text");
  addText(layer, 1072, 150, meterMode === "voltage" ? "V ~" : meterMode === "current" ? "A ~" : meterMode === "clamp" ? "PINZA A ~" : "CONT.", "instrument-text");
  if (meterMode === "clamp") {
    renderClamp(layer);
    return;
  }
  for (const [name, probe] of Object.entries(probes)) {
    const point = probePosition(probe);
    const startX = name === "red" ? 1115 : 1030;
    const scale = 1 / zoomScale;
    const side = name === "red" ? -12 : 12;
    const direction = point.y * zoomScale < 42 ? -1 : 1;
    const handleY = point.y - direction * 30 * scale;
    const handleX = point.x + side * scale;
    const leadPath = `M${startX},230 C${startX},280 ${handleX},${handleY + 45} ${handleX},${handleY}`;
    layer.append(svgElement("path", { d: leadPath, class: `probe-lead-halo ${name}` }));
    layer.append(svgElement("path", { d: leadPath, class: `probe-lead ${name}` }));
    const handle = svgElement("g", {
      transform: `translate(${point.x} ${point.y}) scale(${scale} ${direction * scale})`,
      class: "meter-probe",
      "data-probe": name,
      role: "button",
      "aria-label": `Punta ${name === "red" ? "roja" : "negra"}; arrastrar hasta un borne o cable`,
    });
    handle.append(svgElement("rect", {
      x: side - 11, y: -38, width: 22, height: 27, class: "probe-hit-area",
    }));
    handle.append(svgElement("rect", {
      x: side - 3.6, y: -31, width: 7.2, height: 21, rx: 3.4, class: `probe-handle ${name}`,
    }));
    handle.append(svgElement("path", {
      d: `M${side - 2.4},-11 L${side + 2.4},-11 L0,0 Z`, class: "probe-tip",
    }));
    handle.append(svgElement("rect", {
      x: side - 3.6, y: -17, width: 7.2, height: 3, rx: 1, class: `probe-grip ${name}`,
    }));
    layer.append(handle);
  }
}

// Solo el aro que abraza el cable, unido al multímetro; la lectura sale en el visor del multímetro.
function renderClamp(layer) {
  const point = probePosition(clamp);
  const scale = 1 / zoomScale; // mismo tamaño en pantalla con cualquier zoom
  const lead = `M1072,230 C1072,290 ${point.x},${point.y + 70} ${point.x},${point.y + 12 * scale}`;
  layer.append(svgElement("path", { d: lead, class: "probe-lead-halo black" }));
  layer.append(svgElement("path", { d: lead, class: "probe-lead black" }));
  const group = svgElement("g", {
    transform: `translate(${point.x} ${point.y}) scale(${scale})`,
    class: "meter-clamp",
    "data-clamp": "true",
    role: "button",
    "aria-label": "Pinza amperométrica; arrastrar hasta un cable",
  });
  group.append(svgElement("circle", { r: 16, class: "clamp-hit" }));
  group.append(svgElement("circle", { r: 10, class: "clamp-jaw" }));
  layer.append(group);
}

function renderPowerEditor() {
  const device = state.devices.find(({ id }) => id === selectedDeviceId);
  const editable = device && loadDefaults[device.type];
  elements.powerInput.disabled = !editable;
  elements.powerSave.disabled = !editable;
  elements.powerLabel.textContent = editable
    ? `${device.name}: potencia nominal (W)`
    : "Seleccioná una lámpara o carga";
  elements.powerInput.value = editable ? device.powerW : "";
}

function applyZoom(scale, keepCenter = false) {
  const previousScale = zoomScale;
  const centerX =
    (elements.viewport.scrollLeft + elements.viewport.clientWidth / 2) /
    previousScale;
  const centerY =
    (elements.viewport.scrollTop + elements.viewport.clientHeight / 2) /
    previousScale;
  zoomScale = Math.min(1.75, Math.max(0.15, scale));
  elements.svg.style.marginLeft = "0px";
  elements.svg.style.width = `${schematicDimensions.width * zoomScale}px`;
  elements.svg.style.height = `${schematicDimensions.height * zoomScale}px`;
  elements.zoomLabel.textContent = `${Math.round(zoomScale * 100)}%`;
  elements.zoomOut.disabled = zoomScale <= 0.15;
  elements.zoomIn.disabled = zoomScale >= 1.75;
  renderPlugs();
  renderMultimeter();

  if (keepCenter) {
    elements.viewport.scrollLeft =
      centerX * zoomScale - elements.viewport.clientWidth / 2;
    elements.viewport.scrollTop =
      centerY * zoomScale - elements.viewport.clientHeight / 2;
  } else {
    elements.viewport.scrollLeft = 0;
    elements.viewport.scrollTop = 0;
  }
}

function contentBounds() {
  // Zona realmente usada (dispositivos y tableros) para que "Ver todo" no deje espacio vacío.
  let x1 = Infinity, y1 = Infinity, x2 = 0, y2 = 0;
  state.devices.forEach((d) => {
    if (typeof d.x !== "number") return;
    x1 = Math.min(x1, d.x); y1 = Math.min(y1, d.y);
    x2 = Math.max(x2, d.x + 230); y2 = Math.max(y2, d.y + 260);
  });
  if (!isFinite(x1)) return { x: 0, y: 0, w: schematicDimensions.width, h: schematicDimensions.height };
  const pad = 40;
  x1 = Math.max(0, x1 - pad); y1 = Math.max(0, y1 - pad);
  return { x: x1, y: y1, w: Math.min(schematicDimensions.width, x2 + pad) - x1, h: Math.min(schematicDimensions.height, y2 + pad) - y1 };
}

let fitTodo = false; // «Ver todo» encuadra todo el esquema; por defecto se prioriza que se lea (ancho completo) y se recorre con el mouse.
function fitZoomToViewport() {
  const b = contentBounds();
  const widthScale = elements.viewport.clientWidth / b.w;
  const heightScale = elements.viewport.clientHeight / b.h;
  const todo = Math.min(widthScale, heightScale, 1);
  applyZoom(fitTodo ? todo : Math.max(todo, Math.min(widthScale, 0.55, 1)));
  const libre = elements.viewport.clientWidth - b.w * zoomScale;
  if (libre > 0) {
    elements.svg.style.marginLeft = `${Math.max(0, libre / 2 - b.x * zoomScale)}px`;
    elements.viewport.scrollLeft = 0;
  } else {
    elements.viewport.scrollLeft = Math.max(0, b.x * zoomScale);
  }
  elements.viewport.scrollTop = Math.max(0, b.y * zoomScale);
}

function render() {
  const isTri = state.devices.some(({ type }) => type === "source3");
  document.querySelectorAll(".legend-tri").forEach((el) => { el.hidden = !isTri; });
  const fault = resolveShortCircuit(state);
  state = fault.state;
  if (fault.detected) {
    elements.faultAlert.hidden = false;
    const protections = fault.tripped.map(({ name }) => name).join(", ");
    elements.faultMessage.textContent = fault.isolated
      ? `Se abrió: ${protections}. Quitá la conexión defectuosa antes de rearmar.`
      : `${protections ? `Se abrió: ${protections}. ` : ""}La falla no pudo aislarse con las termomagnéticas disponibles. Quitá la conexión defectuosa.`;
  }
  elements.dismissFault.disabled = !elements.faultAlert.hidden && hasShortCircuit(state);
  const views = Object.fromEntries(
    getCircuits(state).map((circuit) => [
      circuit.id,
      getCircuitView(state, circuit.id),
    ]),
  );
  const lampStates = getLampStates(state);
  const lightsOn = Object.values(lampStates).filter(Boolean).length;
  const lampCount = Object.keys(lampStates).length;

  const faultActive = hasShortCircuit(state);
  elements.simulationStatus.dataset.state = faultActive || !elements.faultAlert.hidden ? "fault" : lightsOn > 0 ? "on" : "off";
  elements.houseStatus.textContent =
    faultActive
      ? "Cortocircuito no aislado"
      : !elements.faultAlert.hidden
        ? "Protección disparada"
      : lightsOn === 0
      ? "Simulación lista · luces apagadas"
      : `${lightsOn} de ${lampCount} lámparas encendidas`;

  elements.panelLayer.replaceChildren();
  drawPanel(elements.panelLayer);
  renderDevices(lampStates, getLoadStates(state));
  renderWires(views, lampStates);
  renderLamps(lampStates);
  renderLampConnectionStubs(views, lampStates);
  renderTerminalLayer();
  renderPlugs();
  renderMultimeter();
  renderPowerEditor();
  elements.editorHint.textContent = hintMessage;
  const selectedWire = state.wires.find(({ id }) => id === selectedWireId);
  elements.curveWire.disabled = !selectedWire;
  elements.curveWire.textContent = selectedWire?.curved
    ? "Enderezar cable"
    : "Curvar cable";
  elements.curveWire.setAttribute("aria-pressed", String(Boolean(selectedWire?.curved)));
  elements.removeWire.disabled = !selectedWire;
  elements.cancelWire.disabled = !selectedTerminal;
  elements.svg.classList.toggle("is-connecting", Boolean(selectedTerminal));
}

function setHint(message) {
  hintMessage = message;
  elements.editorHint.textContent = message;
}

function clearDraftWire() {
  selectedTerminal = null;
  draftWirePoints = [];
}

function cancelDraftWire() {
  clearDraftWire();
  setHint("Trazado de cable cancelado.");
  render();
}

function handleTerminalSelection(reference) {
  selectedDeviceId = null;
  selectedWireId = null;
  if (!selectedTerminal) {
    selectedTerminal = reference;
    draftWirePoints = [];
    const { deviceId, terminalName } = terminalFromReference(reference);
    const device = state.devices.find(({ id }) => id === deviceId);
    setHint(
      `Terminal ${(shortTerminalNames[terminalName] || "N")} de ${device.name} seleccionado. Marcá puntos en el esquema y elegí el borne de destino.`,
    );
    render();
    elements.svg.focus({ preventScroll: true });
    return;
  }

  if (selectedTerminal === reference) {
    cancelDraftWire();
    return;
  }

  try {
    state = connectTerminals(state, selectedTerminal, reference, draftWirePoints);
    clearDraftWire();
    selectedWireId = null;
    setHint("Conexión agregada. Probá las llaves para ver cómo responde el circuito.");
    render();
  } catch (error) {
    setHint(error.message);
  }
}

function toSchematicPoint(event) {
  const point = elements.svg.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;
  return point.matrixTransform(elements.svg.getScreenCTM().inverse());
}

function pointerDown(event) {
  if (event.target.closest("[data-clamp]")) {
    event.preventDefault();
    clearDraftWire();
    const position = probePosition(clamp);
    const pointer = toSchematicPoint(event);
    Object.assign(clamp, { x: position.x, y: position.y, contact: null });
    drag = { kind: "clamp", pointerId: event.pointerId, offsetX: pointer.x - position.x, offsetY: pointer.y - position.y };
    if (event.isTrusted && elements.svg.setPointerCapture) elements.svg.setPointerCapture(event.pointerId);
    return;
  }
  const probe = event.target.closest("[data-probe]");
  if (probe) {
    event.preventDefault();
    clearDraftWire();
    const name = probe.dataset.probe;
    const position = probePosition(probes[name]);
    const pointer = toSchematicPoint(event);
    probes[name].x = position.x;
    probes[name].y = position.y;
    probes[name].contact = null;
    meterWireId = null;
    drag = {
      kind: "probe", name, pointerId: event.pointerId,
      offsetX: pointer.x - position.x, offsetY: pointer.y - position.y,
    };
    if (event.isTrusted && elements.svg.setPointerCapture) {
      elements.svg.setPointerCapture(event.pointerId);
    }
    return;
  }
  const plug = event.target.closest("[data-plug]");
  if (plug) {
    event.preventDefault();
    const device = state.devices.find(({ id }) => id === plug.dataset.plug);
    const position = plugPosition(device);
    const pointer = toSchematicPoint(event);
    selectedDeviceId = device.id;
    selectedWireId = null;
    clearDraftWire();
    drag = {
      kind: "plug", deviceId: device.id, pointerId: event.pointerId,
      offsetX: pointer.x - position.x, offsetY: pointer.y - position.y,
      startClientX: event.clientX, startClientY: event.clientY, moved: false,
    };
    if (event.isTrusted && elements.svg.setPointerCapture) {
      elements.svg.setPointerCapture(event.pointerId);
    }
    return;
  }
  const terminal = event.target.closest("[data-terminal-ref]");
  if (terminal) {
    event.preventDefault();
    handleTerminalSelection(terminal.dataset.terminalRef);
    return;
  }

  if (selectedTerminal) {
    drag = {
      kind: "draft-point",
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      point: toSchematicPoint(event),
      moved: false,
    };
    return;
  }

  const bendHandle = event.target.closest("[data-wire-bend]");
  if (bendHandle) {
    event.preventDefault();
    selectedWireId = bendHandle.dataset.wireId;
    selectedDeviceId = null;
    clearDraftWire();
    drag = {
      kind: "wire-bend",
      wireId: selectedWireId,
      bendIndex: Number(bendHandle.dataset.wireBend),
      pointerId: event.pointerId,
    };
    if (event.isTrusted && elements.svg.setPointerCapture) {
      elements.svg.setPointerCapture(event.pointerId);
    }
    return;
  }

  const wire = event.target.closest("[data-wire-id]");
  if (wire) {
    selectedWireId = wire.dataset.wireId;
    selectedDeviceId = null;
    clearDraftWire();
    if (meterMode === "current") selectCurrentWire(selectedWireId);
    if (meterMode === "clamp" && meterVisible) clamp.contact = contactAtPoint(toSchematicPoint(event), { onlyWires: true });
    setHint(meterMode === "current"
      ? "Amperímetro insertado virtualmente en el cable seleccionado."
      : meterMode === "clamp" && clamp.contact ? "Pinza colocada en el cable."
      : "Conexión seleccionada. Podés curvarla o quitarla.");
    render();
    elements.svg.focus({ preventScroll: true });
    return;
  }

  const group = event.target.closest("[data-device-id]");
  if (!group) {
    if (selectedDeviceId || selectedWireId || selectedTerminal) {
      selectedDeviceId = null;
      selectedWireId = null;
      clearDraftWire();
      setHint("Selección cancelada.");
      render();
    }
    return;
  }

  const device = state.devices.find(({ id }) => id === group.dataset.deviceId);
  selectedDeviceId = device.id;
  selectedWireId = null;
  clearDraftWire();
  const point = toSchematicPoint(event);
  drag = {
    kind: "device",
    deviceId: device.id,
    group,
    pointerId: event.pointerId,
    startX: point.x,
    startY: point.y,
    originX: device.x,
    originY: device.y,
    moved: false,
  };
  if (event.isTrusted && elements.svg.setPointerCapture) {
    elements.svg.setPointerCapture(event.pointerId);
  }
  event.preventDefault();
}

function pointerMove(event) {
  if (!drag || drag.pointerId !== event.pointerId) return;
  if (drag.kind === "plug") {
    if (!drag.moved && Math.hypot(event.clientX - drag.startClientX, event.clientY - drag.startClientY) < 5) return;
    drag.moved = true;
    const point = toSchematicPoint(event);
    state = movePlug(state, drag.deviceId, point.x - drag.offsetX, point.y - drag.offsetY);
    render();
    return;
  }
  if (drag.kind === "probe") {
    const point = toSchematicPoint(event);
    probes[drag.name].x = point.x - drag.offsetX;
    probes[drag.name].y = point.y - drag.offsetY;
    renderMultimeter();
    return;
  }
  if (drag.kind === "clamp") {
    const point = toSchematicPoint(event);
    clamp.x = point.x - drag.offsetX;
    clamp.y = point.y - drag.offsetY;
    renderMultimeter();
    return;
  }
  if (drag.kind === "draft-point") {
    if (Math.hypot(event.clientX - drag.startClientX, event.clientY - drag.startClientY) > 8) {
      drag.moved = true;
    }
    return;
  }
  const point = toSchematicPoint(event);
  if (drag.kind === "wire-bend") {
    state = moveWireBend(state, drag.wireId, drag.bendIndex, point.x, point.y);
    renderWires();
    renderLampConnectionStubs();
    renderPlugs();
    renderMultimeter();
    return;
  }
  const dx = point.x - drag.startX;
  const dy = point.y - drag.startY;
  if (!drag.moved && Math.hypot(dx, dy) < 5) return;

  drag.moved = true;
  state = moveDevice(
    state,
    drag.deviceId,
    Math.round((drag.originX + dx) / 12) * 12,
    Math.round((drag.originY + dy) / 12) * 12,
  );
  drag.group.setAttribute(
    "transform",
    `translate(${state.devices.find(({ id }) => id === drag.deviceId).x} ${state.devices.find(({ id }) => id === drag.deviceId).y})`,
  );
  elements.terminalLayer
    .querySelector(`[data-device-terminals="${drag.deviceId}"]`)
    ?.setAttribute(
      "transform",
      `translate(${state.devices.find(({ id }) => id === drag.deviceId).x} ${state.devices.find(({ id }) => id === drag.deviceId).y})`,
    );
  renderWires();
  renderLampConnectionStubs();
  renderPlugs();
  renderMultimeter();
}

function pointerUp(event) {
  if (!drag || drag.pointerId !== event.pointerId) return;
  const dragged = drag;
  drag = null;
  if (dragged.kind === "plug") {
    if (!dragged.moved) {
      setHint("Arrastrá la ficha hasta un tomacorriente o fuera de él para desenchufar.");
      render();
      return;
    }
    const pointer = toSchematicPoint(event);
    const point = { x: pointer.x - dragged.offsetX, y: pointer.y - dragged.offsetY };
    state = movePlug(state, dragged.deviceId, point.x, point.y);
    const socket = socketAtPoint(point);
    if (socket) {
      try {
        state = connectPlug(state, dragged.deviceId, socket.id);
        setHint("Ficha enchufada. Arrastrala fuera del toma para desenchufar.");
      } catch (error) {
        if (!(error instanceof RangeError)) throw error;
        setHint(`${error.message} La ficha quedó desenchufada.`);
      }
    } else {
      setHint("Ficha desenchufada.");
    }
    render();
    return;
  }
  if (dragged.kind === "probe") {
    const pointer = toSchematicPoint(event);
    const point = { x: pointer.x - dragged.offsetX, y: pointer.y - dragged.offsetY };
    const probe = probes[dragged.name];
    probe.x = point.x;
    probe.y = point.y;
    probe.contact = contactAtPoint(point);
    setHint(probe.contact
      ? `Punta ${dragged.name === "red" ? "roja" : "negra"} apoyada en ${contactDescription(probe.contact)}.`
      : "Punta libre: acercala a un borne o cable para medir.");
    render();
    return;
  }
  if (dragged.kind === "clamp") {
    const pointer = toSchematicPoint(event);
    Object.assign(clamp, { x: pointer.x - dragged.offsetX, y: pointer.y - dragged.offsetY });
    clamp.contact = contactAtPoint(clamp, { onlyWires: true });
    selectedWireId = clamp.contact?.id ?? null; // resalta cuál de los cables del mazo está midiendo
    selectedDeviceId = null;
    setHint(clamp.contact ? "Pinza colocada en el cable." : "Pinza libre: acercá las mordazas a un cable.");
    render();
    return;
  }
  if (dragged.kind === "draft-point") {
    if (!dragged.moved && selectedTerminal) {
      draftWirePoints.push({ x: Math.round(dragged.point.x), y: Math.round(dragged.point.y) });
      setHint("Punto agregado. Marcá otro punto o elegí el borne de destino; usá Cancelar trazado para empezar de nuevo.");
      render();
    }
    return;
  }
  if (dragged.kind === "wire-bend") {
    setHint("Curva del cable actualizada.");
    render();
    return;
  }

  if (!dragged.moved) {
    const device = state.devices.find(({ id }) => id === dragged.deviceId);
    if (TOGGLE_TYPES.has(device.type)) {
      state = toggleDevice(state, device.id);
      setHint(`${device.name}: estado actualizado.`);
    } else if (isSourceType(device.type)) {
      setHint("La alimentación principal no se puede eliminar.");
    }
  } else {
    setHint("Componente movido. Las conexiones acompañan sus terminales.");
  }
  elements.svg.focus({ preventScroll: true });
  render();
}

function defaultPlacement(type) {
  const { width, height } = geometry[type];
  const footprintHeight = Math.max(height, plugTypes.includes(type) ? 225 : 0);
  const occupied = [
    { x: 164, y: 24, width: 212, height: 284 },
    { x: 470, y: 24, width: 320, height: 310 },
    { x: 24, y: 364, width: 950, height: 386 },
    { x: 990, y: 50, width: 165, height: 190 },
    ...state.devices.map((device) => ({
      x: device.x,
      y: device.y,
      width: geometry[device.type].width,
      height: geometry[device.type].height,
    })),
    ...state.devices.filter(({ plug }) => plug && !plug.socketId).map((device) => ({
      x: device.plug.x - 20 / zoomScale,
      y: device.plug.y - 20 / zoomScale,
      width: 40 / zoomScale,
      height: 40 / zoomScale,
    })),
  ];
  const overlaps = (x, y, item) =>
    x < item.x + item.width + 12 && x + width + 12 > item.x &&
    y < item.y + item.height + 12 && y + footprintHeight + 12 > item.y;
  for (let y = 24; y + footprintHeight <= schematicDimensions.height - 24; y += 24) {
    for (let x = 24; x + width <= schematicDimensions.width - 24; x += 24) {
      if (!occupied.some((item) => overlaps(x, y, item))) return { x, y };
    }
  }
  return null;
}

function addPaletteDevice(type, x, y) {
  const dropped = Number.isFinite(x) && Number.isFinite(y);
  const position =
    dropped
      ? { x, y }
      : defaultPlacement(type);
  if (!position) {
    setHint("No hay espacio libre para agregar el componente. Mové otros o arrastralo a la grilla.");
    elements.editorHint.scrollIntoView({ block: "nearest", inline: "nearest" });
    return;
  }
  selectedDeviceId = `component-${state.nextDeviceId}`;
  selectedWireId = null;
  clearDraftWire();
  state = addDevice(state, type, position.x, position.y);
  setHint(
    state.devices.find(({ id }) => id === selectedDeviceId).plug
      ? `${typeNames[type]} agregado. Arrastrá su ficha a un toma o conectá sus terminales.`
      : `${typeNames[type]} agregado. Arrastralo a la grilla y conectá sus terminales.`,
  );
  render();
  if (!dropped) {
    const { width, height } = geometry[type];
    elements.viewport.scrollLeft = Math.max(0, (position.x + width / 2) * zoomScale - elements.viewport.clientWidth / 2);
    elements.viewport.scrollTop = Math.max(0, (position.y + height / 2) * zoomScale - elements.viewport.clientHeight / 2);
    elements.viewport.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}

let lastPaletteDragAt = 0;
document.querySelectorAll("[data-add-type]").forEach((button) => {
  button.draggable = true;
  button.addEventListener("dragstart", (event) => {
    lastPaletteDragAt = Date.now();
    event.dataTransfer.effectAllowed = "copy";
    event.dataTransfer.setData("text/plain", button.dataset.addType);
  });
  button.addEventListener("dragend", () => {
    lastPaletteDragAt = Date.now();
  });
  button.addEventListener("click", () => {
    if (Date.now() - lastPaletteDragAt < 500) return;
    addPaletteDevice(button.dataset.addType);
  });
});

elements.viewport.addEventListener("dragover", (event) => {
  event.preventDefault();
  elements.viewport.classList.add("is-drop-target");
});
elements.viewport.addEventListener("dragleave", (event) => {
  if (!elements.viewport.contains(event.relatedTarget)) {
    elements.viewport.classList.remove("is-drop-target");
  }
});
elements.viewport.addEventListener("drop", (event) => {
  event.preventDefault();
  elements.viewport.classList.remove("is-drop-target");
  const type = event.dataTransfer.getData("text/plain");
  if (!typeNames[type] || isSourceType(type) || type === "meter3") return;
  const point = toSchematicPoint(event);
  addPaletteDevice(
    type,
    Math.round(point.x / 12) * 12,
    Math.round(point.y / 12) * 12,
  );
});

elements.svg.addEventListener("pointerdown", pointerDown);
elements.svg.addEventListener("pointermove", pointerMove);
elements.svg.addEventListener("pointerup", pointerUp);
elements.svg.addEventListener("pointercancel", () => {
  if (!drag) return;
  if (drag.kind === "plug" && drag.moved) setHint("Ficha desenchufada; arrastrala a un toma para conectarla.");
  drag = null;
  render();
});

elements.zoomIn.addEventListener("click", () => {
  fitZoomEnabled = false;
  applyZoom(zoomScale * 1.2, true);
});
elements.zoomOut.addEventListener("click", () => {
  fitZoomEnabled = false;
  applyZoom(zoomScale / 1.2, true);
});
elements.zoomFit.addEventListener("click", () => {
  fitZoomEnabled = true;
  fitTodo = true;
  fitZoomToViewport();
});
window.addEventListener("resize", () => {
  if (fitZoomEnabled) fitZoomToViewport();
});
new ResizeObserver(() => {
  if (fitZoomEnabled) fitZoomToViewport();
}).observe(elements.viewport);


// ---- Cinta de componentes (menús colgantes, como en el CAD) ----
(() => {
  const lib = document.querySelector(".library");
  if (!lib) return;
  const sec = (id) => document.querySelector(`[aria-labelledby="${id}"]`);
  const grupos = [
    ["instr", "Instrumentos", [sec("multimeter-title"), sec("clamp-title"), document.querySelector("#power-form")]],
    ["ayuda", "Ayuda", [document.querySelector(".wire-help")]],
  ];
  const tabs = document.createElement("div");
  tabs.className = "rib-tabs"; tabs.setAttribute("role", "tablist");
  const panel = document.createElement("div");
  panel.className = "rib-panel";
  lib.querySelectorAll(".library-heading, .library-hint").forEach((e) => e.remove());
  // Los componentes salen del plano del CAD: acá no se agregan ni se quitan.
  const avisosTierra = [...lib.querySelectorAll(".earth-notice")];
  grupos[grupos.length - 1][2].push(...avisosTierra);
  const rearmar = document.querySelector("#reset-button");
  const paneles = {};
  grupos.forEach(([id, texto, nodos]) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "rib-tab"; b.dataset.tab = id; b.textContent = texto; b.setAttribute("role", "tab");
    tabs.append(b);
    const p = document.createElement("div");
    p.className = "rib-sub"; p.dataset.sub = id; p.hidden = true;
    nodos.filter(Boolean).forEach((n) => p.append(n));
    panel.append(p); paneles[id] = p;
  });
  lib.prepend(panel); lib.prepend(tabs);
  tabs.append(rearmar);
  lib.querySelectorAll(".library-group").forEach((g) => { if (g.querySelector("[data-add-type]")) g.remove(); });
  const abrir = (id) => {
    tabs.querySelectorAll(".rib-tab").forEach((b) => { const on = b.dataset.tab === id; b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
    Object.entries(paneles).forEach(([k, p]) => { p.hidden = k !== id; });
    panel.hidden = !id;
    try { localStorage.setItem("sed-cinta", id || ""); } catch {}
  };
  tabs.addEventListener("click", (e) => {
    const b = e.target.closest(".rib-tab"); if (!b) return;
    abrir(b.classList.contains("on") ? "" : b.dataset.tab);
  });
  let ini = "";
  try { const g = localStorage.getItem("sed-cinta"); if (g in paneles) ini = g; } catch {}
  abrir(ini);
})();

// Zoom con Ctrl + rueda (centrado en el cursor) y desplazamiento arrastrando sobre el fondo con el mouse.
elements.viewport.addEventListener("wheel", (event) => {
  if (!(event.ctrlKey || event.metaKey)) return;
  event.preventDefault();
  const box = elements.viewport.getBoundingClientRect();
  const px = event.clientX - box.left, py = event.clientY - box.top;
  const wx = (elements.viewport.scrollLeft + px) / zoomScale;
  const wy = (elements.viewport.scrollTop + py) / zoomScale;
  fitZoomEnabled = false;
  applyZoom(zoomScale * (event.deltaY < 0 ? 1.15 : 1 / 1.15), true);
  elements.viewport.scrollLeft = wx * zoomScale - px;
  elements.viewport.scrollTop = wy * zoomScale - py;
}, { passive: false });

let panMouse = null;
elements.svg.addEventListener("pointerdown", (event) => {
  if (event.pointerType !== "mouse" || event.button !== 0) return;
  const t = event.target;
  const fondo = t === elements.svg || (t.tagName === "rect" && t.parentNode === elements.svg);
  if (!fondo) return;
  panMouse = { x: event.clientX, y: event.clientY, sl: elements.viewport.scrollLeft, st: elements.viewport.scrollTop };
  elements.viewport.classList.add("is-panning");
});
window.addEventListener("pointermove", (event) => {
  if (!panMouse) return;
  elements.viewport.scrollLeft = panMouse.sl - (event.clientX - panMouse.x);
  elements.viewport.scrollTop = panMouse.st - (event.clientY - panMouse.y);
});
window.addEventListener("pointerup", () => { panMouse = null; elements.viewport.classList.remove("is-panning"); });

elements.svg.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && selectedTerminal) {
    event.preventDefault();
    cancelDraftWire();
    return;
  }
  if (event.key === "Enter" || event.key === " ") {
    const terminal = event.target.closest("[data-terminal-ref]");
    if (terminal) {
      event.preventDefault();
      handleTerminalSelection(terminal.dataset.terminalRef);
      return;
    }
    const group = event.target.closest("[data-device-id]");
    if (group) {
      const device = state.devices.find(({ id }) => id === group.dataset.deviceId);
      selectedDeviceId = device.id;
      selectedWireId = null;
      clearDraftWire();
      if (TOGGLE_TYPES.has(device.type)) {
        state = toggleDevice(state, device.id);
      }
      event.preventDefault();
      render();
      elements.svg.focus({ preventScroll: true });
    }
  }

  if (event.key === "Delete" && selectedWireId) {
    state = disconnectWire(state, selectedWireId);
    selectedWireId = null;
    setHint("Conexión eliminada.");
    render();
  }
});

elements.removeWire.addEventListener("click", () => {
  if (!selectedWireId) return;
  state = disconnectWire(state, selectedWireId);
  selectedWireId = null;
  setHint("Conexión eliminada.");
  render();
});

elements.cancelWire.addEventListener("click", cancelDraftWire);

function selectCurrentWire(wireId) {
  const wire = state.wires.find(({ id }) => id === wireId);
  if (!wire) return;
  meterWireId = wireId;
  probes.red.contact = { kind: "terminal", ref: wire.from };
  probes.black.contact = { kind: "terminal", ref: wire.to };
}

elements.meterMode.addEventListener("change", () => {
  meterMode = elements.meterMode.value;
  meterWireId = null;
  meterVisible = true;
  if (meterMode === "current" && selectedWireId) selectCurrentWire(selectedWireId);
  renderMultimeter();
});
elements.toggleMeter.addEventListener("click", () => {
  if (meterMode === "clamp") {
    meterMode = elements.meterMode.value;
    meterVisible = true;
    if (meterMode === "current" && selectedWireId) selectCurrentWire(selectedWireId);
  } else {
    meterVisible = !meterVisible;
  }
  renderMultimeter();
});
elements.toggleClamp.addEventListener("click", () => {
  if (meterMode === "clamp" && meterVisible) {
    meterMode = elements.meterMode.value;
  } else {
    meterMode = "clamp";
    meterVisible = true;
  }
  meterWireId = null;
  renderMultimeter();
});
elements.dismissFault.addEventListener("click", () => {
  if (!hasShortCircuit(state)) {
    elements.faultAlert.hidden = true;
    render();
  }
});
elements.powerForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const power = Number(elements.powerInput.value);
  try {
    state = setDevicePower(state, selectedDeviceId, power);
    elements.powerMessage.textContent = "Potencia actualizada.";
    render();
  } catch (error) {
    elements.powerMessage.textContent = error.message;
  }
});

elements.curveWire.addEventListener("click", () => {
  if (!selectedWireId) return;
  state = toggleWireCurve(state, selectedWireId);
  const wire = state.wires.find(({ id }) => id === selectedWireId);
  setHint(wire.curved ? "Curva suave activada para este cable." : "Cable enderezado.");
  render();
});

elements.resetButton.addEventListener("click", () => {
  state = resetProtections(state);
  setHint("Protecciones rearmadas. Las posiciones de las llaves no cambiaron.");
  render();
});

render();
if (cadImport) {
  elements.svg.setAttribute("viewBox", `0 0 ${schematicDimensions.width} ${schematicDimensions.height}`);
  const crumb = document.getElementById('crumbProyecto');
  if (crumb) crumb.textContent = 'Proyecto CAD: ' + (cadImport.nombre || 'sin nombre');
  const nCirc = Array.isArray(cadImport.circuitos) ? cadImport.circuitos.length : 0;
  const tit = document.getElementById('canvasTitulo'), cc = document.getElementById('canvasCircuitos');
  if (tit) tit.textContent = (cadImport.nombre || 'PROYECTO DEL CAD').toUpperCase();
  if (cc) cc.textContent = `${nCirc} circuito${nCirc === 1 ? '' : 's'}`;
  if (state.meta?.avisos?.length) setHint(state.meta.avisos.join(' '));
}
