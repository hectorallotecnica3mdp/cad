import test from "node:test";
import assert from "node:assert/strict";
import { buildStateFromCad, encodeCad, readCadFromHash } from "../src/import-cad.js";
import { getCircuitView, getLampStates, validateTerminal } from "../src/simulator.js";

const descriptor = {
  v: 1,
  nombre: "Casa",
  circuitos: [
    {
      id: "c1", nombre: "IUG 1", tipo: "IUG", proteccion: 10,
      puntos: [
        { id: "a", tipo: "luz", x: 100, y: 100 },
        { id: "b", tipo: "luz", x: 300, y: 100 },
        { id: "s1", tipo: "combinacion", x: 120, y: 200 },
        { id: "s2", tipo: "combinacion", x: 280, y: 200 },
      ],
    },
    { id: "c2", nombre: "TUG", tipo: "TUG", proteccion: 16, puntos: [{ id: "t", tipo: "toma2", x: 1, y: 1 }] },
    { id: "c3", nombre: "TUE", tipo: "TUE", proteccion: 20, puntos: [{ id: "ac", tipo: "aire", x: 1, y: 1 }] },
  ],
};

test("el hash round-trip devuelve el descriptor", () => {
  const out = readCadFromHash("#cad=" + encodeCad(descriptor));
  assert.equal(out.nombre, "Casa");
  assert.equal(readCadFromHash("#otro"), null);
});

test("el estado importado tiene terminales válidos y circuitos", () => {
  const state = buildStateFromCad(descriptor);
  assert.equal(state.circuits.length, 3);
  const ids = new Set(state.devices.map((d) => d.id));
  for (const w of state.wires) {
    for (const ref of [w.from, w.to]) {
      assert.ok(ids.has(ref.split(":")[0]), ref);
      validateTerminal(state, ref);
    }
  }
  assert.ok(getCircuitView(state, "c1"));
  assert.ok(getLampStates(state));
});

test("los PE de las tomas llegan a la barra de PAT del tablero y de ahí a la jabalina", () => {
  const estado = buildStateFromCad({
    v: 2, nombre: "Casa", sistema: "mono",
    circuitos: [{ id: "c1", nombre: "TUG 1", tipo: "TUG", proteccion: 16, puntos: [
      { id: "p1", tipo: "toma1", x: 10, y: 10 }, { id: "p2", tipo: "toma2", x: 90, y: 10 },
    ] }],
  });
  const barra = estado.devices.find((d) => d.type === "patBar");
  const jabalina = estado.devices.find((d) => d.type === "earth" && d.rod);
  assert.ok(barra && jabalina);
  assert.equal(estado.devices.filter((d) => d.type === "earth").length, 1); // ya no hay una "Tierra" por fila
  assert.equal(barra.terminalCount, 2);
  const aBarra = estado.wires.filter((w) => w.kind === "earth" && /^patbar:earth\d+$/.test(w.to));
  assert.equal(aBarra.length, 2);
  // cada tierra va a su propio borne
  assert.equal(new Set(aBarra.map((w) => w.to)).size, 2);
  assert.ok(estado.wires.some((w) => w.from === "patbar:rod" && w.to === "jabalina:earth"));
});

test("tablero grande: más de 8 circuitos se reparten en filas de riel", () => {
  const circuitos = Array.from({ length: 10 }, (_, i) => ({
    id: `c${i}`, nombre: `TUG ${i}`, tipo: "TUG", proteccion: 16,
    puntos: [{ id: `p${i}`, tipo: "toma1", x: 10, y: 10 }],
  }));
  const estado = buildStateFromCad({ v: 2, nombre: "Grande", sistema: "mono", circuitos });
  assert.equal(estado.layout.panelRows, 2);
  const ys = new Set(estado.devices.filter((d) => d.id.startsWith("breaker-")).map((d) => d.y));
  assert.equal(ys.size, 2);
  assert.equal(estado.devices.find((d) => d.type === "patBar").terminalCount, 10);
});

test("un ventilador de techo se simula como una carga de iluminación con aspas", () => {
  const estado = buildStateFromCad({
    v: 2, nombre: "Casa", sistema: "mono",
    circuitos: [{ id: "c1", nombre: "IUG 1", tipo: "IUG", proteccion: 10, puntos: [
      { id: "v1", tipo: "ventilador", x: 10, y: 10, ambiente: "Dormitorio", num: "3" },
      { id: "i1", tipo: "interruptor", x: 50, y: 10, comanda: ["v1"] },
    ] }],
  });
  const vent = estado.devices.find((d) => d.type === "lamp" && d.fan);
  assert.ok(vent);
  assert.match(vent.name, /Ventilador/);
});

test("el DPS del esquema del tablero se dibuja con su termomagnética y descarga a la barra de PAT", () => {
  for (const sistema of ["mono", "tri"]) {
    const estado = buildStateFromCad({
      v: 2, nombre: "Casa", sistema, dps: { a: 20, kA: 10, curva: "C" },
      circuitos: [{ id: "c1", nombre: "TUG 1", tipo: "TUG", proteccion: 16, puntos: [{ id: "p1", tipo: "toma1", x: 10, y: 10 }] }],
    });
    assert.ok(estado.devices.find((d) => d.id === "dps"), sistema);
    assert.ok(estado.devices.find((d) => d.id === "dps-itm"), sistema);
    const aTierra = estado.wires.find((w) => w.from === "dps:earth");
    assert.ok(aTierra && /^patbar:earth\d+$/.test(aTierra.to));
    assert.equal(estado.devices.find((d) => d.id === "patbar").terminalCount, 2); // toma + DPS
    assert.equal(estado.layout.panelRows, 2);
  }
  // sin DPS en el esquema, no se dibuja
  const sin = buildStateFromCad({ v: 2, nombre: "Casa", sistema: "mono", circuitos: [{ id: "c1", nombre: "TUG 1", tipo: "TUG", proteccion: 16, puntos: [{ id: "p1", tipo: "toma1", x: 10, y: 10 }] }] });
  assert.ok(!sin.devices.find((d) => d.id === "dps"));
});

test("ACU y OCE: las cargas de conexión fija se cablean directo (sin toma) y su PE va a la barra de PAT", () => {
  const estado = buildStateFromCad({
    v: 2, nombre: "Casa", sistema: "mono",
    circuitos: [
      { id: "a1", nombre: "ACU 1", tipo: "ACU", proteccion: 20, puntos: [{ id: "p1", tipo: "cargaunica", x: 1, y: 1, nombre: "Bomba de agua", va: 750 }] },
      { id: "o1", nombre: "OCE 1", tipo: "OCE", proteccion: 16, puntos: [{ id: "p2", tipo: "cargaespecifica", x: 1, y: 1, va: 900 }, { id: "p3", tipo: "cargaespecifica", x: 5, y: 1, va: 500 }] },
    ],
  });
  const cargas = estado.devices.filter((d) => d.type === "fixedLoad");
  assert.equal(cargas.length, 3);
  assert.equal(estado.devices.filter((d) => d.type === "socket").length, 0);
  assert.equal(cargas.find((d) => /Bomba de agua/.test(d.name)).powerW, 750);
  assert.equal(estado.devices.find((d) => d.id === "patbar").terminalCount, 3);
  assert.equal(estado.wires.filter((w) => w.kind === "earth" && /^patbar:earth\d+$/.test(w.to)).length, 3);
});

test("las dos térmicas de cabecera llevan el calibre del plano", () => {
  for (const sistema of ["mono", "tri"]) {
    const state = buildStateFromCad({ v: 2, sistema, general: 32, diferencial: 40, circuitos: [] });
    for (const id of ["main", "principal"]) assert.equal(state.devices.find((d) => d.id === id).amps, 32, `${sistema} ${id}`);
  }
});

test("el diferencial del tablero principal queda en serie y al abrirlo deja sin tensión", async () => {
  const { getLoadStates, toggleDevice } = await import("../src/simulator.js?v=16");
  for (const sistema of ["mono", "tri"]) {
    const state = buildStateFromCad({ v: 2, sistema, general: 25, diferencial: 40, difPrincipal: { a: 40, mA: 30, tipo: "demorado" },
      circuitos: [{ id: "t", nombre: "Tomas", tipo: "TUG", proteccion: 16, puntos: [{ id: "1", tipo: "toma1", x: 0, y: 0 }] }] });
    assert.ok(state.devices.some((d) => d.id === "difprin"));
    assert.ok(!state.wires.some((w) => w.from.startsWith("principal:") && w.to.startsWith("main:")));
    const encendidas = (s) => Object.values(getLoadStates(s));
    const conCarga = encendidas(state);
    assert.ok(encendidas(toggleDevice(state, "difprin")).every((v) => !v));
    assert.equal(conCarga.length, encendidas(state).length);
  }
});

test("barra de neutro: al diferencial le sale un solo neutro y cada térmica tiene el suyo", () => {
  for (const sistema of ["mono", "tri"]) {
    const state = buildStateFromCad({ v: 2, sistema, general: 25, diferencial: 40,
      circuitos: [1, 2, 3].map((i) => ({ id: `c${i}`, nombre: `TUG ${i}`, tipo: "TUG", proteccion: 16, puntos: [{ id: `p${i}`, tipo: "toma1", x: i * 100, y: 0 }] })) });
    const en = (ref) => state.wires.filter((w) => w.from === ref || w.to === ref).length;
    assert.equal(en("differential:neutralOut"), 1);
    for (const i of [1, 2, 3]) {
      assert.equal(en(`nbar:neutral${i}`), 1);
      assert.equal(en(`breaker-c${i}:neutralIn`), 1);
    }
  }
});

test("en ningún borne entran más de dos cables y de cada térmica sale uno solo", () => {
  const circuitos = [
    { id: "l", nombre: "IUG", tipo: "IUG", proteccion: 10, puntos: [
      { id: "s1", tipo: "interruptor", x: 0, y: 0, comanda: ["a", "b", "c"] }, { id: "s2", tipo: "interruptor", x: 500, y: 0, comanda: ["d"] },
      { id: "a", tipo: "luz", x: 20, y: 20 }, { id: "b", tipo: "luz", x: 40, y: 20 }, { id: "c", tipo: "luz", x: 60, y: 20 }, { id: "d", tipo: "luz", x: 520, y: 20 }] },
    ...[1, 2, 3, 4, 5].map((i) => ({ id: `t${i}`, nombre: `TUG ${i}`, tipo: "TUG", proteccion: 16, puntos: Array.from({ length: i === 1 ? 11 : 3 }, (_, k) => ({ id: `p${i}-${k}`, tipo: "toma1", x: k * 100, y: i * 100 })) })),
  ];
  for (const sistema of ["mono", "tri"]) {
    const state = buildStateFromCad({ v: 2, sistema, general: 40, diferencial: 40, circuitos });
    const n = {};
    for (const w of state.wires) for (const t of [w.from, w.to]) if (!t.startsWith("patbar:rod")) n[t] = (n[t] || 0) + 1;
    assert.deepEqual(Object.entries(n).filter(([, v]) => v > 2), [], sistema);
    for (const c of circuitos) for (const polo of ["phaseOut", "neutralOut"]) assert.equal(n[`breaker-${c.id}:${polo}`], 1, `${sistema} ${c.id} ${polo}`);
    assert.equal(state.devices.some((d) => d.id === "pbar"), sistema === "mono");
  }
});
