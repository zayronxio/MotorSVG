import assert from 'node:assert/strict';
import { renderFramesParallel } from '../src/parallel-render.js';
import { frameSalaModelo2, FPS } from '../src/scene25d.js';

function ok(name) {
  console.log(`OK   ${name}`);
}

const moduleUrl = new URL('../src/scene25d.js', import.meta.url).href;
const total = 16;

const seq = [];
for (let f = 0; f < total; f++) seq.push(frameSalaModelo2(f / FPS));

const par2 = await renderFramesParallel({
  moduleUrl,
  exportName: 'frameSalaModelo2',
  total,
  fps: FPS,
  workers: 2,
});
assert.equal(par2.length, total);
assert.deepEqual(par2, seq);
ok('renderFramesParallel (2 hilos) idéntico a secuencial');

const par4 = await renderFramesParallel({
  moduleUrl,
  exportName: 'frameSalaModelo2',
  total,
  fps: FPS,
  workers: 4,
});
assert.equal(par4.length, total);
assert.deepEqual(par4, seq);
ok('renderFramesParallel (4 hilos) idéntico a secuencial');
