// Exporta el Modelo 2 en la sala 2.5D: frames.json
// Uso: node tools/render-sala-modelo2.mjs [directorio-salida]
import { mkdirSync, writeFileSync } from 'node:fs';
import { frameSalaModelo2, W, H, FPS, DURATION } from '../src/scene25d.js';
const outDir = process.argv[2]
  || new URL('../personajes/modelo-2-femenino/render-sala', import.meta.url).pathname;
mkdirSync(outDir, { recursive: true });
const frames = [];
const total = Math.round(FPS * DURATION);
for (let f = 0; f < total; f++) frames.push(frameSalaModelo2(f / FPS));
writeFileSync(`${outDir}/frames.json`, JSON.stringify({ W, H, FPS, frames }));
console.log(`OK ${total} fotogramas en ${outDir}`);
