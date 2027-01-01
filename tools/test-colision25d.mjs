// Pruebas del sistema de colisión con objetos de la escena.
import assert from 'node:assert/strict';
import { Room25D } from '../src/room25d.js';
import {
  huella, seEmpalman, validarEscena, puntoLibre, sobreCaminable,
  segmentoLibre, buscarRuta, moverSinEmpalmar,
} from '../src/collision25d.js';
import { estadoEnSala } from '../src/scene25d.js';

let n = 0;
const ok = (name, cond) => { assert.ok(cond, name); n++; console.log('OK  ', name); };
const room = new Room25D();

ok('escena válida: bloqueantes sin empalmarse', validarEscena(room).ok);
const mesa = huella(room.getFurniture('mesa'));
const alfombra = huella(room.getFurniture('alfombra'));
ok('alfombra caminable puede quedar bajo la mesa', alfombra.walkable && seEmpalman(mesa, alfombra));
ok('centro de la mesa no es libre', !puntoLibre(room, 0, 450));
ok('sobre la alfombra sí se camina', puntoLibre(room, 0, 300) && sobreCaminable(room, 0, 300) === 'alfombra');
ok('centro del sofá no es libre', !puntoLibre(room, 0, 720));
ok('segmento recto a través de la mesa no es libre',
  !segmentoLibre(room, { x: -300, z: 450 }, { x: 300, z: 450 }));

const ruta = buscarRuta(room, { x: -360, z: 240 }, { x: 255, z: 550 });
ok('hay ruta rodeando la mesa', !!ruta && ruta.length >= 3);
ok('cada tramo de la ruta es libre',
  ruta.every((p, i) => i === 0 || segmentoLibre(room, ruta[i - 1], p)));
ok('destino dentro del sofá no tiene ruta',
  buscarRuta(room, { x: -360, z: 240 }, { x: 0, z: 720 }) === null);
const trasSofa = buscarRuta(room, { x: 255, z: 550 }, { x: 0, z: 880 });
ok('ruta tras el sofá rodea sofá y lámpara',
  !!trasSofa && trasSofa.every((p, i) => i === 0 || segmentoLibre(room, trasSofa[i - 1], p)));
ok('determinismo de ruta',
  JSON.stringify(buscarRuta(room, { x: -360, z: 240 }, { x: 255, z: 550 })) === JSON.stringify(ruta));

// Mover hacia la mesa: nunca entra en su huella.
let pos = { x: -300, z: 450 };
for (let i = 0; i < 60; i++) pos = moverSinEmpalmar(room, pos, { x: 300, z: 450 }, 20);
ok('moverSinEmpalmar no atraviesa la mesa', puntoLibre(room, pos.x, pos.z) && pos.x < -100);

// En la demostración, el personaje nunca empalma un bloqueante.
let siempreLibre = true, cruzoAlfombra = false;
for (let t = 0; t <= 15; t += 0.1) {
  const e = estadoEnSala(t);
  if (!puntoLibre(room, e.pos.x, e.pos.z)) siempreLibre = false;
  if (e.sobre === 'alfombra') cruzoAlfombra = true;
}
ok('Modelo 2 nunca empalma muebles en la demo', siempreLibre);
ok('Modelo 2 cruza la alfombra caminable', cruzoAlfombra);
ok('termina detrás del sofá rodeándolo', estadoEnSala(14).pos.z > 800);

console.log(`\ntest-colision25d: ${n}/${n}`);
