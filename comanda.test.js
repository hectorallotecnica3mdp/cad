import test from "node:test";
import assert from "node:assert/strict";
import { agruparIluminacion } from "../src/import-cad.js";

const luzA = { id: "luzA", tipo: "luz", x: 150, y: 150 };
const luzB = { id: "luzB", tipo: "luz", x: 590, y: 280 };

test("la llave comanda las luces que indica el CAD (las de su habitación), no la más cercana", () => {
  const llave = { id: "llaveB", tipo: "interruptor", x: 320, y: 100, comanda: ["luzB"] };
  const grupos = agruparIluminacion([luzA, luzB, llave]);
  const g = grupos.find((x) => x.switches.some((s) => s.id === "llaveB"));
  assert.equal(g.lamps[0].id, "luzB");
});

test("sin 'comanda' (descriptores anteriores) se usa la lámpara más cercana", () => {
  const llave = { id: "llaveB", tipo: "interruptor", x: 320, y: 100 };
  const g = agruparIluminacion([luzA, luzB, llave]).find((x) => x.switches.length);
  assert.equal(g.lamps[0].id, "luzA");
});

test("una llave sin luces en su habitación no se simula y se avisa", () => {
  const avisos = [];
  const llave = { id: "llaveB", tipo: "interruptor", x: 320, y: 100, comanda: [] };
  const grupos = agruparIluminacion([luzA, llave], avisos);
  assert.equal(grupos.some((g) => g.switches.length), false);
  assert.match(avisos.join(" "), /no comanda ninguna luz/);
});

test("varias luces de la misma habitación quedan bajo la misma llave", () => {
  const luzB2 = { id: "luzB2", tipo: "luz", x: 500, y: 100 };
  const llave = { id: "llaveB", tipo: "interruptor", x: 320, y: 100, comanda: ["luzB", "luzB2"] };
  const g = agruparIluminacion([luzA, luzB, luzB2, llave]).find((x) => x.switches.length);
  assert.deepEqual(g.lamps.map((l) => l.id).sort(), ["luzA", "luzB", "luzB2"].sort().filter((id) => g.lamps.some((l) => l.id === id)));
  assert.ok(g.lamps.some((l) => l.id === "luzB") && g.lamps.some((l) => l.id === "luzB2"));
});
