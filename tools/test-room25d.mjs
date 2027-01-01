import assert from 'node:assert/strict';
import { Camera25D } from '../src/camera25d.js';
import { Room25D } from '../src/room25d.js';

function ok(name) {
  console.log(`OK   ${name}`);
}

const cam = new Camera25D({
  width: 1080, height: 1920, focalLength: 1200,
  position: { x: 0, y: 260, z: -350 }, pitch: 0.24, yaw: 0,
});
const room = new Room25D();

// 1. Los muebles bloquean el espacio y la alfombra es transitable
assert.equal(room.isPointFree(0, 720), false, 'el sofá debe bloquear');
assert.equal(room.isPointFree(0, 450), false, 'la mesa debe bloquear');
assert.equal(room.isPointFree(-180, 450), true, 'la alfombra fuera de la mesa es transitable');
ok('colisión de muebles y alfombra transitable');

// 2. Asignar posición relativa a un mueble evitando colisiones
const spot = room.findSpot(cam, { near: 'sofa', offset: [0, -140] });
assert.ok(spot !== null);
assert.ok(room.isPointFree(spot.world.x, spot.world.z));
assert.ok(spot.screen.visible && spot.screen.scale > 0);
ok('findSpot asigna posición libre junto al sofá y proyecta escala');

// 3. Lista de dibujo 2.5D generada correctamente
const draw = room.drawList(cam);
assert.ok(draw.some((d) => d.type === 'line'), 'debe incluir la rejilla');
assert.ok(draw.some((d) => d.type === 'poly'), 'debe incluir los muebles');
ok('drawList genera rejilla y muebles en 2.5D');
