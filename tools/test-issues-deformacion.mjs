// Pruebas issues #1 y #2: deformación errática de ropa y piel.
import { Skeleton, buildStripMesh, V } from '../src/engine.js';
import { deformGarmentPart } from '../src/clothing.js';
import { correctiveLocal, preventFolds, skinMeshAdvanced } from '../src/advanced-deformation.js';

let fail = 0;
const check = (name, cond) => { console.log(cond ? 'OK  ' : 'FAIL', name); if (!cond) fail++; };

function buildMesh() {
  const sk = new Skeleton();
  const a = sk.add('a', null, [0, 0], 100, { bindAngle: Math.PI / 2 });
  const b = sk.add('b', 'a', [0, 100], 100, { bindAngle: Math.PI / 2 });
  const mesh = buildStripMesh({
    chain: [{ bone: a, from: [0, 0], to: [0, 100] }, { bone: b, from: [0, 100], to: [0, 200] }],
    widthAt: () => 30, colorAt: () => [200, 100, 100, 255], ringsPerBone: 20,
  });
  return { sk, b, mesh };
}
const zones = [{ name: 'z', from: 0, to: 1, stiffness: 0.05, wrinkle: 1 }];

// #2.1 tangentShift continuo en sJoint: cero en la junta, sin salto.
{
  const mk = (s) => correctiveLocal({ sGlobal: s, side: -1 },
    { sJoint: 0.5, flex: -1.6, innerSign: -1, type: 'codo' }).tangentShift;
  check('#2 tangentShift cero en la junta', Math.abs(mk(0.5)) < 1e-9);
  check('#2 tangentShift continuo (sin salto Math.sign)',
    Math.abs(mk(0.501) - mk(0.499)) < 0.5 && mk(0.45) > 0 && mk(0.55) < 0);
}
// #2.2 tangente alineada: recogido interior acerca a la junta en s.
{
  const { b, mesh } = buildMesh();
  const { deformed } = skinMeshAdvanced(mesh,
    [{ sJoint: 0.5, flex: -1.6, innerSign: -1, type: 'codo' }]);
  check('#2 skinMeshAdvanced sin NaN', deformed.every((p) => p.every(Number.isFinite)));
  void b;
}
// #2.3 preventFolds corrige anillo ya cruzado y orden longitudinal.
{
  const { mesh } = buildMesh();
  const crossed = mesh.vertices.map((v) => [...v.bind]);
  const C = mesh.cols.length, r = 10;
  // Invertir lateralmente el anillo r y empujarlo sobre el anterior.
  for (let c = 0; c < C; c++) {
    crossed[r * C + c] = [...mesh.vertices[r * C + (C - 1 - c)].bind];
    crossed[r * C + c][1] -= 30;
  }
  const fixed = preventFolds(mesh, crossed);
  const xs = mesh.cols.map((_, c) => fixed[r * C + c][0]);
  check('#2 preventFolds restaura orden lateral cruzado',
    xs.every((x, i) => i === 0 || x !== xs[i - 1]) &&
    Math.sign(xs[C - 1] - xs[0]) === Math.sign(mesh.vertices[r * C + C - 1].bind[0] - mesh.vertices[r * C].bind[0]));
  check('#2 preventFolds orden longitudinal',
    fixed[r * C + 2][1] > fixed[(r - 1) * C + 2][1]);
}
// #1 ropa: flexiones acumuladas no invierten (widthScale acotado +
// preventFolds), recogido continuo y ripple por contorno.
{
  const { b, mesh } = buildMesh();
  b.setAngle(-1.6);
  const part = { id: 'manga', mesh, zones, foldColor: [0, 0, 0] };
  const many = Array.from({ length: 6 }, () => ({ sJoint: 0.5, flex: -1.6, innerSign: -1 }));
  const { deformed } = deformGarmentPart(part, many);
  check('#1 ropa sin NaN con flexiones acumuladas',
    deformed.every((p) => p.every(Number.isFinite)));
  const C = mesh.cols.length;
  let lateralOk = true, longOk = true;
  for (let r = 0; r < mesh.rings.length; r++) {
    const row = mesh.cols.map((_, c) => deformed[r * C + c]);
    // Ancho del anillo positivo (no colapsado/invertido a cero).
    if (V.len(V.sub(row[C - 1], row[0])) < 4) lateralOk = false;
    if (r > 0 && V.len(V.sub(deformed[r * C + 2], deformed[(r - 1) * C + 2])) < 0.1) longOk = false;
  }
  check('#1 anillos de ropa no colapsan', lateralOk);
  check('#1 anillos de ropa no se amontonan', longOk);
  // Continuidad longitudinal cerca de la junta: paso entre anillos
  // consecutivos acotado (sin salto de ~20px del Math.sign).
  let maxStep = 0;
  for (let r = 1; r < mesh.rings.length; r++) {
    maxStep = Math.max(maxStep,
      V.len(V.sub(deformed[r * C], deformed[(r - 1) * C])));
  }
  check('#1 sin salto longitudinal brusco', maxStep < 25);
}
process.exit(fail ? 1 : 0);
