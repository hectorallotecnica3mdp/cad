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
