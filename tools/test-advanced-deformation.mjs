// Pruebas MotorSVG 2.0 Fase 1: pesos editables, suavizado,
// correctivos anatómicos, conservación de volumen, prevención de
// cruces y límites anatómicos de IK.
import {
  Skeleton, solveTwoBoneIK, buildStripMesh, V, ANATOMICAL_LIMITS,
} from '../src/engine.js';
import {
  normalizeWeights, setVertexWeights, paintWeights, assignRigidity,
  smoothWeights, weightRoughness, correctiveAmount, correctiveLocal,
  skinMeshAdvanced, meshArea, CORRECTIVE_PRESETS,
} from '../src/advanced-deformation.js';
import { meshesEnReposo, poseAt, FICHA } from '../src/personaje-chica.js';

let fail = 0;
const check = (name, cond) => {
  console.log(cond ? 'OK  ' : 'FAIL', name);
  if (!cond) fail++;
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

// --- Pesos editables ---
{
  const sk = new Skeleton();
  const a = sk.add('a', null, [0, 0], 100);
  const b = sk.add('b', 'a', [0, 100], 100);
  const w = normalizeWeights([
    { bone: a, weight: 2 }, { bone: b, weight: 1 }, { bone: a, weight: 1 },
  ]);
  check('pesos normalizados y fusionados',
    near(w.reduce((s, x) => s + x.weight, 0), 1) && w.length === 2
    && near(w.find((x) => x.bone === a).weight, 0.75));
  const v = { weights: [{ bone: a, weight: 1 }] };
  setVertexWeights(v, [{ bone: b, weight: 3 }, { bone: a, weight: 1 }]);
  check('setVertexWeights editable', near(v.weights[0].weight, 0.75) && v.weights[0].bone === b);
}

// --- Malla de brazo de prueba ---
function armMesh() {
  const sk = new Skeleton();
  const sh = sk.add('sh', null, [0, 0], 100, { bindAngle: Math.PI / 2 });
  const el = sk.add('el', 'sh', [0, 100], 100, { bindAngle: Math.PI / 2 });
  const mesh = buildStripMesh({
    chain: [{ bone: sh, from: [0, 0], to: [0, 100] },
      { bone: el, from: [0, 100], to: [0, 200] }],
    widthAt: () => 22,
    colorAt: () => [240, 200, 170, 255],
    ringsPerBone: 11,
  });
  return { sk, sh, el, mesh };
}

// --- Suavizado: un peso pintado brusco se reparte a vecinos ---
{
  const { sh, el, mesh } = armMesh();
  paintWeights(mesh, { center: [0, 100], radius: 30, bone: el, strength: 1 });
  const roughBefore = weightRoughness(mesh);
  smoothWeights(mesh, { iterations: 3, factor: 0.4 });
  const roughAfter = weightRoughness(mesh);
  check('suavizado reduce rugosidad de pesos', roughAfter < roughBefore);
  check('pesos siguen sumando 1 tras suavizar',
    mesh.vertices.every((v) => near(v.weights.reduce((s, w) => s + w.weight, 0), 1, 1e-9)));
  // Zona rígida: no acepta pincel ni suavizado
  const { mesh: mesh2, el: el2 } = armMesh();
  assignRigidity(mesh2, [{ from: 0.4, to: 0.6, rigidity: 1 }]);
  const rigidVertex = mesh2.vertices.find((v) => v.rigidity === 1);
  const before = JSON.stringify(rigidVertex.weights.map((w) => [w.bone.id, w.weight]));
  paintWeights(mesh2, { center: rigidVertex.bind, radius: 60, bone: el2, strength: 1 });
  smoothWeights(mesh2, { iterations: 3, factor: 0.5 });
  const after = JSON.stringify(rigidVertex.weights.map((w) => [w.bone.id, w.weight]));
  check('zona rígida no acepta pincel ni suavizado', before === after);
  void sh;
}

// --- Correctivos: interior comprime, exterior estira, independientes ---
{
  const inner = { sGlobal: 0.5, side: -1 };
  const outer = { sGlobal: 0.5, side: 1 };
  const info = { sJoint: 0.5, flex: -1.8, innerSign: -1, type: 'codo' };
  const ci = correctiveLocal(inner, info);
  const co = correctiveLocal(outer, info);
  check('correctivo codo: interior comprime', ci.widthScale < 0.85);
  check('correctivo codo: exterior estira', co.widthScale > 1.05);
  check('correctivo codo: recogido interior hacia el pliegue',
    correctiveLocal({ sGlobal: 0.45, side: -1 }, info).tangentShift > 0
    && ci.tangentShift === 0); // continuo: cero exacto en la junta
  check('correctivo sin flexión no actúa',
    correctiveLocal(inner, { ...info, flex: 0 }).widthScale === 1);
  check('activación satura en el rango anatómico',
    correctiveAmount(3.5, 'codo') === 1
    && correctiveAmount(0.5, 'codo') < correctiveAmount(1.5, 'codo'));
  for (const type of ['codo', 'hombro', 'rodilla', 'cadera']) {
    const c = correctiveLocal(inner, { ...info, type });
    check(`preset ${type} comprime interior`, c.widthScale < 1
      && CORRECTIVE_PRESETS[type].innerCompression > 0);
  }
}

// --- Volumen y cruces al flexionar fuerte ---
{
  const { sh, el, mesh } = armMesh();
  const flex = solveTwoBoneIK(sh, el, [0, 200], [90, 60], -1, ANATOMICAL_LIMITS.codo);
  const info = [{ sJoint: 0.5, flex, innerSign: -1, type: 'codo' }];
  const sinVol = skinMeshAdvanced(mesh, info, { preserveVolume: 0 });
  const conVol = skinMeshAdvanced(mesh, info, { preserveVolume: 0.85 });
  check('volumen conservado acerca el área a reposo',
    Math.abs(conVol.volumeRatio - 1) < Math.abs(sinVol.volumeRatio - 1));
  check('volumen dentro de ±12% en flexión fuerte',
    conVol.volumeRatio > 0.88 && conVol.volumeRatio < 1.12);
  // Sin cruces: en cada anillo el orden lateral se mantiene
  const C = mesh.cols.length;
  let ordered = true;
  for (let r = 0; r < mesh.rings.length; r++) {
    const pts = conVol.deformed.slice(r * C, r * C + C);
    const axis = V.norm(V.sub(pts[C - 1], pts[0]));
    let prev = -Infinity;
    for (const p of pts) {
      const proj = V.dot(p, axis);
      if (proj < prev - 1e-6) ordered = false;
      prev = Math.max(prev, proj);
    }
  }
  check('sin cruces laterales en los anillos', ordered);
  check('área de reposo positiva', meshArea(mesh.vertices.map((v) => v.bind), mesh.quads) > 0);
}

// --- Límites anatómicos de IK ---
{
  // Objetivo imposible pegado al hombro: el codo no hiperflexiona.
  const { sh, el } = armMesh();
  const flex = solveTwoBoneIK(sh, el, [0, 200], [4, 6], -1, ANATOMICAL_LIMITS.codo);
  check('IK codo respeta flexión máxima anatómica',
    Math.abs(flex) <= ANATOMICAL_LIMITS.codo.maxFlex + 1e-9);
  // Rodilla no se dobla al revés: minFlex 0 con objetivo tras la pierna
  const sk = new Skeleton();
  const hip = sk.add('hip', null, [0, 0], 100, { bindAngle: Math.PI / 2 });
  const knee = sk.add('knee', 'hip', [0, 100], 100, { bindAngle: Math.PI / 2 });
  const flexK = solveTwoBoneIK(hip, knee, [0, 200], [-30, 190], 1, ANATOMICAL_LIMITS.rodilla);
  check('IK rodilla dentro de rango', flexK >= 0 && flexK <= ANATOMICAL_LIMITS.rodilla.maxFlex + 1e-9);
  // Rango del hueso raíz: hombro no pasa su límite aunque el objetivo sí
  const { sh: sh2, el: el2 } = armMesh();
  sh2.minAngle = -0.5; sh2.maxAngle = 0.5;
  solveTwoBoneIK(sh2, el2, [0, 200], [-190, -40], -1, ANATOMICAL_LIMITS.codo);
  check('IK respeta rango del hueso raíz', sh2.angle >= -0.5 && sh2.angle <= 0.5);
  // Sin límites explícitos y objetivo alcanzable: sigue exacto
  const { sh: sh3, el: el3 } = armMesh();
  solveTwoBoneIK(sh3, el3, [0, 200], [120, 120], -1);
  const wrist = el3.worldTransform().apply([0, 200]);
  check('IK sin límites sigue llegando exacto',
    near(wrist[0], 120, 1e-4) && near(wrist[1], 120, 1e-4));
}

// --- Integración chica: pesos suavizados, rigidez, determinismo ---
{
  const { body } = meshesEnReposo();
  check('chica: pesos suman 1 en toda la piel',
    Object.values(body).every((mesh) => mesh.vertices.every(
      (v) => near(v.weights.reduce((s, w) => s + w.weight, 0), 1, 1e-9))));
  check('chica: pecho rígido y pliegue de codo blando',
    body.torso.vertices.some((v) => (v.rigidity || 0) >= 0.8)
    && body.armN.vertices.some((v) => v.sGlobal > 0.4 && v.sGlobal < 0.6
      && (v.rigidity || 0) <= 0.1));
  check('chica: altura total ajuste fino 4.70 H', near(FICHA.alturaTotalH, 4.70));
  const p1 = poseAt(2.0), p2 = poseAt(2.0);
  check('pose determinista con límites', p1.armFlex === p2.armFlex
    && Math.abs(p1.armFlex) <= ANATOMICAL_LIMITS.codo.maxFlex + 1e-9);
  let maxKnee = 0, maxElbow = 0;
  for (let t = 0; t <= 12; t += 0.05) {
    const p = poseAt(t);
    maxKnee = Math.max(maxKnee, Math.abs(p.legFlex), Math.abs(p.legFlexF));
    maxElbow = Math.max(maxElbow, Math.abs(p.armFlex));
  }
  check('caminata/saludo dentro de límites anatómicos',
    maxKnee <= ANATOMICAL_LIMITS.rodilla.maxFlex + 1e-9
    && maxElbow <= ANATOMICAL_LIMITS.codo.maxFlex + 1e-9);
}

process.exit(fail ? 1 : 0);
