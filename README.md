# CAD Eléctrico y SED — un solo programa para Windows

Reúne en un único programa de escritorio:
- **CAD eléctrico domiciliario** (`app/cad`): dibujo de planta, circuitos, cuadro de cargas (mono/trifásico), caños y muebles.
- **SED · Simulador de circuitos** (`app/sed`): el tablero armado en el CAD (incluida la instalación trifásica con termomagnéticas y diferenciales tetrapolares).

Funciona **sin internet**. El botón de SED del CAD abre la copia local del simulador con el tablero del proyecto, en otra ventana.
Menú: `Ctrl+1` CAD · `Ctrl+2` SED.

> Herramienta de aprendizaje: los valores normativos deben verificarse con la AEA 90364 vigente.

## Instalar
Ejecutá `CAD-Electrico-y-SED-Instalador-1.0.0.exe`. Instala para el usuario actual (no pide permisos de administrador), crea accesos en el escritorio y en el menú Inicio, y se desinstala desde «Aplicaciones» de Windows.
Como el instalador no está firmado digitalmente, Windows puede mostrar «Windows protegió su PC»: elegí **Más información → Ejecutar de todos modos**.

## Los proyectos
Se guardan en el propio programa (como en el navegador). Usá **Exportar** del CAD para tener una copia en un archivo.

## Cómo se compila
1. **En GitHub (recomendado):** subí esta carpeta a un repositorio, entrá en *Actions → Instalador de Windows → Run workflow*. Al terminar, el `.exe` queda en *Artifacts*. Si publicás una etiqueta `v1.0.1`, también queda en *Releases*. Con «actualizar» tildado trae antes las últimas versiones publicadas del CAD y de SED.
2. **En tu PC con Windows:** instalá Node.js 22 y ejecutá `npm install` y `npm run dist` (el instalador queda en `dist/`).
3. **Probar sin instalar:** `npm install` y `npm start`.

`installer.nsi` es una alternativa para armar el instalador con NSIS (`makensis`) a partir de `dist/win-unpacked`, sin Wine ni Windows.

## Actualizar el contenido
`npm run sincronizar` copia en `app/` las últimas versiones publicadas del CAD (repo `cad-electrico-domiciliario`) y de SED (rama `hectorallotecnica3mdp-simulador-electrico-domiciliario`, de donde sale el sitio publicado). Después subí el número de versión en `package.json` y volvé a compilar.

## Estructura
- `main.js`: ventana principal, menú y protocolo `app://` que sirve los dos sitios desde el interior del programa.
- `lib/rutas.js`: traducción segura de rutas y del enlace de SED (probada en `tests/`).
- `app/cad`, `app/sed`: los dos sitios, sin cambios.
