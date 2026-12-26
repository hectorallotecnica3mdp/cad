import { test } from 'node:test';
import assert from 'node:assert/strict';
import { htmlDocumento } from '../js/documento.js';
import { manoDeObra } from '../js/manodeobra.js';
import { ejemploCasa } from '../js/ejemplo-casa.js';

test('el documento lleva los datos, suma ambos totales y avisa lo que falta cotizar', () => {
  const materiales = { total: 1000, sinPrecio: 1, otros: [], filas: [
    { item: { nombre: 'Cable', unidad: 'metro', precio: 10 }, cantidadCompra: 100, subtotal: 1000 },
    { item: null, concepto: 'Caño RS32', metros: 6.2 }] };
  const html = htmlDocumento({ instalador: { nombre: 'Ana <Pérez>' }, cliente: { cliente: 'Juan', validez: '15' }, materiales, manoObra: manoDeObra(ejemploCasa(), { trifasico: true }) });
  assert.ok(html.includes('Ana &lt;Pérez&gt;') && html.includes('Cliente: Juan') && html.includes('Válido por 15 días'));
  assert.ok(html.includes('100 m') && html.includes('a cotizar') && html.includes('$ 4.069.000,00'));
});
