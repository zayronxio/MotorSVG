// Pruebas de rasterización paralela (tools/raster.py): igualdad con
// la secuencial, orden por índice y fallback ante fallo o cuelgue de
// un trabajador. Se ejecuta el módulo Python real, sin mocks.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const here = dirname(fileURLToPath(import.meta.url));
let ok = 0, total = 0;
const check = (name, cond) => {
  total++;
  if (cond) { ok++; console.log('ok -', name); }
  else console.log('FALLO -', name);
};

// Escena pequeña pero con todos los tipos de dibujo y texto.
const frames = [];
for (let f = 0; f < 12; f++) {
  frames.push([
    { type: 'poly', pts: [[10 + f * 5, 20], [180, 20], [180, 200], [10, 200]],
      fill: [86, 182, 194, 255], stroke: [20, 20, 40, 255], width: 3 },
    { type: 'circle', c: [40 + f * 10, 80], r: 25,
      fill: [224, 108, 117, 255], stroke: null },
    { type: 'line', pts: [[10, 220], [90, 180 + f * 3], [190, 220]],
      stroke: [43, 58, 74, 255], width: 6 },
    { type: 'text', x: 100, y: 150, str: `f${f}`, size: 28, bold: true,
      fill: [247, 243, 234, 255], align: 'center' },
  ]);
}
const data = { W: 200, H: 240, FPS: 30, frames };
const base = mkdtempSync(join(tmpdir(), 'raster-test-'));
const src = join(base, 'frames.json');
writeFileSync(src, JSON.stringify(data));

const hashes = (dir) => readdirSync(dir).sort().map((name) =>
  createHash('sha256').update(readFileSync(join(dir, name))).digest('hex'));
const runCli = (dir, workers) => execFileSync('python3',
  [join(here, 'raster.py'), src, dir, '--workers', String(workers)],
  { encoding: 'utf8' });

const seqDir = join(base, 'seq');
check('CLI secuencial rasteriza 12 PNG',
  /OK 12 PNG/.test(runCli(seqDir, 1)) && readdirSync(seqDir).length === 12);
const seqHashes = hashes(seqDir);
check('orden por índice frame-0000..frame-0011',
  readdirSync(seqDir).sort()[11] === 'frame-0011.png');

for (const w of [2, 4]) {
  const dir = join(base, `w${w}`);
  const out = runCli(dir, w);
  check(`paralelo ${w} trabajadores: salida idéntica a secuencial`,
    /\(paralelo\)/.test(out) &&
    JSON.stringify(hashes(dir)) === JSON.stringify(seqHashes));
}

// Fallback: fallo y cuelgue inyectados solo en trabajadores; el
// resultado debe completarse en secuencial y ser idéntico.
const py = `
import json, sys
sys.path.insert(0, ${JSON.stringify(here)})
import raster
data = json.load(open(${JSON.stringify(src)}))
n, modo = raster.render_frames(data, ${JSON.stringify(join(base, 'fail'))},
    workers=2, _fail_indices=frozenset({3}))
print(modo, n)
n, modo = raster.render_frames(data, ${JSON.stringify(join(base, 'hang'))},
    workers=2, timeout=0.5, _sleep_indices={5: 30})
print(modo, n)
`;
const out = execFileSync('python3', ['-c', py], { encoding: 'utf8' });
check('fallback ante fallo de trabajador completa en secuencial',
  out.includes('paralelo+fallback 12') &&
  JSON.stringify(hashes(join(base, 'fail'))) === JSON.stringify(seqHashes));
check('fallback ante cuelgue (timeout) completa en secuencial',
  (out.match(/paralelo\+fallback 12/g) || []).length === 2 &&
  JSON.stringify(hashes(join(base, 'hang'))) === JSON.stringify(seqHashes));

console.log(`${ok}/${total} pruebas de rasterización paralela`);
if (ok !== total) process.exit(1);
