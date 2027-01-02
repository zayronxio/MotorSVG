// Exporta las dos escenas de baile: con MotorSVG y tradicional.
// Uso: node tools/render-baile.mjs [directorio-salida]
// El motor se calcula con física incremental secuencial (mismo
// resultado que frame(t) puro, sin resimular desde t=0).
import { mkdirSync, writeFileSync } from 'node:fs';
import { frameBailePareja, W, H, FPS, DURATION } from '../src/baile-pareja.js';
import { frameBaileTradicional } from '../src/baile-tradicional.js';
import { renderFramesSequential } from '../src/physics.js';
const outDir = process.argv[2] || '/tmp/baile';
mkdirSync(outDir, { recursive: true });
const total = Math.round(FPS * DURATION);
const times = Array.from({ length: total }, (_, f) => f / FPS);
{
  const t0 = Date.now();
  const { frames, session } = renderFramesSequential(frameBailePareja, times);
  writeFileSync(`${outDir}/motor-frames.json`,
    JSON.stringify({ W, H, FPS, frames }));
  console.log(`OK motor: ${total} fotogramas, cálculo ${((Date.now() - t0) / 1000).toFixed(1)} s`
    + ` (física incremental: ${session.stats.incrementalSteps} pasos,`
    + ` puros ${session.stats.pureSteps}, resets ${session.stats.resets})`);
}
{
  const t0 = Date.now();
  const frames = times.map((t) => frameBaileTradicional(t));
  writeFileSync(`${outDir}/tradicional-frames.json`,
    JSON.stringify({ W, H, FPS, frames }));
  console.log(`OK tradicional: ${total} fotogramas, cálculo ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
