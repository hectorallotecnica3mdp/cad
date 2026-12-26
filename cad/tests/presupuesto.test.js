import test from 'node:test';
import assert from 'node:assert/strict';
import { leerListaPrecios, leerPrecio, armarPresupuesto, renglonesDelComputo, csvPresupuesto, combinarListas, nuevoArticulo, csvLista, urlBusquedaPrecio } from '../js/presupuesto.js';
import { calcularMateriales } from '../js/materiales.js';
import { ejemploCasa } from '../js/ejemplo-casa.js';
import { CSV_REFERENCIA } from '../js/precios-referencia.js';

const CSV = `\ufeffcodigo,nombre,marca,categoria,unidad,precio
"CB-15","Cable unipolar 1,5 mm²","","Cables","metro","750"
"PT-25","Cable de tierra 2,5 mm²","","Cables","metro","1185"
"CH-20","Caño corrugado 20 mm (rollo x 100 m)","","Cajas y caños","rollo","16500"
"CPVC-20","Caño rígido PVC 20 mm x 3 m","","Cajas y caños","unidad","2976.08"
"TC-10","Módulo tomacorriente 10 A","","Tomas y llaves","unidad","3200"`;

test('lee el CSV de VoltPresupuesto y también el de Excel con punto y coma', () => {
  const l = leerListaPrecios(CSV);
  assert.equal(l.length, 5);
  assert.equal(l[0].precio, 750);
  assert.equal(l[3].precio, 2976.08);
  assert.equal(leerListaPrecios('Nombre;Precio\r\nCaja;1.850,50')[0].precio, 1850.5);
  assert.equal(leerPrecio('1.850'), 1850);
  assert.throws(() => leerListaPrecios('a,b\n1,2'));
});

test('cantidades según la unidad: metro, rollo y barra', () => {
  const items = leerListaPrecios(CSV);
  const b = armarPresupuesto([
    { clave: 'a', metros: 12.2, codigo: 'CB-15' },
    { clave: 'b', metros: 120, codigo: 'CH-20' },
    { clave: 'c', metros: 10, codigo: 'CPVC-20' },
    { clave: 'd', cantidad: 3, codigo: 'NO-HAY' },
  ], items, {}, [{ id: 'TC-10', cantidad: 2 }]);
  assert.deepEqual(b.filas.map((f) => f.cantidadCompra), [13, 2, 4, null]);
  assert.equal(b.sinPrecio, 1);
  assert.equal(b.total, 13 * 750 + 2 * 16500 + 4 * 2976.08 + 2 * 3200);
});

test('lo elegido a mano reemplaza la sugerencia y «sin incluir» no suma', () => {
  const items = leerListaPrecios(CSV);
  const r = [{ clave: 'a', cantidad: 2, codigo: 'TC-10' }];
  assert.equal(armarPresupuesto(r, items, { a: '' }).total, 0);
  assert.equal(armarPresupuesto(r, items, { a: '' }).sinPrecio, 0);
  // un artículo por unidad no sirve para un renglón en metros
  assert.equal(armarPresupuesto([{ clave: 'm', metros: 5, codigo: '' }], items, { m: 'TC-10' }).filas[0].item, null);
});

test('la casa de ejemplo separa el cable de tierra y arma un presupuesto', () => {
  const p = ejemploCasa();
  const m = calcularMateriales(p);
  const r = renglonesDelComputo(m, p);
  const suma = (s) => r.filter((x) => x.clave === `cable:${s}` || x.clave === `tierra:${s}`).reduce((t, x) => t + x.metros, 0);
  for (const f of m.cables) assert.ok(Math.abs(suma(f.seccion) - f.metrosConDesperdicio) < 0.01);
  assert.ok(r.some((x) => x.clave.startsWith('tierra:')));
  const b = armarPresupuesto(r, leerListaPrecios(CSV));
  assert.ok(b.total > 0);
  assert.match(csvPresupuesto(b), /Total materiales/);
});

test('actualizar desde archivo cambia precios, suma nuevos y conserva lo cargado en el CAD', () => {
  const base = leerListaPrecios(CSV);
  const propio = nuevoArticulo(base, { nombre: 'Caño RL25', unidad: 'metro', precio: '1.500', para: 'cano:RL25' });
  assert.equal(propio.precio, 1500);
  const nuevos = leerListaPrecios('codigo,nombre,precio\nCB-15,Cable 1,800\nNUEVO,Borne,100');
  const r = combinarListas([...base, propio], nuevos);
  assert.deepEqual([r.actualizados, r.agregados, r.items.length], [1, 1, 7]);
  assert.equal(r.items[0].precio, 800);
  assert.ok(r.items.some((i) => i.propio));
  // el material cargado para un renglón se usa solo en otro proyecto
  assert.equal(armarPresupuesto([{ clave: 'cano:RL25', metros: 3.3, codigo: '' }], r.items).total, 4 * 1500);
  assert.equal(leerListaPrecios(csvLista(r.items)).length, 7);
  assert.throws(() => nuevoArticulo(base, { nombre: 'x', precio: '0' }));
  assert.throws(() => nuevoArticulo(base, { nombre: 'x', codigo: 'cb-15', precio: '5' }));
});

test('una lista sin códigos se reconoce por los nombres', () => {
  const items = leerListaPrecios(`"Material","Categoría","Unidad","Precio"
"ITM 2x16A D 10kA","","un.","1"
"ITM 2x16A C 10kA","","un.","2"
"Cable celeste Ø1,5 mm²","","m","3"
"Cable marrón Ø1,5 mm²","","m","4"
"Cable marrón Ø1 mm²","","m","5"
"Cable ver/ama Ø2,5 mm²","","m","6"
"Caño RSP Ø20 mm x 3m","","un.","7"
"Módulo toma doble","","un.","8"
"Módulo toma","","un.","9"`);
  const b = armarPresupuesto([
    { clave: 'tablero:Termomagnética bipolar 16 A', cantidad: 1, codigo: 'TM2-16' },
    { clave: 'cable:1,5', metros: 10, codigo: 'CB-15' },
    { clave: 'cable:1', metros: 10, codigo: '' },
    { clave: 'tierra:1,5', metros: 10, codigo: 'PT-25' },
    { clave: 'cano:RS19', metros: 6, codigo: 'CPVC-20', revisarNombre: true },
    { clave: 'punto:toma1', cantidad: 1, codigo: 'TC-10' },
    { clave: 'tapa:1', cantidad: 5, codigo: '', soloSiHay: true },
  ], items);
  assert.deepEqual(b.filas.map((f) => f.item.precio), [2, 4, 5, 6, 7, 9]); // sin tapa en la lista no hay renglón de tapa
  assert.deepEqual(b.filas.map((f) => f.revisar), [false, false, false, true, true, false]);
});

test('tablero, jabalina, punteras y cinta salen en la lista y se pueden cambiar', () => {
  const p = ejemploCasa();
  const m = calcularMateriales(p);
  const acc = (clave, lista = m.accesorios) => lista.find((a) => a.clave.startsWith(clave));
  assert.equal(acc('jabalina').cantidad, 1);
  assert.ok(acc('puntera:2,5').cantidad > 0 && acc('cinta').cantidad > 0 && acc('tablero:').cantidad === 2);
  assert.equal(acc('pilar').cantidad, 0);
  const otra = calcularMateriales(p, [], { accesorios: { jabalina: 0, pilar: 1 } });
  assert.equal(acc('jabalina', otra.accesorios).cantidad, 0);
  const claves = renglonesDelComputo(otra, p).map((r) => r.clave);
  assert.ok(claves.includes('acc:pilar') && !claves.includes('acc:jabalina'));
  const items = leerListaPrecios('nombre,precio\n"Tablero emb p/4",1\n"Tablero emb p/36",3\n"Tablero emb p/24",2\n"Puntera Tiff Ø2,5 mm",5');
  const b = armarPresupuesto(renglonesDelComputo(m, p), items);
  assert.equal(b.filas.find((f) => f.clave.startsWith('acc:tablero')).item.precio, 2);
  assert.equal(b.filas.find((f) => f.clave === 'acc:puntera:2,5').item.precio, 5);
});

test('los conectores tipo Wago salen según las cajas y toman el precio por vías', () => {
  const p = ejemploCasa();
  const m = calcularMateriales(p);
  const oct = m.piezas.find((f) => f.item.startsWith('Caja octogonal')).cantidad;
  assert.equal(m.accesorios.find((a) => a.clave === 'wago:5').cantidad, 3 * oct);
  const items = leerListaPrecios('nombre,precio\n"Conector 3 vía",10\n"Conector 5 vías",20\n"Conector PVC Ø20 mm",1');
  const b = armarPresupuesto(renglonesDelComputo(m, p), items);
  assert.equal(b.filas.find((f) => f.clave === 'acc:wago:3').item.precio, 10);
  assert.equal(b.filas.find((f) => f.clave === 'acc:wago:5').item.precio, 20);
});

test('la búsqueda de precio arma la dirección con el nombre del material', () => {
  assert.equal(new URL(urlBusquedaPrecio(' Caño Ø20 & curva ')).searchParams.get('q'), 'precio Caño Ø20 & curva argentina');
});

test('un rollo o barra se calcula por su largo, y si falta se avisa en vez de callar', () => {
  const r = [{ clave: 'cano:RS32', concepto: 'Caño RS32', metros: 150 }];
  for (const largo of ['x 100 m', 'x 100 mts', 'x100 metros']) {
    const items = [{ id: 'a', codigo: '', nombre: `Caño RS32 ${largo}`, unidad: 'rollo', precio: 10, para: 'cano:RS32' }];
    assert.equal(armarPresupuesto(r, items).filas[0].cantidadCompra, 2, largo);
  }
  const b = armarPresupuesto(r, [{ id: 'a', codigo: '', nombre: 'Caño RS32', unidad: 'rollo', precio: 10, para: 'cano:RS32' }]);
  assert.equal(b.sinPrecio, 1);
  assert.equal(b.filas[0].sinLargo.nombre, 'Caño RS32');
});

test('la lista de referencia se lee entera y cubre casi toda la casa de ejemplo', () => {
  const items = leerListaPrecios(CSV_REFERENCIA);
  assert.equal(items.length, CSV_REFERENCIA.split('\n').length - 1);
  const p = ejemploCasa();
  const b = armarPresupuesto(renglonesDelComputo(calcularMateriales(p), p), items);
  assert.ok(b.total > 0);
  assert.ok(b.sinPrecio <= 10, `sin precio: ${b.sinPrecio}`);
});
