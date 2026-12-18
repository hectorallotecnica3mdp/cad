import test from "node:test";
import assert from "node:assert/strict";
import { buildStateFromCad } from "../src/import-cad.js";
import { getLampStates, toggleDevice } from "../src/simulator.js";

const descriptor = {
  v: 2, sistema: "mono", nombre: "Con aplique",
  circuitos: [{
    id: "c1", nombre: "IUG 1", tipo: "IUG", proteccion: 10,
    puntos: [
      { id: "centro", tipo: "luz", x: 150, y: 150, num: "1" },
      { id: "ap", tipo: "aplique", x: 280, y: 40, num: "2" },
      { id: "k1", tipo: "interruptor", x: 20, y: 120, num: "1", comanda: ["centro"] },
      { id: "k2", tipo: "interruptor", x: 20, y: 200, num: "2", comanda: ["ap"] },
    ],
  }],
};

test("SED importa el aplique como lámpara y muestra el número en llaves y luces", () => {
  const s = buildStateFromCad(descriptor);
  const nombres = s.devices.map((d) => d.name);
  assert.ok(nombres.includes("Aplique 2"), nombres.join(","));
  assert.ok(nombres.includes("Luz 1"));
  assert.ok(nombres.includes("Llave simple 1") && nombres.includes("Llave simple 2"));
  assert.equal(s.devices.filter((d) => d.type === "lamp").length, 2);
});

test("cada llave enciende solo la luz que le corresponde", () => {
  let s = buildStateFromCad(descriptor);
  const lamp = (nombre) => s.devices.find((d) => d.name === nombre).id;
  const sw = (nombre) => s.devices.find((d) => d.name === nombre).id;
  const estado = () => getLampStates(s);
  s = toggleDevice(s, sw("Llave simple 2"));
  assert.equal(estado()[lamp("Aplique 2")], true);
  assert.equal(estado()[lamp("Luz 1")], false);
  s = toggleDevice(s, sw("Llave simple 1"));
  assert.equal(estado()[lamp("Luz 1")], true);
});
