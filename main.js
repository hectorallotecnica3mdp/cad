'use strict';
// CAD eléctrico + SED en un solo programa de escritorio (Electron).
// Los dos sitios viajan dentro del instalador y se sirven con el protocolo app:// (sin internet).
const { app, BrowserWindow, Menu, protocol, net, shell, dialog } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');
const { resolverRutaApp, urlLocalDeSED, esExterna } = require('./lib/rutas');

const RAIZ = path.join(__dirname, 'app');
const VERSION = app.getVersion();

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

let ventanaCAD = null;
let ventanaSED = null;

function crearVentana(url, opciones = {}) {
  const win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 900, minHeight: 600,
    icon: path.join(__dirname, 'build', 'icon.png'),
    backgroundColor: '#0f1216',
    autoHideMenuBar: false,
    webPreferences: { contextIsolation: true, sandbox: true, spellcheck: false },
    ...opciones,
  });
  // Los enlaces a SED (de internet) se abren con la copia local; el resto, en el navegador.
  win.webContents.setWindowOpenHandler(({ url: destino }) => {
    manejarEnlace(destino);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (evento, destino) => {
    if (destino.startsWith('app://')) return;
    evento.preventDefault();
    manejarEnlace(destino);
  });
  win.loadURL(url);
  return win;
}

function manejarEnlace(destino) {
  const local = urlLocalDeSED(destino);
  if (local) abrirSED(local);
  else if (esExterna(destino)) shell.openExternal(destino);
}

function abrirCAD() {
  if (ventanaCAD && !ventanaCAD.isDestroyed()) {
    if (ventanaCAD.isMinimized()) ventanaCAD.restore();
    ventanaCAD.focus();
    return;
  }
  ventanaCAD = crearVentana('app://cad/index.html', { title: 'CAD eléctrico domiciliario' });
  ventanaCAD.on('closed', () => { ventanaCAD = null; });
}

function abrirSED(url = 'app://sed/index.html') {
  // SED lee el proyecto del CAD al cargar: se vuelve a crear la ventana para que tome el nuevo tablero.
  if (ventanaSED && !ventanaSED.isDestroyed()) ventanaSED.destroy();
  ventanaSED = crearVentana(url, { title: 'SED · Simulador de circuitos' });
  ventanaSED.on('closed', () => { ventanaSED = null; });
}

function menu() {
  const plantilla = [
    {
      label: 'Programa',
      submenu: [
        { label: 'CAD eléctrico', accelerator: 'CmdOrCtrl+1', click: abrirCAD },
        { label: 'SED · Simulador', accelerator: 'CmdOrCtrl+2', click: () => abrirSED() },
        { type: 'separator' },
        { role: 'quit', label: 'Salir' },
      ],
    },
    {
      label: 'Ver',
      submenu: [
        { role: 'zoomIn', label: 'Acercar' },
        { role: 'zoomOut', label: 'Alejar' },
        { role: 'resetZoom', label: 'Tamaño normal' },
        { role: 'togglefullscreen', label: 'Pantalla completa' },
        { role: 'reload', label: 'Recargar' },
      ],
    },
    {
      label: 'Ayuda',
      submenu: [{
        label: 'Acerca de',
        click: () => dialog.showMessageBox({
          type: 'info', title: 'Acerca de', message: 'CAD eléctrico + SED',
          detail: `Versión ${VERSION}\nHerramienta de aprendizaje: los valores normativos deben verificarse con la AEA 90364 vigente.\nFunciona sin conexión a internet.`,
        }),
      }],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(plantilla));
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => abrirCAD());
  app.whenReady().then(() => {
    protocol.handle('app', (peticion) => {
      const archivo = resolverRutaApp(RAIZ, peticion.url);
      if (!archivo) return new Response('No encontrado', { status: 404 });
      return net.fetch(pathToFileURL(archivo).toString());
    });
    menu();
    abrirCAD();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) abrirCAD(); });
}
