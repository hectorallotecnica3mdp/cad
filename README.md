# CAD eléctrico + SED — un solo sitio

Una sola página con dos pestañas:
- **📐 CAD eléctrico** (`cad/`): dibujo de planta, circuitos, cuadro de cargas (mono/trifásico), caños, muebles, materiales, PDF y DXF.
- **⚡ SED · Simulador** (`sed/`): el tablero armado en el CAD (incluida la instalación trifásica con termomagnéticas y diferenciales tetrapolares).

El botón **Instalación ▸ Ver en SED** del CAD pasa el proyecto a la pestaña de SED. El sitio se puede instalar como app (PC y celular) y funciona sin conexión.
Atajos: `Alt+1` CAD · `Alt+2` SED · `#sed` en la dirección abre directo la pestaña de SED.

> Herramienta de aprendizaje: los valores normativos deben verificarse con la AEA 90364 vigente.

## Publicar en GitHub Pages
1. En el repositorio, **borrá los archivos viejos** (si venía del CAD suelto: `index.html`, `css/`, `js/`, `icons/`, `manifest.json`, `sw.js`, `tests/`, `package.json`).
2. Subí **todo el contenido de esta carpeta** (con sus subcarpetas `cad/`, `sed/`, `icons/`, `scripts/`, `tests/` y `.github/`).
3. *Settings → Pages → Branch:* `main` y carpeta `/ (root)`.
4. Esperá uno o dos minutos y abrí la dirección del sitio con `Ctrl+F5`.

## Si agregás o quitás archivos
Ejecutá `node scripts/precache.mjs` (regenera `sw.js`, que guarda todo para usar sin conexión). `npm test` avisa si te olvidás.

## Pruebas
`npm test` corre las pruebas del contenedor, del CAD y de SED (Node 22 o superior).

## Estructura
- `index.html`, `shell.js`, `shell-lib.js`: contenedor con las pestañas y el traspaso CAD → SED.
- `cad/`, `sed/`: cada programa, sin mezclar su código.
- `manifest.json`, `sw.js`, `icons/`: instalación como app y uso sin conexión.
