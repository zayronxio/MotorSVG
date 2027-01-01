// Exporta el Modelo 2 femenino: frames.json + SVG clave.
// Uso: node tools/render-modelo2.mjs [directorio-salida]
import { mkdirSync, writeFileSync } from 'node:fs';
import { frameDrawListModelo2, W, H, FPS, DURATION } from '../src/personaje-modelo2.js';
const outDir = process.argv[2]
  || new URL('../personajes/modelo-2-femenino/render-modelo2', import.meta.url).pathname;
mkdirSync(outDir, { recursive: true });
const frames = [];
const total = Math.round(FPS * DURATION);
for (let f = 0; f < total; f++) frames.push(frameDrawListModelo2(f / FPS));
writeFileSync(`${outDir}/frames.json`, JSON.stringify({ W, H, FPS, frames }));
console.log(`OK ${total} fotogramas en ${outDir}`);
