// Issues #4-#7: smootherstep, soft-clamp IK, entrada progresiva de
// arrugas en ropa y substepping fijo en SecondaryChain.
import { easeInOut, smootherstep, softClamp, smoothstep } from '../src/engine.js';
import { SecondaryChain, PHYSICS_DT } from '../src/physics.js';
import { readFileSync } from 'node:fs';

let fail = 0;
const check = (name, ok) => { console.log(`${ok ? 'OK  ' : 'FALLO'} ${name}`); if (!ok) fail++; };

// #4 smootherstep: extremos, simetría y derivada ~0 en los bordes.
check('#4 smootherstep(0)=0 y (1)=1', smootherstep(0) === 0 && smootherstep(1) === 1);
check('#4 easeInOut es smootherstep', easeInOut === smootherstep);
const d = (f, x) => (f(x + 1e-4) - f(x - 1e-4)) / 2e-4;
check('#4 derivada casi nula en bordes', Math.abs(d(smootherstep, 0.001)) < 0.01
  && Math.abs(d(smootherstep, 0.999)) < 0.01);
check('#4 simétrico y monótono', Math.abs(smootherstep(0.3) + smootherstep(0.7) - 1) < 1e-9
  && smootherstep(0.4) < smootherstep(0.6));

// #5 soft-clamp: identidad lejos, nunca supera, frena al acercarse.
check('#5 identidad lejos de límites', softClamp(1.0, 0, 2.6) === 1.0);
check('#5 nunca supera el máximo', softClamp(99, 0, 2.6) <= 2.6 && softClamp(-99, 0, 2.6) >= 0);
const pasoLejos = softClamp(2.0, 0, 2.6) - softClamp(1.9, 0, 2.6);
const pasoCerca = softClamp(2.6, 0, 2.6) - softClamp(2.5, 0, 2.6);
check('#5 frena cerca del límite', pasoCerca < pasoLejos * 0.8 && pasoCerca > 0);

// #6 ropa: amount con smoothstep, entrada más suave que lineal.
const clothing = readFileSync(new URL('../src/clothing.js', import.meta.url), 'utf8');
check('#6 clothing usa smoothstep para amount',
  (clothing.match(/smoothstep\(0, 1\.35, Math\.abs\(flex\)\)/g) || []).length === 3);
check('#6 entrada progresiva (bajo lineal al inicio)',
  smoothstep(0, 1.35, 0.27) < 0.27 / 1.35 && smoothstep(0, 1.35, 1.35) === 1);

// #7 substepping: dt grande equivale a pasos de PHYSICS_DT.
const mk = () => new SecondaryChain({
  restOffsets: [[0, 0], [0, 40], [0, 80], [0, 120]],
  anchorAt: (t) => ({ pos: [Math.sin(t * 6) * 120, 0], angle: Math.sin(t * 6) * 0.4 }),
});
const fino = JSON.stringify(mk().simulate(1.5, PHYSICS_DT));
const grueso = JSON.stringify(mk().simulate(1.5, 1 / 30));
check('#7 dt=1/30 con substepping = dt=1/120', fino === grueso);
check('#7 determinista', JSON.stringify(mk().simulate(1.5, 1 / 30)) === grueso);

if (fail) { console.error(`${fail} fallos`); process.exit(1); }
console.log('test-issues-suavizado: todo OK');
