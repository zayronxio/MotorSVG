// Pruebas de las utilidades tipo Pose Animator.
import { Skeleton } from '../src/engine.js';
import {
  inverseDistanceWeights, deformBezierSegment, skeletonSvgGroup,
  smoothKeypoint, keypointVisible, poseNetTargets,
} from '../src/pose-animator.js';

let fallos = 0;
const ok = (nombre, cond) => {
  console.log(`${cond ? 'OK  ' : 'FALLO'} ${nombre}`);
  if (!cond) fallos++;
};
const sk = new Skeleton();
const a = sk.add('a', null, [0, 0], 100, { bindAngle: Math.PI / 2 });
const b = sk.add('b', 'a', [0, 100], 100, { bindAngle: Math.PI / 2 });
const bones = [{ bone: a, from: [0, 0], to: [0, 100] },
  { bone: b, from: [0, 100], to: [0, 200] }];

const w = inverseDistanceWeights([4, 96], bones);
ok('pesos normalizados a 1',
  Math.abs(w.reduce((s, x) => s + x.weight, 0) - 1) < 1e-9);
ok('hueso cercano pesa más cerca de su segmento',
  inverseDistanceWeights([2, 20], bones)[0].bone === a
  && inverseDistanceWeights([2, 180], bones)[0].bone === b);

// Bézier con manejadores colineales: tras rotar el hueso b, el
// manejador sigue sobre la recta de las anclas deformadas.
b.setAngle(0.7);
const seg = {
  p0: [0, 60], c0: [0, 100], c1: [0, 140], p1: [0, 180],
  weights: {
    p0: [{ bone: a, weight: 1 }], c0: [{ bone: a, weight: 0.5 }, { bone: b, weight: 0.5 }],
    c1: [{ bone: b, weight: 1 }], p1: [{ bone: b, weight: 1 }],
  },
};
const d = deformBezierSegment(seg);
const cross = (u, v) => u[0] * v[1] - u[1] * v[0];
const axis = [d.p1[0] - d.p0[0], d.p1[1] - d.p0[1]];
const rel = [d.c0[0] - d.p0[0], d.c0[1] - d.p0[1]];
ok('colinealidad conservada tras deformar',
  Math.abs(cross(axis, rel)) / (Math.hypot(...axis) || 1) < 1e-6);

const svg = skeletonSvgGroup({ cuello: [540, 570], codoDer: [770, 800] });
ok('grupo skeleton con anclas nombradas',
  svg.includes('id="skeleton"') && svg.includes('id="codoDer"'));

ok('suavizado por confianza: baja confianza mueve poco',
  Math.abs(smoothKeypoint([0, 0], [100, 0], 0.1)[0]) < 10
  && smoothKeypoint([0, 0], [100, 0], 1)[0] > 50);
ok('ocultamiento por baja confianza',
  !keypointVisible(0.1) && keypointVisible(0.9));

const targets = poseNetTargets({
  rightWrist: { x: 800, y: 500, score: 0.9 },
  leftWrist: { x: 200, y: 900, score: 0.1 },
});
ok('PoseNet: solo objetivos con confianza',
  !!targets.munecaDer && !targets.munecaIzq);

process.exit(fallos ? 1 : 0);
