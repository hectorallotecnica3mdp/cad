import { test } from 'node:test';
import assert from 'node:assert/strict';
import { caidasDeTension, RHO_CU } from '../js/caida.js';
import { cuadroDeCargas } from '../js/loads.js';
import { ejemploCasa } from '../js/ejemplo-casa.js';

test('cada circuito del ejemplo tiene su caída, coherente con largo, corriente y sección', () => {
  const p = ejemploCasa(), cu = cuadroDeCargas(p);
  const r = caidasDeTension(p, cu);
  for (const f of cu.filas.filter((x) => x.bocas)) {
    const c = r.circuitos[f.id];
    assert.ok(c && c.metros > 1 && c.metros < 100, f.nombre);
    assert.equal(c.sinRecorrido, 0, f.nombre);
    assert.ok(Math.abs(c.pct - ((2 * c.metros * f.corriente * RHO_CU) / f.seccion / 220) * 100) < 1e-6, f.nombre);
    assert.ok(c.total >= c.pct);
  }
  assert.ok(r.seccional.metros > 0);
});
