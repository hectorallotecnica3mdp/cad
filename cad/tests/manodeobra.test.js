import { test } from 'node:test';
import assert from 'node:assert/strict';
import { manoDeObra, contarBocas, htmlManoDeObra } from '../js/manodeobra.js';
import { ejemploCasa } from '../js/ejemplo-casa.js';

test('las llaves no suman bocas y el total del ejemplo sale de la lista', () => {
  const p = ejemploCasa();
  assert.equal(contarBocas(p), 30);
  const mo = manoDeObra(p, { trifasico: true });
  assert.equal(mo.total, 4068000);
});

test('cantidades, precios, rangos y otros trabajos se pueden cambiar', () => {
  const p = ejemploCasa();
  const fila = (mo, inicio) => mo.filas.find((f) => f.clave.startsWith(inicio));
  assert.equal(fila(manoDeObra(p, { datos: { cant: { canal: 60 } } }), 'canal').precio, 56300);
  assert.equal(fila(manoDeObra(p, { datos: { cant: { jabalina: 0 } } }), 'jabalina').subtotal, 0);
  assert.equal(fila(manoDeObra(p, { precios: { jabalina: 1000 } }), 'jabalina').subtotal, 1000);
  const base = manoDeObra(p).total;
  assert.equal(manoDeObra(p, { datos: { extras: [{ nombre: 'x', cantidad: 2, precio: 5 }] } }).total, base + 10);
  assert.equal(fila(manoDeObra(p, { datos: { canal: 'no' } }), 'canal'), undefined);
  assert.ok(htmlManoDeObra(manoDeObra(p), true).includes('data-mo-precio'));
});
