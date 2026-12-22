// Proyecto de ejemplo (casa de 54 m², cinco ambientes, instalación trifásica). Medidas en cm.
// Se carga con Archivo ▸ Ejemplo y al abrir el programa por primera vez.
import { validarProyecto } from './model.js';

const DATOS = {
 "version": 1,
 "nombre": "Casa de ejemplo",
 "escala": 50,
 "paso": 10,
 "ajustes": {
  "diferencial": true,
  "pat": true,
  "textoRecto": false,
  "numeros": true
 },
 "config": {
  "sistema": "tri",
  "materiales": {
   "bajada": 200
  }
 },
 "muros": [
  {
   "id": "m11",
   "x1": 0,
   "y1": 0,
   "x2": 900,
   "y2": 0,
   "esp": 15
  },
  {
   "id": "m12",
   "x1": 900,
   "y1": 0,
   "x2": 900,
   "y2": 600,
   "esp": 15
  },
  {
   "id": "m13",
   "x1": 900,
   "y1": 600,
   "x2": 0,
   "y2": 600,
   "esp": 15
  },
  {
   "id": "m14",
   "x1": 0,
   "y1": 600,
   "x2": 0,
   "y2": 0,
   "esp": 15
  },
  {
   "id": "m15",
   "x1": 500,
   "y1": 0,
   "x2": 500,
   "y2": 360,
   "esp": 15
  },
  {
   "id": "m16",
   "x1": 0,
   "y1": 360,
   "x2": 900,
   "y2": 360,
   "esp": 15
  },
  {
   "id": "m17",
   "x1": 400,
   "y1": 360,
   "x2": 400,
   "y2": 600,
   "esp": 15
  },
  {
   "id": "m18",
   "x1": 650,
   "y1": 360,
   "x2": 650,
   "y2": 600,
   "esp": 15
  }
 ],
 "aberturas": [
  {
   "id": "o19",
   "muro": "m16",
   "pos": 270,
   "ancho": 80,
   "tipo": "puerta",
   "giro": 1,
   "espejo": true
  },
  {
   "id": "o20",
   "muro": "m16",
   "pos": 450,
   "ancho": 70,
   "tipo": "puerta",
   "giro": 1
  },
  {
   "id": "o21",
   "muro": "m16",
   "pos": 735,
   "ancho": 80,
   "tipo": "puerta",
   "giro": 1
  },
  {
   "id": "o22",
   "muro": "m15",
   "pos": 190,
   "ancho": 80,
   "tipo": "puerta",
   "giro": 1
  },
  {
   "id": "o23",
   "muro": "m11",
   "pos": 250,
   "ancho": 150,
   "tipo": "ventana",
   "giro": 1
  },
  {
   "id": "o24",
   "muro": "m11",
   "pos": 700,
   "ancho": 120,
   "tipo": "ventana",
   "giro": 1
  },
  {
   "id": "o25",
   "muro": "m14",
   "pos": 120,
   "ancho": 120,
   "tipo": "ventana",
   "giro": 1
  },
  {
   "id": "o26",
   "muro": "m13",
   "pos": 375,
   "ancho": 60,
   "tipo": "ventana",
   "giro": 1
  },
  {
   "id": "o27",
   "muro": "m13",
   "pos": 125,
   "ancho": 100,
   "tipo": "ventana",
   "giro": 1
  },
  {
   "id": "o58",
   "muro": "m14",
   "pos": 395,
   "ancho": 80,
   "tipo": "puerta",
   "giro": 1,
   "espejo": false
  },
  {
   "id": "o84",
   "muro": "m12",
   "pos": 120,
   "ancho": 80,
   "tipo": "puerta",
   "giro": 1
  },
  {
   "id": "o87",
   "muro": "m12",
   "pos": 280,
   "ancho": 100,
   "tipo": "ventana",
   "giro": -1
  },
  {
   "id": "o88",
   "muro": "m12",
   "pos": 455,
   "ancho": 100,
   "tipo": "ventana",
   "giro": -1
  }
 ],
 "puntos": [
  {
   "id": "p28",
   "tipo": "luz",
   "x": 165,
   "y": 150,
   "circuito": "c1"
  },
  {
   "id": "p30",
   "tipo": "combinacion",
   "x": 17.5,
   "y": 153.07,
   "circuito": "c1"
  },
  {
   "id": "p31",
   "tipo": "toma2",
   "x": 15,
   "y": 120,
   "circuito": "c2",
   "rot": 90
  },
  {
   "id": "p32",
   "tipo": "toma2",
   "x": 374.14,
   "y": 342.5,
   "circuito": "c2"
  },
  {
   "id": "p33",
   "tipo": "toma1",
   "x": 485,
   "y": 100,
   "circuito": "c2",
   "rot": 270
  },
  {
   "id": "p34",
   "tipo": "aire",
   "x": 478.23,
   "y": 17.5,
   "circuito": "c4"
  },
  {
   "id": "p35",
   "tipo": "luz",
   "x": 660,
   "y": 220,
   "circuito": "c1",
   "num": "1"
  },
  {
   "id": "p37",
   "tipo": "toma2",
   "x": 882.5,
   "y": 298.49,
   "circuito": "c3",
   "rot": 270
  },
  {
   "id": "p38",
   "tipo": "toma1",
   "x": 698.33,
   "y": 17.5,
   "circuito": "c3",
   "rot": 180
  },
  {
   "id": "p39",
   "tipo": "toma1",
   "x": 822.46,
   "y": 17.5,
   "circuito": "c3",
   "rot": 180
  },
  {
   "id": "p40",
   "tipo": "cocina",
   "x": 614.45,
   "y": 17.5,
   "circuito": "c5"
  },
  {
   "id": "p41",
   "tipo": "luz",
   "x": 260,
   "y": 470,
   "circuito": "c1",
   "num": "6"
  },
  {
   "id": "p42",
   "tipo": "interruptor",
   "x": 215.39,
   "y": 377.5,
   "circuito": "c1",
   "num": "6"
  },
  {
   "id": "p43",
   "tipo": "toma2",
   "x": 35.01,
   "y": 377.5,
   "circuito": "c2",
   "rot": 180
  },
  {
   "id": "p44",
   "tipo": "toma1",
   "x": 294.69,
   "y": 582.5,
   "circuito": "c2"
  },
  {
   "id": "p45",
   "tipo": "luz",
   "x": 525,
   "y": 445,
   "circuito": "c1"
  },
  {
   "id": "p46",
   "tipo": "interruptor",
   "x": 494.65,
   "y": 377.5,
   "circuito": "c1"
  },
  {
   "id": "p47",
   "tipo": "toma1",
   "x": 667.5,
   "y": 574.24,
   "circuito": "c3",
   "rot": 90
  },
  {
   "id": "p48",
   "tipo": "luz",
   "x": 775,
   "y": 480,
   "circuito": "c1"
  },
  {
   "id": "p49",
   "tipo": "interruptor",
   "x": 786.71,
   "y": 377.5,
   "circuito": "c1"
  },
  {
   "id": "p50",
   "tipo": "toma1",
   "x": 882.5,
   "y": 544.47,
   "circuito": "c3",
   "rot": 270
  },
  {
   "id": "p54",
   "tipo": "toma1",
   "x": 89.15,
   "y": 342.5,
   "circuito": "c2"
  },
  {
   "id": "p56",
   "tipo": "toma1",
   "x": 650.49,
   "y": 342.5,
   "circuito": "c2"
  },
  {
   "id": "p59",
   "tipo": "combinacion",
   "x": 482.5,
   "y": 254.75,
   "circuito": "c1"
  },
  {
   "id": "p63",
   "tipo": "toma1",
   "x": 417.5,
   "y": 435.99,
   "circuito": "c2",
   "rot": 90
  },
  {
   "id": "p64",
   "tipo": "toma1",
   "x": 73.96,
   "y": 17.5,
   "circuito": "c2"
  },
  {
   "id": "p73",
   "tipo": "luz",
   "x": 885,
   "y": 295,
   "circuito": "c1",
   "num": "7"
  },
  {
   "id": "p74",
   "tipo": "toma1",
   "x": 794.81,
   "y": 342.5,
   "circuito": "c3"
  },
  {
   "id": "p76",
   "tipo": "luz",
   "x": 795,
   "y": 20,
   "circuito": "c1",
   "num": "3"
  },
  {
   "id": "p77",
   "tipo": "interruptor",
   "x": 882.5,
   "y": 258.84,
   "circuito": "c1",
   "num": "7"
  },
  {
   "id": "p81",
   "tipo": "luz",
   "x": 350,
   "y": 265,
   "circuito": "c1"
  },
  {
   "id": "p85",
   "tipo": "combinacion",
   "x": 882.5,
   "y": 165.1,
   "circuito": "c1",
   "num": "1"
  },
  {
   "id": "p86",
   "tipo": "combinacion",
   "x": 517.5,
   "y": 250.02,
   "circuito": "c1"
  },
  {
   "id": "p91",
   "tipo": "combinacion",
   "x": 517.5,
   "y": 249.75,
   "circuito": "c1",
   "rot": 270,
   "num": "1"
  },
  {
   "id": "p92",
   "tipo": "luz",
   "x": 230,
   "y": 210,
   "circuito": "c1"
  },
  {
   "id": "p93",
   "tipo": "toma1",
   "x": 517.5,
   "y": 71.8,
   "circuito": "c3",
   "rot": 90
  },
  {
   "id": "p94",
   "tipo": "toma1",
   "x": 667.5,
   "y": 441.06,
   "circuito": "c3",
   "rot": 90
  },
  {
   "id": "p95",
   "tipo": "luz",
   "x": 875,
   "y": 55,
   "circuito": "c1",
   "num": "3"
  },
  {
   "id": "p96",
   "tipo": "aplique",
   "x": 125,
   "y": 375,
   "circuito": "c1",
   "rot": 180,
   "num": "10"
  },
  {
   "id": "p97",
   "tipo": "interruptor",
   "x": 153.24,
   "y": 377.5,
   "circuito": "c1",
   "num": "10"
  }
 ],
 "muebles": [
  {
   "id": "mu51",
   "tipo": "sofa",
   "x": 155,
   "y": 60,
   "ancho": 200,
   "alto": 90,
   "rot": 0
  },
  {
   "id": "mu52",
   "tipo": "bano",
   "x": 610,
   "y": 445,
   "ancho": 40,
   "alto": 65,
   "rot": 90
  },
  {
   "id": "mu53",
   "tipo": "banera",
   "x": 535,
   "y": 550,
   "ancho": 70,
   "alto": 170,
   "rot": 90
  },
  {
   "id": "mu55",
   "tipo": "mesa",
   "x": 350,
   "y": 265,
   "ancho": 120,
   "alto": 80,
   "rot": 90
  },
  {
   "id": "mu57",
   "tipo": "cocina",
   "x": 655,
   "y": 40,
   "ancho": 60,
   "alto": 60,
   "rot": 180
  },
  {
   "id": "mu60",
   "tipo": "bidet",
   "x": 610,
   "y": 400,
   "ancho": 38,
   "alto": 58,
   "rot": 90
  },
  {
   "id": "mu61",
   "tipo": "pileta",
   "x": 435,
   "y": 470,
   "ancho": 60,
   "alto": 50,
   "rot": 270
  },
  {
   "id": "mu65",
   "tipo": "cama1",
   "x": 100,
   "y": 465,
   "ancho": 90,
   "alto": 190,
   "rot": 0
  },
  {
   "id": "mu66",
   "tipo": "mesadaPileta",
   "x": 860,
   "y": 475,
   "ancho": 180,
   "alto": 60,
   "rot": 270
  },
  {
   "id": "mu67",
   "tipo": "lavarropas",
   "x": 690,
   "y": 555,
   "ancho": 60,
   "alto": 60,
   "rot": 270
  },
  {
   "id": "mu68",
   "tipo": "mesadaPileta",
   "x": 860,
   "y": 260,
   "ancho": 180,
   "alto": 60,
   "rot": 270
  },
  {
   "id": "mu69",
   "tipo": "heladera",
   "x": 550,
   "y": 105,
   "ancho": 70,
   "alto": 70,
   "rot": 90
  },
  {
   "id": "mu70",
   "tipo": "mesada",
   "x": 790,
   "y": 40,
   "ancho": 200,
   "alto": 60,
   "rot": 0
  },
  {
   "id": "mu71",
   "tipo": "placard",
   "x": 355,
   "y": 495,
   "ancho": 180,
   "alto": 60,
   "rot": 270
  },
  {
   "id": "mu72",
   "tipo": "comoda",
   "x": 220,
   "y": 565,
   "ancho": 120,
   "alto": 45,
   "rot": 180
  },
  {
   "id": "mu75",
   "tipo": "termotanque",
   "x": 685,
   "y": 485,
   "ancho": 45,
   "alto": 45,
   "rot": 0
  },
  {
   "id": "mu78",
   "tipo": "mesaRedonda",
   "x": 655,
   "y": 230,
   "ancho": 100,
   "alto": 100,
   "rot": 0
  },
  {
   "id": "mu79",
   "tipo": "muebleTV",
   "x": 115,
   "y": 325,
   "ancho": 150,
   "alto": 40,
   "rot": 180
  },
  {
   "id": "mu80",
   "tipo": "mesaRatona",
   "x": 155,
   "y": 170,
   "ancho": 80,
   "alto": 50,
   "rot": 0
  },
  {
   "id": "mu82",
   "tipo": "biblioteca",
   "x": 475,
   "y": 90,
   "ancho": 90,
   "alto": 30,
   "rot": 90
  }
 ],
 "capas": {
  "muros": true,
  "electrico": true,
  "canos": true,
  "cotas": true,
  "muebles": true,
  "ambientes": true
 },
 "circuitos": [
  {
   "id": "c1",
   "tipo": "IUG",
   "nombre": "IUG 1",
   "color": "#ffd400"
  },
  {
   "id": "c2",
   "tipo": "TUG",
   "nombre": "TUG 1",
   "color": "#4fc3f7"
  },
  {
   "id": "c3",
   "tipo": "TUG",
   "nombre": "TUG 2",
   "color": "#81c784"
  },
  {
   "id": "c4",
   "tipo": "TUE",
   "nombre": "TUE 1 (A/A)",
   "color": "#ff7043"
  },
  {
   "id": "c5",
   "tipo": "TUE",
   "nombre": "TUE 2 (Cocina)",
   "color": "#ba68c8"
  }
 ],
 "ambientes": [
  {
   "id": "a1",
   "tipo": "living-comedor",
   "nombre": "Living-comedor",
   "ancla": {
    "x": 250,
    "y": 180
   }
  },
  {
   "id": "a2",
   "tipo": "cocina",
   "nombre": "Cocina",
   "ancla": {
    "x": 700,
    "y": 180
   }
  },
  {
   "id": "a3",
   "tipo": "dormitorio",
   "nombre": "Dormitorio",
   "ancla": {
    "x": 200,
    "y": 480
   }
  },
  {
   "id": "a4",
   "tipo": "bano",
   "nombre": "Baño",
   "ancla": {
    "x": 525,
    "y": 480
   }
  },
  {
   "id": "a5",
   "tipo": "lavadero",
   "nombre": "Lavadero",
   "ancla": {
    "x": 775,
    "y": 480
   }
  }
 ],
 "seq": 98,
 "tablero": {
  "x": -190,
  "y": 40
 },
 "seccionales": [
  {
   "id": "s10",
   "x": 255,
   "y": 25,
   "rot": 0
  }
 ],
 "cablesTramo": {
  "p38": {
   "cano": "RS19"
  },
  "p41": {
   "cables": "2 x 1,5 + PE",
   "cano": "RS16"
  },
  "k62": {
   "cano": "CSP16",
   "cables": "2 x 1,5 + PE"
  },
  "p36": {
   "cables": "2 x 1,5 + PE",
   "cano": "RL19"
  },
  "p39": {
   "cables": "2 x 2,5 + PE",
   "cano": "RS16"
  },
  "alimentacion": {
   "cables": "4 x 4 + PE",
   "cano": "RS32"
  },
  "p54": {
   "cables": "2 x 2,5 + PE",
   "cano": "RS19"
  },
  "p32": {
   "cables": "2 x 2,5 + PE",
   "cano": "RS19"
  },
  "p59": {
   "cables": "3 x 1",
   "cano": "RS16"
  },
  "p30": {
   "cables": "2 x 1,5 + PE",
   "cano": "RS16"
  },
  "p35": {
   "cables": "2 x 1,5 + PE",
   "cano": "RS19"
  },
  "p73": {
   "cables": "4 x 1",
   "cano": "RS16"
  },
  "p37": {
   "cables": "2 x 2,5 + PE",
   "cano": "RSP16"
  },
  "p76": {
   "cables": "2 x 1,5 + PE",
   "cano": "RS19"
  },
  "p86": {
   "cables": "3 X 1"
  },
  "p74": {
   "cables": "2 x 2,5 + PE",
   "cano": "RS16"
  },
  "p49": {
   "cables": "2 x 1,5 + PE",
   "cano": "RS19"
  },
  "p50": {
   "cables": "2 x 2,5 + PE",
   "cano": "RS16"
  },
  "p46": {
   "cables": "2 x 1,5 + PE",
   "cano": "RL19"
  },
  "p42": {
   "cables": "2 x 1"
  },
  "p56": {
   "cables": "2 x 2,5 + PE",
   "cano": "RL25"
  },
  "p47": {
   "cables": "2 x 2,5 + PE",
   "cano": "RL19"
  },
  "p81": {
   "cables": "2 x 1,5 + 2 x 1 + PE",
   "cano": "RL19"
  },
  "p90": {
   "cables": "3 x 1"
  },
  "p48": {
   "cables": "2 x 1,5 + PE",
   "cano": "RS19"
  },
  "p28": {
   "cables": "2 x 1,5 + PE",
   "cano": "RS16"
  }
 },
 "canerias": [],
 "viasTramo": {
  "p94": {
   "x": 665,
   "y": 360
  }
 }
};

export function ejemploCasa() { return validarProyecto(JSON.parse(JSON.stringify(DATOS))); }
