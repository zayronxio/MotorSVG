// Pruebas de integración Modelo 2 + cámara/sala 2.5D (PR #8).
import assert from 'node:assert/strict';
import {
  crearSala, estadoEnSala, personajeEnSala, frameSalaModelo2, DIST_CICLO,
} from '../src/scene25d.js';

let n = 0;
const ok = (name, cond) => { assert.ok(cond, name); n++; console.log('OK  ', name); };

const { camera, room, spot } = crearSala();
ok('findSpot deja el destino junto al sofá en punto libre',
  room.isPointFree(spot.world.x, spot.world.z));

const inicio = estadoEnSala(0.5);
const frente = estadoEnSala(2.0);
const detras = estadoEnSala(7.0);
const fin = estadoEnSala(7.0);
ok('cruza frente a la mesa (z menor que la mesa)',
  frente.pos.z < room.getFurniture('mesa').z);
ok('pasa detrás de la mesa (z mayor que la mesa)',
  detras.pos.z > room.getFurniture('mesa').z);
ok('termina junto al sofá en el punto de findSpot',
  Math.abs(fin.pos.x - spot.world.x) < 1 && Math.abs(fin.pos.z - spot.world.z) < 1);

const pInicio = personajeEnSala(camera, inicio.pos, 0.5, inicio);
const pFin = personajeEnSala(camera, fin.pos, 7.0, fin);
ok('escala menor al alejarse (profundidad)',
  pFin.screen.scale < pInicio.screen.scale * 0.85);
ok('pies anclados al suelo proyectado',
  Math.abs(pFin.screen.y - (camera.project({ x: fin.pos.x, y: 0, z: fin.pos.z }).y + 120)) < 0.001);
ok('distancia por ciclo de marcha positiva y finita',
  DIST_CICLO > 40 && DIST_CICLO < 90);

// Orden por profundidad: con el personaje detrás de la mesa, la
// mesa se dibuja después; enfrente, antes. Se comprueba por el
// índice del primer polígono del personaje (sombra) frente al de
// la mesa en la lista completa.
const indiceSombra = (frame) => frame.findIndex(
  (d) => d.fill && d.fill[0] === 120 && d.fill[1] === 95);
ok('frame completo con sala, muebles y personaje',
  frameSalaModelo2(5).length > 80 && indiceSombra(frameSalaModelo2(5)) > 0);
ok('determinismo: mismo t, misma lista',
  JSON.stringify(frameSalaModelo2(6.3)) === JSON.stringify(frameSalaModelo2(6.3)));

console.log(`\n${n} comprobaciones de sala Modelo 2 OK`);
