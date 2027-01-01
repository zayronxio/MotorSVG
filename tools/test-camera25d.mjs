import assert from 'node:assert/strict';
import { Camera25D } from '../src/camera25d.js';

function ok(name) {
  console.log(`OK   ${name}`);
}

// 1. Distancia focal y FOV consistentes
{
  const cam = new Camera25D({ width: 1080, height: 1920, fovDeg: 60 });
  const f = cam.getFocalLength();
  assert.ok(f > 0);
  assert.ok(Math.abs(cam.getFovDeg() - 60) < 1e-6);
  cam.setFocalLength(1200);
  assert.equal(cam.getFocalLength(), 1200);
  ok('distancia focal y FOV consistentes');
}

// 2. Escala inversamente proporcional a la profundidad
{
  const cam = new Camera25D({
    width: 1000, height: 1000, focalLength: 1000,
    position: { x: 0, y: 0, z: 0 }, pitch: 0, yaw: 0,
  });
  const p1 = cam.project({ x: 100, y: 0, z: 500 });
  const p2 = cam.project({ x: 100, y: 0, z: 1000 });
  assert.ok(p1.visible && p2.visible);
  assert.ok(Math.abs(p1.scale - 2) < 1e-6);
  assert.ok(Math.abs(p2.scale - 1) < 1e-6);
  assert.ok(Math.abs((p1.x - 500) - 200) < 1e-6);
  assert.ok(Math.abs((p2.x - 500) - 100) < 1e-6);
  ok('escala inversamente proporcional a la profundidad');
}

// 3. Ida y vuelta project -> unprojectToPlane en y = 0
{
  const cam = new Camera25D({
    width: 1080, height: 1920, focalLength: 1400,
    position: { x: 50, y: 240, z: -500 }, pitch: 0.25, yaw: 0.15,
  });
  const world = { x: 180, y: 0, z: 420 };
  const scr = cam.project(world);
  assert.ok(scr.visible);
  const back = cam.unprojectToPlane(scr.x, scr.y, 0);
  assert.ok(back !== null);
  assert.ok(Math.abs(back.x - world.x) < 1e-5);
  assert.ok(Math.abs(back.z - world.z) < 1e-5);
  assert.ok(Math.abs(back.scale - scr.scale) < 1e-6);
  ok('ida y vuelta project <-> unprojectToPlane');
}

// 4. La rejilla cambia en función de la cámara y distancia focal
{
  const cam = new Camera25D({ width: 1080, height: 1920, focalLength: 1000 });
  const g1 = cam.gridDrawList({ step: 200, halfX: 400, zMin: 0, zMax: 800 });
  assert.ok(g1.length > 0);

  cam.setFocalLength(1800);
  const g2 = cam.gridDrawList({ step: 200, halfX: 400, zMin: 0, zMax: 800 });
  assert.equal(g1.length, g2.length);
  const diffFocal = Math.abs(g1[0].pts[0][0] - g2[0].pts[0][0])
    + Math.abs(g1[0].pts[0][1] - g2[0].pts[0][1]);
  assert.ok(diffFocal > 1, 'la rejilla debe cambiar al cambiar la distancia focal');

  cam.pitch += 0.2;
  const g3 = cam.gridDrawList({ step: 200, halfX: 400, zMin: 0, zMax: 800 });
  const diffPitch = Math.abs(g2[0].pts[0][1] - g3[0].pts[0][1]);
  assert.ok(diffPitch > 1, 'la rejilla debe cambiar al cambiar el pitch');
  ok('rejilla cambia con distancia focal y cámara');
}
