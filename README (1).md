# CAD eléctrico domiciliario (AEA 90364)

Mini-CAD web para dibujar una vivienda y proyectar su instalación eléctrica domiciliaria en Argentina, siguiendo la reglamentación **AEA 90364** (parte 7-770 / 7-771). Pensado para **aprender**: dibujás muros, la app reconoce los ambientes, ubicás bocas y tomas, y "el maestro" revisa qué le falta al proyecto.

> ⚠️ **Herramienta de aprendizaje.** No reemplaza el proyecto, el cálculo ni la dirección de un instalador/técnico matriculado. Los valores de la norma se tomaron de fuentes secundarias (ver más abajo); verificá siempre contra la edición vigente de la AEA.

App estática: HTML + JavaScript vanilla (módulos ES) + Canvas. **Sin build ni dependencias.** Funciona en celular (táctil) y PC.

## Uso

Abrí `index.html` servido por HTTP (los módulos ES no cargan desde `file://`):

```bash
python -m http.server 8000   # o: npx serve .
# → http://localhost:8000
```

Al abrir por primera vez se carga un **departamento de ejemplo** (54 m², conforme). El proyecto se guarda solo en `localStorage`.

### Herramientas (barra inferior)

| Herramienta | Atajo | Qué hace |
|---|---|---|
| Elegir | `V` | Seleccionar/editar; arrastrar puntos, aberturas y extremos de muro; arrastrar el fondo mueve la vista |
| Muro | `M` | Tocar para iniciar, tocar para terminar (encadena). Escribí la **medida exacta en cm** y elegí la dirección con las flechas (o `Enter`) |
| Puerta / Ventana | `P` / `W` | Tocar un muro; el ancho se elige en el panel |
| Eléctrico | `E` | Elegir tipo (luz, interruptor, toma simple/doble, aire acond., cocina/horno), circuito y tocar el plano |
| Borrar | `B` | Tocar el elemento |
| Maestro | | Revisión según AEA; botón **Corregir** lleva al problema |

Otros: pellizco para zoom, rueda del mouse, `+`/`-`, `F` encuadrar, `Ctrl+Z`/`Ctrl+Y`, `Supr`, `Esc`, espacio o botón derecho/central para mover la vista.

Cuando un recinto se cierra aparece **"¿Qué pieza es?"** y se rotulan m² y perímetro (medidos al eje de los muros).

### Menú ☰
Cuadro de cargas · Circuitos · Ajustes (diferencial, puesta a tierra, paso de grilla) · **Exportar PDF** · **Exportar DXF** · Exportar/Importar JSON · Cargar ejemplo · Proyecto nuevo.

- **PDF**: A4 a escala elegible (1:20 … 1:200) con rótulo (proyecto, fecha, superficie, escala) y segunda hoja con el cuadro de cargas. Usa el diálogo de impresión del navegador → "Guardar como PDF" (desactivá encabezados y usá escala 100 %).
- **DXF**: formato R12 generado a mano, unidades en **cm**, capas `MUROS`, `PUERTAS`, `VENTANAS`, `ELECTRICO`, `COTAS`, `TEXTO`. Validado leyéndolo con `ezdxf`.

## Reglas de la norma: `js/rules.js`
Todas las cifras (grados de electrificación, circuitos mínimos, puntos mínimos por ambiente, máx. 15 bocas por circuito, protecciones y secciones, demanda por circuito, simultaneidad) están en `js/rules.js` con comentarios de referencia (artículo/tabla). Cada valor se marca `[fuente]` o `[aproximado]`. Podés editarlo para adaptarlo a otra edición de la norma; los tests de `cad/tests` te avisan si algo se rompe.

**Fuentes y límites:** no se pudo acceder al texto oficial pago de la AEA; las cifras provienen de material técnico secundario que cita AEA 90364-7-770 (ed. 2017) y 7-771. Los valores marcados `[aproximado]` (p. ej. factores de simultaneidad, potencia típica de tomas especiales, límite de 7 kVA monofásico) deben confirmarse. No se modelan volúmenes de baño, secciones por longitud/caída de tensión ni cálculo de cortocircuito.

## Tests
Lógica pura (geometría, cuadro de cargas, validador, DXF, PDF), con Node = 18, desde la raíz del repo:

```bash
npm test
```

## Estructura
```
  index.html  css/style.css
  js/  app.js (UI)  model.js  geometry.js  rules.js  loads.js  validator.js
       plano.js  render.js  dxf.js  print.js
  tests/logica.test.js
```

## Publicar en GitHub Pages
En *Settings -> Pages* elegi la rama `main` y la carpeta raiz (`/`); la app queda en `https://<usuario>.github.io/<repo>/`. Todas las rutas son relativas.


## Símbolo O, tablero y caños

- Los tomacorrientes se dibujan con el símbolo O (doble O para tomas dobles).
- Herramienta **Tablero**: ubica el tablero principal (TP); se puede arrastrar.
- Los caños de cada circuito se trazan automáticamente (líneas punteadas del color del circuito, curvas desde el tablero, cada circuito en su propio carril para no superponerse). Son esquemáticos: no esquivan muros. Salen también en PDF y DXF (capa ELECTRICO).


- **Llave de combinación** (dos palancas): comanda una misma luz desde dos puntos. En los circuitos IUG los caños unen primero los centros (bocas de luz) entre sí y desde cada centro se baja a las llaves.

- **Cables y caño por circuito**: en 🔌 Circuitos cada circuito tiene los campos *Cables* (ej. `2 x 2,5 + PE`) y *Caño* (ej. `RS16`, `RP16`, `RSP16`; se puede escribir cualquiera). Se rotulan sobre el caño (cables arriba, tipo de caño abajo) en pantalla, PDF y DXF. Los valores por defecto están en `rules.js` y son aproximados.
- **Tomas por las paredes**: los circuitos TUG/TUE se trazan siguiendo los muros desde el tablero (no por el centro del ambiente); los IUG unen los centros y bajan a las llaves.


## Tableros y cañerías manuales

- **Tablero principal**: va generalmente afuera de la casa (medidor). **Tablero seccional**: va adentro y es de donde salen los caños de todos los circuitos. Entre ambos se dibuja la alimentación.
- Los caños de TUG/TUE siguen el contorno de las paredes (cara del muro), no pasan por dentro.
- Herramienta **Caño** (Eléctrico > Caño): elegí el circuito, tocá los vértices y **Terminar caño** (Enter). Se selecciona y borra como cualquier elemento.
- El maestro verifica que cada boca esté conectada al seccional por un caño; si no, avisa y **Corregir** lleva a la herramienta Caño.

### Cables por caño y paleta compacta
- Con **Elegir**, tocá cualquier caño (incluso los retornos a lámparas) y en el panel cambiá *Cables* y *Caño* solo para ese tramo; vacío = valor del circuito.
- En PC la paleta eléctrica es compacta a la izquierda; volvé a hacer clic en **Eléctrico** para ocultarla/mostrarla.

## Ver el proyecto en el tablero (SED)

El botón **Ver en tablero (SED)** (menú Exportar) abre el simulador https://tecnica3mardel.github.io/SED/ con los circuitos del plano: un térmico por circuito, bocas con sus llaves (simples/combinación/cruz), tomas con tierra y cargas especiales. Limitaciones: simplificado (una llave de mando por grupo de luces cercano); el proyecto viaja en la URL (#cad=...).

## Muebles y capas
- Herramienta **Mueble** (barra inferior): elegí el tipo (agrupados por ambiente) y tocá el plano. Con «Elegir» se arrastran; **R** los gira 90°; se puede cambiar el ancho y el fondo.
- **Panel de capas**: muestra u oculta muros, cotas, ambientes, instalación eléctrica, caños y muebles. Lo que está oculto no se dibuja, no se puede seleccionar y no sale en el PDF. El DXF lleva todo, con los muebles en su propia capa `MUEBLES`.

## Instalar como app
Funciona como PWA (`manifest.json` + `sw.js` en la raíz). En Chrome/Edge aparece el ícono de instalar en la barra (o «📲 Instalar como app» en el menú); en iPhone/iPad: Compartir → «Agregar a inicio». Sin internet sigue funcionando con la última versión visitada. Si agregás archivos nuevos, sumalos a `PRECACHE` en `sw.js` y subí `CACHE`.

## Cuadro de cargas editable
- **Tipo de instalación**: automática (trifásica si la demanda supera el límite), monofásica 220 V o trifásica 3×380/220 V. En trifásica cada circuito va a una fase (R, S o T, elegida o repartida automáticamente) y se muestra la carga y el desequilibrio por fase; el interruptor general se dimensiona con la fase más cargada.
- **Por circuito**: térmica, sección y fase se pueden elegir a mano (si no, quedan en «Auto»). El validador avisa si la térmica no soporta la carga, supera el máximo del tipo de circuito o el cable no soporta la térmica.
- **Generales**: interruptor general y diferencial manuales, y parámetros de cálculo (tensiones, VA por boca, factor IUG, VA de TUG y TUE, límite monofásico, simultaneidad). Se guardan en el proyecto (`config`).

