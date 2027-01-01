// Demo ajuste hombros/piernas/torso: reposo y saludo con el
// esqueleto de forma superpuesto, caminata limpia y cierre.
// Uso: node tools/render-hombros-piernas.mjs [directorio-salida]
import { mkdirSync, writeFileSync } from 'node:fs';
import { frameDrawList, W, H, FPS, DURATION } from '../src/personaje-chica.js';

const outDir = process.argv[2]
  || new URL('../personajes/chica-joven/render-hombros-piernas', import.meta.url).pathname;
mkdirSync(outDir, { recursive: true });
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const frames = [];
for (let f = 0; f < FPS * DURATION; f++) {
  const t = f / FPS;
  // Forma visible en reposo/saludo, se retira antes del salto.
  const formaAlpha = 0.92 * (1 - clamp((t - 3.4) / 0.5, 0, 1));
  frames.push(frameDrawList(t, { forma: formaAlpha > 0.02, formaAlpha }));
}
writeFileSync(`${outDir}/frames.json`, JSON.stringify({ W, H, FPS, frames }));
console.log(`OK ${frames.length} fotogramas en ${outDir}`);
