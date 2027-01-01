// Exporta el Modelo 2 en la sala 2.5D: frames.json
// Uso: node tools/render-sala-modelo2.mjs [directorio-salida]
import { mkdirSync, writeFileSync } from 'node:fs';
import { W, FPS, DURATION } from '../src/scene25d.js';
import { renderFramesParallel } from '../src/parallel-render.js';
const outDir = process.argv[2]
  || new URL('../personajes/modelo-2-femenino/render-sala', import.meta.url).pathname;
mkdirSync(outDir, { recursive: true });
const total = Math.round(FPS * DURATION);
const frames = await renderFramesParallel({
  moduleUrl: new URL('../src/scene25d.js', import.meta.url).href,
  exportName: 'frameSalaModelo2',
  total,
  fps: FPS,
});
writeFileSync(`${outDir}/frames.json`, JSON.stringify({ W, H: 1920, FPS, frames }));
console.log(`OK ${total} fotogramas en ${outDir} (multihilo)`);
