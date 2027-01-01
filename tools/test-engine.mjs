// Pruebas del núcleo: DQ skinning e IK deben ser exactos en casos conocidos.
import { Transform, dqBlend, Skeleton, solveTwoBoneIK, V } from '../src/engine.js';

let fail = 0;
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const check = (name, cond) => { console.log(cond ? 'OK  ' : 'FAIL', name); if (!cond) fail++; };

// DQ: mezclar identidad con rotación 90° sobre (100,0) al 50% => 45°,
// y la articulación queda fija (sin pérdida de volumen).
const joint = [100, 0], ang = Math.PI / 2;
const t2 = new Transform(ang, V.sub(joint, V.rot(joint, ang)));
const m = dqBlend([{ transform: new Transform(), weight: 0.5 }, { transform: t2, weight: 0.5 }]);
check('DQ ángulo mezcla', near(m.angle, Math.PI / 4));
check('DQ articulación fija', near(m.apply(joint)[0], 100) && near(m.apply(joint)[1], 0));
const solo = dqBlend([{ transform: t2, weight: 1 }]);
check('DQ peso 1 = transformada', near(solo.apply([200, 0])[0], 100) && near(solo.apply([200, 0])[1], 100));

// IK: la muñeca llega exactamente al objetivo con ambos signos de flexión.
for (const [target, bend] of [[[120, 120], 1], [[120, 120], -1], [[0, 190], 1], [[-80, 140], -1]]) {
  const sk = new Skeleton();
  const sh = sk.add('sh', null, [0, 0], 100, { bindAngle: Math.PI / 2 });
  const el = sk.add('el', 'sh', [0, 100], 100, { bindAngle: Math.PI / 2 });
  solveTwoBoneIK(sh, el, [0, 200], target, bend);
  const wrist = el.worldTransform().apply([0, 200]);
  check(`IK target ${target} bend ${bend}`, near(wrist[0], target[0], 1e-4) && near(wrist[1], target[1], 1e-4));
  check(`IK codo a distancia L1 (${target},${bend})`, near(V.len(el.jointPos()), 100, 1e-4));
}
process.exit(fail ? 1 : 0);
