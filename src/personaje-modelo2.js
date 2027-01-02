// Modelo 2 femenino — idea rescatada de la rama
// propuesta/modelo-2-y-masculino (PR #3) y mejorada con la
// referencia de Adolfo: flat sin contorno, cabello largo castaño,
// top turquesa de manga corta, pantalón ancho rosa pálido de tiro
// alto, tacones rojos. Proporciones actuales de Adolfo (4.70 H,
// hombros visibles = cadera, cintura contorneada, curva de cadera
// desde la rodilla), extremidades segmentadas, pivotes con nombres
// del motor aparejados al esqueleto de forma, manos y rostro
// simple intercambiable por capas (la referencia va sin rostro).
//
// Enfoque nuevo de Adolfo (2027-01-01): piel solo donde se ve
// (brazos, tobillos y pies, más manos y rostro por capas); la forma
// del torso y las piernas la da la ropa. La ropa se dibuja en SVG
// con curvas dinámicas (src/dynamic-curves.js): contornos Bézier
// con nodos que siguen al cuerpo, que se acortan cuando los nodos
// se acercan en vez de hacer bucles, con recogido visible. Cada
// lateral del pantalón se dibuja con 2 nodos (inicio y fin); si la
// rodilla colisiona con un lateral se agrega un nodo nuevo con una
// curva pequeña que simula la rodilla empujando la tela, y
// desaparece suave al dejar de colisionar. El bajo conserva la
// inercia de las cadenas SecondaryChain como desplazamiento de sus
// nodos. Zapatillas rojas mejoradas con los estados de marcha del
// motor y contacto sin deslizamiento en apoyo.
import {
  V, clamp, smoothstep, easeInOut, buildStripMesh, skinMesh,
  Skeleton, solveTwoBoneIK, ANATOMICAL_LIMITS,
} from './engine.js';
import { dynamicChain, pantLateral } from './dynamic-curves.js';
import { SecondaryChain, ribbonPolygon } from './physics.js';
import { createBodyShape, smoothProfile, torsoContourSides, bodyShapeDrawList } from './body-shape.js';
import { gaitState } from './footwear.js';
import { FICHA } from './personaje-chica.js';

export const W = 1080, H = 1920, FPS = 30, DURATION = 14;
export const PALETA = {
  piel: [242, 166, 140, 255], pielSombra: [227, 141, 115, 255],
  cabello: [74, 28, 28, 255], cabelloLuz: [112, 52, 46, 255],
  top: [75, 158, 184, 255], topSombra: [58, 128, 152, 255],
  pantalon: [248, 213, 205, 255], pantalonSombra: [239, 194, 186, 255],
  tacon: [227, 104, 91, 255], taconSombra: [196, 82, 72, 255],
};
const shade = (c, f) => [c[0] * f, c[1] * f, c[2] * f, c[3]];
const Q = (x, y) => [540 + x * 3, 285 + y * 3]; // ficha -> px

// Proporciones propias del Modelo 2 (ajuste de Adolfo): torso 30%
// más compacto que la chica (1.22 H -> 0.85 H hombro-pelvis),
// piernas más largas (2.47 H), altura total intacta 4.70 H.
// Curva de cadera más amplia y curvada: máximo 185 px (1.23 H) en
// y=218, 15% de H bajo el pivote (y=203), bajada pronunciada a
// y=195 (8% de H arriba), cintura contorneada 0.68 H en y=185,
// curva progresiva desde la rodilla (y=326).
export const PIVOTES2 = {
  centroCabeza: [0, 50], cuello: [0, 100], pecho: [0, 150], cintura: [0, 185],
  pelvis: [0, 203], hombroIzq: [-44, 118], hombroDer: [44, 118],
  codoIzq: [-50, 184], codoDer: [50, 184], munecaIzq: [-48, 246], munecaDer: [48, 246],
  caderaIzq: [-30, 203], caderaDer: [30, 203], rodillaIzq: [-28, 326], rodillaDer: [28, 326],
  tobilloIzq: [-27, 450], tobilloDer: [27, 450],
};
const P = {
  head: Q(...PIVOTES2.centroCabeza), neck: Q(...PIVOTES2.cuello),
  pecho: Q(...PIVOTES2.pecho), cintura: Q(...PIVOTES2.cintura), pelvis: Q(...PIVOTES2.pelvis),
  shN: Q(...PIVOTES2.hombroDer), elN: Q(...PIVOTES2.codoDer), wrN: Q(...PIVOTES2.munecaDer),
  shF: Q(...PIVOTES2.hombroIzq), elF: Q(...PIVOTES2.codoIzq), wrF: Q(...PIVOTES2.munecaIzq),
  hipN: Q(...PIVOTES2.caderaDer), kneeN: Q(...PIVOTES2.rodillaDer), ankN: Q(...PIVOTES2.tobilloDer),
  hipF: Q(...PIVOTES2.caderaIzq), kneeF: Q(...PIVOTES2.rodillaIzq), ankF: Q(...PIVOTES2.tobilloIzq),
};
export const CURVA_CADERA2 = { pivoteY: 203, maxY: 218, bajadaY: 195, rodillaY: 326, cinturaY: 185, maxHalf: 185 };
export const FORMA2 = createBodyShape({
  torsoStations: [
    { y: 106, half: 90 }, { y: 118, half: 152 }, { y: 138, half: 144 },
    { y: 156, half: 138 }, { y: 172, half: 118 }, { y: 185, half: 102 },
    { y: 190, half: 116 }, { y: 195, half: 140 }, { y: 203, half: 164 },
    { y: 218, half: 185 }, { y: 238, half: 178 }, { y: 266, half: 164 },
    { y: 296, half: 150 }, { y: 326, half: 138 },
  ],
  limbStations: {
    brazo: [[0, 38], [0.5, 33], [1, 28]],
    antebrazo: [[0, 28], [0.5, 24], [1, 16]],
    muslo: [[0, 64], [0.12, 96], [0.3, 86], [0.55, 68], [0.8, 56], [1, 46]],
    pantorrilla: [[0, 46], [0.3, 47], [0.7, 34], [1, 26]],
  },
});
export const formaHalf2 = (y) => FORMA2.halfWidthAt(y);
const len2 = (a, b) => V.len(V.sub(P[b], P[a]));
const ang2 = (a, b) => Math.atan2(P[b][1] - P[a][1], P[b][0] - P[a][0]);
function buildSkeleton2() {
  const sk = new Skeleton();
  sk.add('pelvis', null, P.pelvis, len2('pelvis', 'cintura'), { bindAngle: ang2('pelvis', 'cintura'), minAngle: -0.35, maxAngle: 0.35 });
  sk.add('spine', 'pelvis', P.cintura, len2('cintura', 'pecho'), { bindAngle: ang2('cintura', 'pecho'), minAngle: -0.3, maxAngle: 0.3 });
  sk.add('chest', 'spine', P.pecho, len2('pecho', 'neck'), { bindAngle: ang2('pecho', 'neck'), minAngle: -0.45, maxAngle: 0.45 });
  sk.add('neck', 'chest', P.neck, len2('neck', 'head'), { bindAngle: ang2('neck', 'head'), minAngle: -0.4, maxAngle: 0.4 });
  sk.add('head', 'neck', P.head, 0, { minAngle: -0.65, maxAngle: 0.65 });
  sk.add('shN', 'chest', P.shN, len2('shN', 'elN'), { bindAngle: ang2('shN', 'elN'), minAngle: ANATOMICAL_LIMITS.hombro.rootRange[0], maxAngle: ANATOMICAL_LIMITS.hombro.rootRange[1] });
  sk.add('elN', 'shN', P.elN, len2('elN', 'wrN'), { bindAngle: ang2('elN', 'wrN'), minAngle: -2.85, maxAngle: 0.15 });
  sk.add('shF', 'chest', P.shF, len2('shF', 'elF'), { bindAngle: ang2('shF', 'elF'), minAngle: -0.85, maxAngle: 2.95 });
  sk.add('elF', 'shF', P.elF, len2('elF', 'wrF'), { bindAngle: ang2('elF', 'wrF'), minAngle: -0.15, maxAngle: 2.85 });
  sk.add('hipN', 'pelvis', P.hipN, len2('hipN', 'kneeN'), { bindAngle: ang2('hipN', 'kneeN'), minAngle: ANATOMICAL_LIMITS.cadera.rootRange[0], maxAngle: ANATOMICAL_LIMITS.cadera.rootRange[1] });
  sk.add('kneeN', 'hipN', P.kneeN, len2('kneeN', 'ankN'), { bindAngle: ang2('kneeN', 'ankN'), minAngle: -0.05, maxAngle: 2.45 });
  sk.add('hipF', 'pelvis', P.hipF, len2('hipF', 'kneeF'), { bindAngle: ang2('hipF', 'kneeF'), minAngle: ANATOMICAL_LIMITS.cadera.rootRange[0], maxAngle: ANATOMICAL_LIMITS.cadera.rootRange[1] });
  sk.add('kneeF', 'hipF', P.kneeF, len2('kneeF', 'ankF'), { bindAngle: ang2('kneeF', 'ankF'), minAngle: -0.05, maxAngle: 2.45 });
  return sk;
}
export function articulacionesModelo2(pose) {
  const { sk, bobY } = pose;
  const jp = (id) => { const p = sk.get(id).jointPos(); return [p[0], p[1] + bobY]; };
  const end = (id, bind) => { const p = sk.get(id).worldTransform().apply(bind); return [p[0], p[1] + bobY]; };
  return {
    cabeza: jp('head'), cuello: jp('neck'), pecho: jp('chest'), cintura: jp('spine'), pelvis: jp('pelvis'),
    hombroDer: jp('shN'), codoDer: jp('elN'), munecaDer: end('elN', P.wrN),
    hombroIzq: jp('shF'), codoIzq: jp('elF'), munecaIzq: end('elF', P.wrF),
    caderaDer: jp('hipN'), rodillaDer: jp('kneeN'), tobilloDer: end('kneeN', P.ankN),
    caderaIzq: jp('hipF'), rodillaIzq: jp('kneeF'), tobilloIzq: end('kneeF', P.ankF),
  };
}
export function formaEnPoseModelo2(pose, alpha = 0.95) {
  const J = articulacionesModelo2(pose);
  const { sk, bobY } = pose;
  const torsoPt = (p, xSigned) => {
    const yFicha = (p[1] - 285) / 3;
    const pelvisT = sk.get('pelvis').worldTransform();
    const spineT = sk.get('spine').worldTransform();
    const chestT = sk.get('chest').worldTransform();
    const hipT = sk.get(xSigned >= 0 ? 'hipN' : 'hipF').worldTransform();
    const kneeT = sk.get(xSigned >= 0 ? 'kneeN' : 'kneeF').worldTransform();
    let q;
    if (yFicha > 285) q = V.lerp(hipT.apply(p), kneeT.apply(p), (yFicha - 285) / 41);
    else if (yFicha > 210) q = hipT.apply(p);
    else if (yFicha > 192) q = V.lerp(pelvisT.apply(p), hipT.apply(p), (yFicha - 192) / 18);
    else if (yFicha > 170) q = V.lerp(spineT.apply(p), pelvisT.apply(p), (yFicha - 170) / 22);
    else if (yFicha > 138) q = V.lerp(chestT.apply(p), spineT.apply(p), (yFicha - 138) / 32);
    else q = chestT.apply(p);
    return [q[0], q[1] + bobY];
  };
  const torsoSides = torsoContourSides(FORMA2, {
    y0: 106, y1: 326, samples: 60, centerX: 0,
    transformPoint: ([x, y]) => torsoPt([540 + x, Q(0, y)[1]], x),
  });
  const limbs = [
    { a: J.hombroDer, b: J.codoDer, stations: FORMA2.limbStations.brazo },
    { a: J.codoDer, b: J.munecaDer, stations: FORMA2.limbStations.antebrazo },
    { a: J.hombroIzq, b: J.codoIzq, stations: FORMA2.limbStations.brazo },
    { a: J.codoIzq, b: J.munecaIzq, stations: FORMA2.limbStations.antebrazo },
    { a: J.caderaDer, b: J.rodillaDer, stations: FORMA2.limbStations.muslo },
    { a: J.rodillaDer, b: J.tobilloDer, stations: FORMA2.limbStations.pantorrilla },
    { a: J.caderaIzq, b: J.rodillaIzq, stations: FORMA2.limbStations.muslo },
    { a: J.rodillaIzq, b: J.tobilloIzq, stations: FORMA2.limbStations.pantorrilla },
  ];
  const { cabeza, ...landmarks } = J;
  return bodyShapeDrawList({
    landmarks, torsoSides, limbs, alpha,
    spine: [J.cuello, J.pecho, J.cintura, J.pelvis],
    links: [['cuello', 'hombroDer'], ['cuello', 'hombroIzq'],
      ['pelvis', 'caderaDer'], ['pelvis', 'caderaIzq'], ['caderaIzq', 'caderaDer']],
  });
}

// Línea de tiempo propia sobre la pose del motor: reposo con forma,
// saludo, caminata larga (pantalón reaccionando), pose de la
// referencia (pierna flexionada atrás + saludo, como la primera
// figura) y cierre en reposo.
// Pose de baile por código: paso lateral alterno a 120 bpm,
// brazos que suben alternos con acento de ambos cada 4 s,
// rodillas que se levantan más en la sección central, balanceo
// de pelvis/torso/cabeza en contrafase. Todo por IK del motor.
function poseBaileModelo2(t, baile, fase) {
  const sk = buildSkeleton2();
  const b = (id) => sk.get(id);
  const w = Math.PI * 2; // un ciclo de paso por segundo (2 tiempos)
  const s = Math.sin(w * t + fase);
  const liftN = Math.max(0, Math.sin(w * t + fase));
  const liftF = Math.max(0, -Math.sin(w * t + fase));
  const rodillas = 1 + 0.9 * smoothstep(13, 14, t) * (1 - smoothstep(19, 20, t));
  const acento = smoothstep(3.4, 3.7, t % 4) * (1 - smoothstep(3.95, 4.0, t % 4));
  const bobY = baile * (10 + 16 * Math.abs(Math.cos(w * t + fase)));
  b('pelvis').setAngle(0.13 * s * baile);
  b('spine').setAngle(-0.09 * s * baile);
  b('chest').setAngle(0.15 * s * baile);
  b('neck').setAngle(-0.08 * s * baile);
  b('head').setAngle(-0.20 * s * baile);
  const upN = clamp(0.5 + 0.5 * Math.sin(w * t + fase + Math.PI / 2) + acento, 0, 1);
  const upF = clamp(0.5 - 0.5 * Math.sin(w * t + fase + Math.PI / 2) + acento, 0, 1);
  const wrN = V.lerp(Q(92, 168), Q(112, 30), easeInOut(upN * baile));
  const wrF = V.lerp(Q(-92, 168), Q(-112, 30), easeInOut(upF * baile));
  const armFlex = solveTwoBoneIK(b('shN'), b('elN'), P.wrN, wrN, -1, ANATOMICAL_LIMITS.codo);
  solveTwoBoneIK(b('shF'), b('elF'), P.wrF, wrF, 1, ANATOMICAL_LIMITS.codo);
  const ankN = [P.ankN[0] + baile * (68 * s + 40 * liftN),
    P.ankN[1] - bobY - baile * 150 * rodillas * liftN * liftN];
  const ankF = [P.ankF[0] + baile * (68 * s - 40 * liftF),
    P.ankF[1] - bobY - baile * 150 * rodillas * liftF * liftF];
  const legFlex = solveTwoBoneIK(b('hipN'), b('kneeN'), P.ankN, ankN, 1, ANATOMICAL_LIMITS.rodilla);
  const legFlexF = solveTwoBoneIK(b('hipF'), b('kneeF'), P.ankF, ankF, 1, ANATOMICAL_LIMITS.rodilla);
  return {
    sk, waveAmt: acento, legDemo: baile, refPose: 0,
    walkPhase: w * t + fase, stepN: s, stepF: -s,
    gaitN: gaitState(t + fase / w), gaitF: gaitState(t + fase / w + 0.5),
    armFlex, legFlex, legFlexF, bobY,
  };
}

export function poseModelo2(t, { zancada = 46, caminata = null, saludo = null, baile = 0, fase = 0 } = {}) {
  if (baile > 0) return poseBaileModelo2(t, baile, fase);
  const sk = buildSkeleton2();
  const b = (id) => sk.get(id);
  const waveAmt = saludo ?? clamp(
    smoothstep(1.2, 1.9, t) * (1 - smoothstep(3.2, 3.7, t)), 0, 1);
  const legDemo = caminata ?? (smoothstep(3.7, 4.3, t) * (1 - smoothstep(8.2, 8.7, t)));
  // Flexión de rodilla para ver el nodo nuevo empujando el lateral:
  // la pierna cercana se levanta flexionada, rodilla hacia afuera.
  const refPose = caminata != null ? 0 : easeInOut(smoothstep(8.7, 9.4, t) * (1 - smoothstep(10.6, 11.3, t)));
  const breathe = Math.sin(t * 2.1) * 0.016;
  b('chest').setAngle(breathe - 0.04 * waveAmt);
  b('spine').setAngle(-breathe * 0.6);
  b('head').setAngle(-0.13 * waveAmt + Math.sin(t * 1.7) * 0.025);
  b('neck').setAngle(-0.04 * waveAmt);
  const waveTarget = [Q(132, 62)[0] + Math.sin(t * Math.PI * 3.0) * 62,
    Q(132, 62)[1] + Math.cos(t * Math.PI * 3.0) * 22];
  const restTarget = Q(50, 248);
  const armTarget = V.lerp(restTarget, waveTarget, easeInOut(waveAmt));
  const armFlex = solveTwoBoneIK(b('shN'), b('elN'), P.wrN, armTarget, -1, ANATOMICAL_LIMITS.codo);
  const walkPhase = (t - 3.7) * Math.PI * 1.5;
  const gaitN = gaitState((t - 3.7) / 1.15);
  const gaitF = gaitState((t - 3.7) / 1.15 + 0.5);
  const bobWalk = legDemo * (5 + 7 * Math.abs(Math.cos(walkPhase)));
  const footTarget = (ank, gait) => V.lerp([ank[0], ank[1]],
    [ank[0] + gait.xNorm * zancada, ank[1] - gait.liftNorm * 78 - bobWalk],
    easeInOut(legDemo));
  let legFlex = solveTwoBoneIK(b('hipN'), b('kneeN'), P.ankN,
    footTarget(P.ankN, gaitN), 1, ANATOMICAL_LIMITS.rodilla);
  let legFlexF = solveTwoBoneIK(b('hipF'), b('kneeF'), P.ankF,
    footTarget(P.ankF, gaitF), 1, ANATOMICAL_LIMITS.rodilla);
  b('shF').setAngle(-0.04 + Math.sin(t * 2.1) * 0.025 - legDemo * gaitN.xNorm * 0.34);
  b('elF').setAngle(0.10 + legDemo * 0.22);
  if (refPose > 0.001) {
    // Tobillo recogido hacia adentro y arriba: la rodilla flexiona
    // y empuja contra el lateral externo del pantalón.
    const kneeTarget = V.lerp(P.ankN, Q(14, 400), refPose);
    legFlex = solveTwoBoneIK(b('hipN'), b('kneeN'), P.ankN,
      kneeTarget, 1, ANATOMICAL_LIMITS.rodilla);
    b('shF').setAngle(-0.04 - 0.35 * refPose);
    b('elF').setAngle(0.10 + 0.5 * refPose);
  }
  const bobY = Math.sin(t * 2.1) * 3.5 * (1 - legDemo) + bobWalk - 14 * refPose;
  return { sk, waveAmt, legDemo, refPose, walkPhase, stepN: gaitN.xNorm,
    stepF: gaitF.xNorm, gaitN, gaitF, armFlex, legFlex, legFlexF, bobY };
}

const poseCache = new Map();
function poseCached(tau, poseOpts = null) {
  const key = Math.round(tau * 120) + '|' + JSON.stringify(poseOpts || {});
  if (!poseCache.has(key)) {
    poseCache.set(key, poseModelo2(Math.round(tau * 120) / 120, poseOpts || {}));
  }
  return poseCache.get(key);
}
function boneAnchor(boneId, bindPoint, poseOpts = null) {
  return (tau) => {
    const { sk, bobY } = poseCached(tau, poseOpts);
    const p = sk.get(boneId).worldTransform().apply(bindPoint);
    return { pos: [p[0], p[1] + bobY], angle: 0 };
  };
}
// Colisores cápsula de pierna para el bajo del pantalón.
function legColliders(side, poseOpts = null) {
  return (tau) => {
    const J = articulacionesModelo2(poseCached(tau, poseOpts));
    const hip = side === 'N' ? J.caderaDer : J.caderaIzq;
    const knee = side === 'N' ? J.rodillaDer : J.rodillaIzq;
    const ank = side === 'N' ? J.tobilloDer : J.tobilloIzq;
    return [
      { a: hip, b: knee, r: 60 },
      { a: knee, b: ank, r: 56 },
    ];
  };
}
const bodyCollidersCon = (poseOpts = null) => (tau) => {
  const J = articulacionesModelo2(poseCached(tau, poseOpts));
  return [
    { c: J.cabeza, r: 126 },
    { a: J.pecho, b: J.pelvis, r: 138 },
  ];
};
const strand = (n, lenPx, bend) => Array.from({ length: n }, (_, i) => {
  const f = i / (n - 1);
  return [bend * Math.sin(f * Math.PI * 0.75), lenPx * f];
});

// Cadenas del bajo ancho: dos bordes libres por pierna (externo e
// interno), ancladas a media pantorrilla, con inercia y colisión
// contra las cápsulas de la pierna.
export function hemChains(poseOpts = null) {
  const mk = (side, ank, sgn, nombre) => new SecondaryChain({
    seqKey: `modelo2.hem.${nombre}`,
    seqSignature: JSON.stringify(poseOpts || {}),
    restOffsets: strand(6, 132, sgn * 42),
    anchorAt: boneAnchor(side === 'N' ? 'kneeN' : 'kneeF',
      [ank[0] + sgn * 58, ank[1] - 128], poseOpts),
    gravity: 2100, damping: 0.986, stiffness: 0.045, iterations: 4,
    colliders: legColliders(side, poseOpts),
  });
  return {
    extN: mk('N', P.ankN, 1, 'extN'), intN: mk('N', P.ankN, -1, 'intN'),
    extF: mk('F', P.ankF, -1, 'extF'), intF: mk('F', P.ankF, 1, 'intF'),
  };
}
export function hairChainsModelo2(poseOpts = null) {
  return {
    izq: new SecondaryChain({
      seqKey: 'modelo2.hair.izq',
      seqSignature: JSON.stringify(poseOpts || {}),
      restOffsets: strand(9, 525, -54),
      anchorAt: boneAnchor('head', Q(-38, 22), poseOpts),
      gravity: 2400, damping: 0.982, stiffness: 0.05, colliders: bodyCollidersCon(poseOpts),
    }),
    der: new SecondaryChain({
      seqKey: 'modelo2.hair.der',
      seqSignature: JSON.stringify(poseOpts || {}),
      restOffsets: strand(9, 525, 54),
      anchorAt: boneAnchor('head', Q(38, 22), poseOpts),
      gravity: 2400, damping: 0.982, stiffness: 0.05, colliders: bodyCollidersCon(poseOpts),
    }),
    centro: new SecondaryChain({
      seqKey: 'modelo2.hair.centro',
      seqSignature: JSON.stringify(poseOpts || {}),
      restOffsets: strand(9, 555, 12),
      anchorAt: boneAnchor('head', Q(8, 8), poseOpts),
      gravity: 2400, damping: 0.984, stiffness: 0.045, colliders: bodyCollidersCon(poseOpts),
    }),
  };
}

// Piel solo donde se ve: brazos, tobillos y pies (manos y rostro
// van por capas). Sin piel de torso ni de piernas bajo la ropa.
export const PIEL_PARTES = ['brazoDer', 'brazoIzq', 'tobilloDer',
  'tobilloIzq', 'pieDer', 'pieIzq', 'manos', 'rostro'];
function buildSkinMeshes(sk) {
  const b = (id) => sk.get(id);
  const skin = (base) => (s, side) => shade(base, 0.9 + 0.1 * (0.5 - side * 0.5));
  const ankleFrom = (knee, ank) => V.lerp(knee, ank, 0.84);
  return {
    armN: buildStripMesh({
      chain: [{ bone: b('shN'), from: P.shN, to: P.elN },
        { bone: b('elN'), from: P.elN, to: P.wrN }],
      widthAt: smoothProfile([[0, 36], [0.48, 27], [0.75, 24], [1, 16]]),
      colorAt: skin(PALETA.piel), ringsPerBone: 11,
    }),
    armF: buildStripMesh({
      chain: [{ bone: b('shF'), from: P.shF, to: P.elF },
        { bone: b('elF'), from: P.elF, to: P.wrF }],
      widthAt: smoothProfile([[0, 34], [0.48, 25], [1, 15]]),
      colorAt: skin(PALETA.pielSombra), ringsPerBone: 9,
    }),
    // Tobillo: solo el tramo bajo el bajo del pantalón.
    ankleN: buildStripMesh({
      chain: [{ bone: b('kneeN'), from: ankleFrom(P.kneeN, P.ankN), to: P.ankN }],
      widthAt: smoothProfile([[0, 23], [1, 19]]),
      colorAt: skin(PALETA.piel), ringsPerBone: 4,
    }),
    ankleF: buildStripMesh({
      chain: [{ bone: b('kneeF'), from: ankleFrom(P.kneeF, P.ankF), to: P.ankF }],
      widthAt: smoothProfile([[0, 22], [1, 18]]),
      colorAt: skin(PALETA.pielSombra), ringsPerBone: 4,
    }),
  };
}

// Ropa en SVG con curvas dinámicas. Devuelve nodos, segmentos y
// contornos muestreados del top, las mangas, la pelvis y cada
// pierna del pantalón, para dibujar y para probar.
export function ropaCurvasModelo2(t, poseOpts) {
  const pose = poseModelo2(t, poseOpts);
  const { sk, bobY, gaitN, gaitF } = pose;
  const b = (id) => sk.get(id);
  const J = articulacionesModelo2(pose);
  const bindPt = (boneId, p) => {
    const q = b(boneId).worldTransform().apply(p);
    return [q[0], q[1] + bobY];
  };
  // --- Top turquesa: contorno cerrado de nodos ---
  const topBind = [
    ['chest', Q(-27, 114)], ['chest', Q(-52, 116)], ['chest', Q(-50, 148)],
    ['spine', Q(-35, 188)], ['spine', Q(35, 188)], ['chest', Q(50, 148)],
    ['chest', Q(52, 116)], ['chest', Q(27, 114)],
  ];
  const topRest = topBind.map(([, p]) => p);
  const topNodes = topBind.map(([bone, p]) => bindPt(bone, p));
  const topChain = dynamicChain([...topNodes, topNodes[0]], {
    restNodes: [...topRest, topRest[0]], slack: 1.07, shorten: 0.45,
    bulgeDirs: [[-1, 0], [-1, 0], [-1, 0], [0, 1], [1, 0], [1, 0], [1, 0], [0, -1]],
    bulges: [10, 8, 12, 5, 12, 8, 10, -14],
  });
  // --- Mangas cortas: anillo de nodos alrededor del brazo ---
  const sleeve = (sh, el, sgn) => {
    const dir = V.norm(V.sub(el, sh));
    const perp = [-dir[1] * sgn, dir[0] * sgn];
    const hemC = V.lerp(sh, el, 0.44);
    const nodes = [
      V.add(sh, V.mul(perp, 40)),
      V.add(hemC, V.mul(perp, 44)),
      V.add(hemC, V.mul(perp, -34)),
      V.add(sh, V.mul(perp, -36)),
    ];
    const restSh = sgn > 0 ? P.shN : P.shF;
    const restEl = sgn > 0 ? P.elN : P.elF;
    const rDir = V.norm(V.sub(restEl, restSh));
    const rPerp = [-rDir[1] * sgn, rDir[0] * sgn];
    const rHem = V.lerp(restSh, restEl, 0.44);
    const rest = [
      V.add(restSh, V.mul(rPerp, 40)), V.add(rHem, V.mul(rPerp, 44)),
      V.add(rHem, V.mul(rPerp, -34)), V.add(restSh, V.mul(rPerp, -36)),
    ];
    const chain = dynamicChain([...nodes, nodes[0]], {
      restNodes: [...rest, rest[0]], slack: 1.08, shorten: 0.5,
      bulgeDirs: [perp, dir, mulPerp(perp, -1), mulPerp(dir, -1)],
      bulges: [12, 8, 10, 6],
    });
    return { nodes, chain, pts: chain.pts };
  };
  const mulPerp = (v, s) => [v[0] * s, v[1] * s];
  // --- Pantalón ancho: laterales de 2 nodos + nodo de rodilla ---
  const hems = hemChains(poseOpts);
  const hemSway = (chain, ank, sgn) => {
    const pts = chain.simulate(t);
    const tip = pts[pts.length - 1];
    return clamp((tip[0] - (ank[0] + sgn * 58)) * 0.4, -30, 30);
  };
  const pantLeg = (side) => {
    const sgn = side === 'N' ? 1 : -1;
    const hip = side === 'N' ? J.caderaDer : J.caderaIzq;
    const knee = side === 'N' ? J.rodillaDer : J.rodillaIzq;
    const ank = side === 'N' ? J.tobilloDer : J.tobilloIzq;
    const flex = side === 'N' ? pose.legFlex : pose.legFlexF;
    const sway = hemSway(side === 'N' ? hems.extN : hems.extF, ank, sgn);
    const waistY = J.pelvis[1] - 42;
    const topOuter = [hip[0] + sgn * 96, waistY];
    const topInner = [hip[0] - sgn * 84, waistY + 6];
    const hemOuter = [ank[0] + sgn * 80 + sway, ank[1] - 26];
    const hemInner = [ank[0] - sgn * 74 + sway, ank[1] - 26];
    const restHip = side === 'N' ? P.hipN : P.hipF;
    const restAnk = side === 'N' ? P.ankN : P.ankF;
    const restWaistY = P.pelvis[1] - 42;
    const kneePush = Math.max(0, flex - 0.12) * 34;
    const outer = pantLateral({
      top: topOuter, bottom: hemOuter, knee, kneeRadius: 58, kneePush,
      sideSign: sgn, bulge: 12,
      restTop: [restHip[0] + sgn * 96, restWaistY],
      restBottom: [restAnk[0] + sgn * 80, restAnk[1] - 26],
    });
    const inner = pantLateral({
      top: topInner, bottom: hemInner, knee, kneeRadius: 54, kneePush,
      sideSign: -sgn, bulge: 8,
      restTop: [restHip[0] - sgn * 84, restWaistY + 6],
      restBottom: [restAnk[0] - sgn * 74, restAnk[1] - 26],
    });
    const hem = dynamicChain([hemOuter, hemInner], {
      restNodes: [[restAnk[0] + sgn * 80, restAnk[1] - 26],
        [restAnk[0] - sgn * 74, restAnk[1] - 26]],
      slack: 1.05, bulgeDirs: [[0, 1]], bulges: [12],
    });
    const waist = dynamicChain([topInner, topOuter], {
      restNodes: [[restHip[0] - sgn * 84, restWaistY + 6],
        [restHip[0] + sgn * 96, restWaistY]],
      slack: 1.04, bulgeDirs: [[0, -1]], bulges: [6],
    });
    const pts = [...outer.pts, ...hem.pts.slice(1),
      ...[...inner.pts].reverse().slice(1), ...waist.pts.slice(1)];
    return { side, sgn, outer, inner, hem, waist, pts,
      nodes: { topOuter, topInner, hemOuter, hemInner } };
  };
  const piernaN = pantLeg('N');
  const piernaF = pantLeg('F');
  // --- Pelvis tiro alto entre cintura y caderas ---
  const pelvisNodes = [
    bindPt('pelvis', Q(-35, 186)), bindPt('pelvis', Q(-60, 200)),
    bindPt('pelvis', Q(-34, 248)), bindPt('pelvis', Q(0, 238)),
    bindPt('pelvis', Q(34, 248)), bindPt('pelvis', Q(60, 200)),
    bindPt('pelvis', Q(35, 186)),
  ];
  const pelvisRest = [Q(-35, 186), Q(-60, 200), Q(-34, 248), Q(0, 238),
    Q(34, 248), Q(60, 200), Q(35, 186)];
  const pelvisChain = dynamicChain([...pelvisNodes, pelvisNodes[0]], {
    restNodes: [...pelvisRest, pelvisRest[0]], slack: 1.06, shorten: 0.4,
    bulgeDirs: [[-1, 0], [-1, 0], [0, 1], [0, 1], [1, 0], [1, 0], [0, -1]],
    bulges: [16, 14, 8, 8, 14, 16, 4],
  });
  return {
    pose, J,
    top: { nodes: topNodes, chain: topChain, pts: topChain.pts },
    mangaN: sleeve(J.hombroDer, J.codoDer, 1),
    mangaF: sleeve(J.hombroIzq, J.codoIzq, -1),
    pelvis: { nodes: pelvisNodes, chain: pelvisChain, pts: pelvisChain.pts },
    piernaN, piernaF, gaitN, gaitF,
  };
}


const ellipsePts = (c, rx, ry, rot = 0, n = 32) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2;
  return V.add(c, V.rot([Math.cos(a) * rx, Math.sin(a) * ry], rot));
});
function smoothCurve(pts, closed = true, per = 8) {
  const out = [];
  const n = pts.length;
  const get = (i) => pts[closed ? ((i % n) + n) % n : clamp(i, 0, n - 1)];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    for (let j = 0; j < per; j++) {
      const t = j / per, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t
        + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2
        + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  return out;
}
function roundedRect(x, y, w, h, r) {
  const pts = [];
  for (const [cx, cy, a0] of [[x + w - r, y + r, -90], [x + w - r, y + h - r, 0],
    [x + r, y + h - r, 90], [x + r, y + r, 180]]) {
    for (let i = 0; i <= 6; i++) {
      const a = (a0 + i * 15) * Math.PI / 180;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  }
  return pts;
}

// Zapatilla roja mejorada: punta fina, escote curvo que deja ver el
// pie, talón cónico con tapa, suela con línea de apoyo y brillo.
// Usa los estados de marcha del motor: en apoyo completo la suela
// va plana y el contacto no desliza; al elevar el talón la parte
// trasera rota sobre la articulación de la punta; en flexión de
// punta el segmento delantero queda plano en el suelo.
export function heelShoeGeometry({ ankle, gait, scale = 1 }) {
  const soleY = ankle[1] + 0.20 * FICHA.Hpx * scale;
  const ball = [ankle[0] + 58 * scale, soleY];
  const rearAng = gait.heelLift * 0.58 + gait.pitch;
  const toeAng = gait.pitch; // punta plana en contacto
  const rear = (x, y) => {
    const p = [ankle[0] + x * scale, ankle[1] + y * scale];
    return V.add(ball, V.rot(V.sub(p, ball), rearAng));
  };
  const toe = (x, y) => {
    const p = [ankle[0] + x * scale, ankle[1] + y * scale];
    return V.add(ball, V.rot(V.sub(p, ball), toeAng));
  };
  // Parte trasera: contrafuerte y escote hasta la articulación.
  const upperRear = smoothCurve([
    rear(-46, 52), rear(-50, 18), rear(-44, -14), rear(-26, -26),
    rear(2, -8), rear(30, 16), rear(56, 34), rear(58, 52),
  ], false, 6);
  // Punta fina: de la articulación a la punta y vuelta por la suela.
  const upperToe = smoothCurve([
    toe(34, 22), toe(66, 34), toe(94, 46), toe(112, 56),
    toe(110, 60), toe(58, 60), toe(56, 38),
  ], false, 6);
  // Pie visible en el escote (piel): empeine y dedos.
  const footSkin = smoothCurve([
    rear(-38, -18), rear(-16, -30), rear(14, -12), toe(44, 14),
    toe(76, 34), toe(58, 44), rear(8, 12), rear(-30, 2),
  ], true, 6);
  // Talón cónico con tapa.
  const heel = [rear(-47, 30), rear(-33, 34), rear(-29, 60), rear(-41, 60)];
  const heelCap = [rear(-42, 60), rear(-30, 60), rear(-30, 54), rear(-42, 54)];
  const soleRear = smoothCurve([rear(-46, 50), rear(-10, 44), rear(34, 48), rear(58, 52), rear(58, 60), rear(10, 56), rear(-30, 58), rear(-44, 60)], true, 5);
  const soleToe = [toe(56, 52), toe(108, 54), toe(110, 60), toe(56, 60)];
  const highlight = smoothCurve([
    rear(-40, 2), rear(-18, -12), rear(16, 4), toe(52, 26),
  ], false, 6);
  return {
    soleY, ball, upperRear, upperToe, footSkin, heel, heelCap,
    soleRear, soleToe, highlight,
    heelBottom: rear(-36, 60), toeBottom: toe(104, 60),
    strap: [rear(-34, -34), rear(16, -26)],
  };
}
export function heelDrawList({ ankle, gait, far = false, scale = 1 }) {
  const g = heelShoeGeometry({ ankle, gait, scale });
  const col = far ? PALETA.taconSombra : PALETA.tacon;
  const dark = shade(col, 0.72);
  const skin = far ? PALETA.pielSombra : PALETA.piel;
  return [
    { type: 'poly', pts: g.footSkin, fill: skin },
    { type: 'poly', pts: g.heel, fill: dark },
    { type: 'poly', pts: g.heelCap, fill: shade(col, 0.5) },
    { type: 'poly', pts: g.upperRear, fill: col },
    { type: 'poly', pts: g.upperToe, fill: col },
    { type: 'poly', pts: g.soleRear, fill: dark },
    { type: 'poly', pts: g.soleToe, fill: dark },
    { type: 'line', pts: g.highlight, stroke: [255, 214, 205, 190], width: 6 * scale },
    { type: 'line', pts: g.strap, stroke: col, width: 9 * scale },
    { type: 'circle', c: g.strap[1], r: 7 * scale, fill: [245, 220, 160, 255] },
  ];
}

function handDraw(wrist, elbow, waveAmt, far) {
  const dir = V.norm(V.sub(wrist, elbow));
  const ang = Math.atan2(dir[1], dir[0]);
  const palm = V.add(wrist, V.mul(dir, 30));
  const col = far ? PALETA.pielSombra : PALETA.piel;
  const out = [{ type: 'poly', pts: ellipsePts(palm, 20, 30, ang), fill: col }];
  const spread = 0.2 + waveAmt * 0.55;
  for (let i = -2; i <= 2; i++) {
    const a = ang + i * spread * 0.4;
    const base = V.add(palm, V.rot([24, i * 11], ang));
    const tip = V.add(base, [Math.cos(a) * (52 - Math.abs(i) * 7),
      Math.sin(a) * (52 - Math.abs(i) * 7)]);
    out.push({ type: 'line', pts: [base, tip], stroke: col, width: 11 });
  }
  return out;
}

export function frameDrawListModelo2(t, { forma = null, nodos = null, poseOpts = null } = {}) {
  const ropa = ropaCurvasModelo2(t, poseOpts ?? undefined);
  const { pose, J } = ropa;
  const { sk, waveAmt, legDemo, gaitN, gaitF, bobY } = pose;
  const skin = buildSkinMeshes(sk);
  const b = (id) => sk.get(id);
  const shift = (pts) => pts.map((p) => [p[0], p[1] + bobY]);
  const draw = [];
  draw.push({ type: 'poly', pts: [[0, 0], [W, 0], [W, H], [0, H]], fill: [255, 255, 255, 255] });
  const groundY = P.ankN[1] + 0.20 * FICHA.Hpx;
  draw.push({ type: 'poly', pts: ellipsePts([540, groundY + 8], 330, 32), fill: [226, 226, 226, 255] });
  const groundSpeed = legDemo * (84 / (0.62 * 1.15));
  const dashOff = -((t * groundSpeed) % 96);
  for (let x = dashOff - 96; x < W + 96; x += 96) {
    draw.push({ type: 'line', pts: [[x, groundY + 26], [x + 52, groundY + 26]],
      stroke: [205, 205, 205, 255], width: 7 });
  }

  const headT = b('head').worldTransform();
  const chestT = b('chest').worldTransform();
  const chains = hairChainsModelo2(poseOpts);
  const hairBackBind = [Q(-52, 18), Q(-60, 90), Q(-56, 185), Q(-38, 262),
    Q(0, 282), Q(42, 258), Q(58, 180), Q(60, 88), Q(50, 16), Q(0, -6)];
  const hairBack = hairBackBind.map((p) => {
    const wHead = clamp((Q(0, 210)[1] - p[1]) / 480, 0, 1);
    const m = V.lerp(chestT.apply(p), headT.apply(p), wHead);
    return [m[0], m[1] + bobY];
  });
  draw.push({ type: 'poly', pts: smoothCurve(hairBack), fill: shade(PALETA.cabello, 0.82) });
  for (const [chain, col, w0] of [[chains.centro, shade(PALETA.cabello, 0.82), 96],
    [chains.izq, PALETA.cabello, 78], [chains.der, PALETA.cabelloLuz, 78]]) {
    draw.push({ type: 'poly',
      pts: smoothCurve(ribbonPolygon(chain.simulate(t), (f) => w0 * (1 - f) + 18 * f)),
      fill: col });
  }

  const pushSkin = (mesh, flex) => {
    for (const d of skinMesh(mesh, flex)) draw.push({ ...d, pts: shift(d.pts) });
  };
  // Pliegues de recogido: líneas cortas donde la curva se acortó.
  const pushFolds = (chain, col) => {
    for (const seg of chain.segments) {
      if (seg.gather < 0.10) continue;
      const mid = seg.pts[Math.floor(seg.pts.length / 2)];
      const dir = V.norm(V.sub(seg.b, seg.a));
      const perp = [-dir[1], dir[0]];
      const n = seg.gather > 0.28 ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const c = V.add(mid, V.mul(dir, (i - (n - 1) / 2) * 26));
        draw.push({ type: 'line',
          pts: [V.add(c, V.mul(perp, -20)), V.add(c, V.mul(perp, 20))],
          stroke: col, width: 6 });
      }
    }
  };
  const pantFill = (leg, col, foldCol) => {
    draw.push({ type: 'poly', pts: leg.pts, fill: col });
    // Sombra suave del lateral interno y costura del bajo.
    draw.push({ type: 'line', pts: leg.inner.pts, stroke: foldCol, width: 7 });
    draw.push({ type: 'line', pts: leg.hem.pts, stroke: foldCol, width: 8 });
    pushFolds({ segments: [...leg.outer.segments, ...leg.inner.segments] }, foldCol);
  };

  // Orden: brazo lejano (piel), manga lejana, pierna lejana del
  // pantalón, tobillo y zapatilla lejanos, pelvis, pierna cercana,
  // tobillo y zapatilla cercanos, top, brazo cercano y su manga.
  pushSkin(skin.armF, [{ sJoint: 0.48, flex: b('elF').angle, innerSign: 1 }]);
  draw.push({ type: 'poly', pts: ropa.mangaF.pts, fill: PALETA.topSombra });
  pantFill(ropa.piernaF, PALETA.pantalonSombra, [216, 178, 170, 255]);
  pushSkin(skin.ankleF, []);
  draw.push(...heelDrawList({ ankle: J.tobilloIzq, gait: gaitF, far: true }));
  draw.push({ type: 'poly', pts: ropa.pelvis.pts, fill: PALETA.pantalonSombra });
  pantFill(ropa.piernaN, PALETA.pantalon, [222, 186, 178, 255]);
  pushSkin(skin.ankleN, []);
  draw.push(...heelDrawList({ ankle: J.tobilloDer, gait: gaitN }));
  draw.push({ type: 'poly', pts: ropa.top.pts, fill: PALETA.top });
  pushFolds(ropa.top.chain, [52, 118, 140, 255]);
  draw.push({ type: 'line',
    pts: smoothCurve([ropa.top.nodes[7], V.lerp(ropa.top.nodes[7], ropa.top.nodes[0], 0.5),
      ropa.top.nodes[0]], false, 8),
    stroke: PALETA.topSombra, width: 9 });
  pushSkin(skin.armN, [{ sJoint: 0.48, flex: pose.armFlex, innerSign: -1 }]);
  draw.push({ type: 'poly', pts: ropa.mangaN.pts, fill: PALETA.top });
  draw.push(...handDraw(J.munecaDer, J.codoDer, waveAmt, false));
  draw.push(...handDraw(J.munecaIzq, J.codoIzq, 0, true));

  // Cabeza, rostro simple intercambiable y cabello frontal.
  const hp = (p) => { const q = headT.apply(p); return [q[0], q[1] + bobY]; };
  for (const sgn of [-1, 1]) {
    draw.push({ type: 'poly', pts: ellipsePts(hp(Q(sgn * 39, 58)), 13, 19), fill: PALETA.pielSombra });
  }
  const faceBind = [Q(-34, 22), Q(-38, 48), Q(-32, 78), Q(-16, 97), Q(0, 101),
    Q(16, 97), Q(32, 78), Q(38, 48), Q(34, 22), Q(16, 8), Q(-16, 8)];
  draw.push({ type: 'poly', pts: smoothCurve(faceBind.map(hp)), fill: PALETA.piel });
  const blink = (t % 3.4) > 3.28 ? 0.12 : 1;
  for (const sgn of [-1, 1]) {
    draw.push({ type: 'poly', pts: ellipsePts(hp(Q(sgn * 19, 52)), 15, 10 * blink),
      fill: [59, 35, 32, 255] });
    draw.push({ type: 'line',
      pts: smoothCurve([Q(sgn * 19 - 11, 38), Q(sgn * 19, 35), Q(sgn * 19 + 11, 38)].map(hp), false),
      stroke: PALETA.cabello, width: 7 });
  }
  draw.push({ type: 'line', pts: [hp(Q(2, 60)), hp(Q(-1, 70))],
    stroke: PALETA.pielSombra, width: 6 });
  draw.push({ type: 'poly',
    pts: smoothCurve([Q(-12, 80), Q(0, 89), Q(12, 80), Q(0, 84)].map(hp)),
    fill: [180, 90, 74, 255] });
  const hairFront = [Q(-52, 66), Q(-56, 22), Q(-34, -4), Q(8, -10), Q(44, 2),
    Q(56, 34), Q(52, 78), Q(44, 52), Q(40, 26), Q(18, 12), Q(-14, 14),
    Q(-36, 30), Q(-42, 58)].map(hp);
  draw.push({ type: 'poly', pts: smoothCurve(hairFront), fill: PALETA.cabello });
  for (const sgn of [-1, 1]) {
    const lock = [Q(sgn * 44, 40), Q(sgn * 56, 92), Q(sgn * 46, 140),
      Q(sgn * 54, 190), Q(sgn * 38, 232), Q(sgn * 28, 196), Q(sgn * 36, 148),
      Q(sgn * 28, 104), Q(sgn * 34, 52)];
    const pts = lock.map((p) => {
      const wHead = clamp((Q(0, 190)[1] - p[1]) / 450, 0, 1);
      const m = V.lerp(chestT.apply(p), headT.apply(p), wHead);
      return [m[0], m[1] + bobY];
    });
    draw.push({ type: 'poly', pts: smoothCurve(pts),
      fill: sgn < 0 ? PALETA.cabello : PALETA.cabelloLuz });
  }

  const showForma = forma ?? false;
  if (showForma) draw.push(...formaEnPoseModelo2(pose, 0.95));

  // Nodos y curvas visibles: reposo, caminata y flexión de rodilla.
  const showNodos = nodos ?? (t < 1.6 || (t > 4.6 && t < 6.2) || (t > 8.7 && t < 11.3));
  if (showNodos) {
    const nodeCol = [214, 40, 140, 255];
    const kneeCol = [240, 120, 20, 255];
    const drawNodes = (nodes, r = 11) => {
      for (const p of nodes) {
        draw.push({ type: 'circle', c: p, r, fill: [255, 255, 255, 255], stroke: nodeCol, width: 6 });
      }
    };
    draw.push({ type: 'line', pts: ropa.top.pts, stroke: nodeCol, width: 5 });
    drawNodes(ropa.top.nodes);
    for (const leg of [ropa.piernaN, ropa.piernaF]) {
      draw.push({ type: 'line', pts: leg.outer.pts, stroke: nodeCol, width: 6 });
      draw.push({ type: 'line', pts: leg.inner.pts, stroke: nodeCol, width: 5 });
      drawNodes([leg.nodes.topOuter, leg.nodes.hemOuter,
        leg.nodes.topInner, leg.nodes.hemInner]);
      for (const lat of [leg.outer, leg.inner]) {
        if (lat.hasKneeNode) {
          draw.push({ type: 'circle', c: lat.pushPt, r: 17,
            fill: kneeCol, stroke: [255, 255, 255, 255], width: 6 });
        }
      }
    }
  }

  // Acercamiento a la zapatilla durante la caminata.
  if (t > 5.6 && t < 8.6) {
    const a = clamp(smoothstep(5.6, 6.0, t) * (1 - smoothstep(8.2, 8.6, t)), 0, 1);
    draw.push({ type: 'poly', pts: roundedRect(36, 196, 360, 252, 28),
      fill: [255, 248, 240, 242 * a] });
    draw.push({ type: 'line', pts: [[56, 404], [376, 404]],
      stroke: [190, 170, 160, 255 * a], width: 6 });
    for (const d of heelDrawList({ ankle: [176, 318], gait: gaitN, scale: 1.35 })) {
      draw.push(d.type === 'circle' ? d : { ...d });
    }
    draw.push({ type: 'text', x: 216, y: 240, str: 'zapatilla · ' + gaitN.state,
      size: 30, fill: [74, 44, 40, 255 * a], align: 'center', bold: true });
  }
  // Acercamiento a la rodilla en la flexión: lateral y nodo nuevo.
  if (t > 8.9 && t < 11.3) {
    const a = clamp(smoothstep(8.9, 9.3, t) * (1 - smoothstep(10.9, 11.3, t)), 0, 1);
    const leg = ropa.piernaN;
    const cx = leg.outer.pushPt[0], cy = leg.outer.pushPt[1];
    const map = (p) => [238 + (p[0] - cx) * 0.85, 372 + (p[1] - cy) * 0.85];
    const nearKnee = (pts) => pts.filter((p) => Math.abs(p[1] - cy) < 215);
    const outerSeg = nearKnee(leg.outer.pts);
    const innerSeg = nearKnee(leg.inner.pts);
    draw.push({ type: 'poly', pts: roundedRect(36, 196, 360, 300, 28),
      fill: [255, 248, 240, 242 * a] });
    draw.push({ type: 'poly',
      pts: [...outerSeg.map(map), ...[...innerSeg].reverse().map(map)],
      fill: PALETA.pantalon });
    draw.push({ type: 'line', pts: outerSeg.map(map),
      stroke: [214, 40, 140, 255], width: 7 });
    draw.push({ type: 'line', pts: innerSeg.map(map),
      stroke: [214, 40, 140, 160], width: 5 });
    draw.push({ type: 'circle', c: map(J.rodillaDer), r: 30,
      fill: [242, 166, 140, 170], stroke: [190, 110, 80, 255], width: 5 });
    if (leg.outer.hasKneeNode) {
      draw.push({ type: 'circle', c: map(leg.outer.pushPt), r: 17,
        fill: [240, 120, 20, 255], stroke: [255, 255, 255, 255], width: 6 });
    }
    draw.push({ type: 'text', x: 216, y: 238, str: 'rodilla empuja',
      size: 27, fill: [74, 44, 40, 255 * a], align: 'center', bold: true });
    draw.push({ type: 'text', x: 216, y: 272, str: 'nodo nuevo en el lateral',
      size: 26, fill: [120, 92, 88, 255 * a], align: 'center' });
  }

  draw.push({ type: 'text', x: W / 2, y: 112, str: 'Modelo 2 · curvas dinámicas',
    size: 46, fill: [74, 44, 40, 255], align: 'center', bold: true });
  draw.push({ type: 'text', x: W / 2, y: 164, str: 'piel solo en brazos, tobillos y pies',
    size: 32, fill: [120, 92, 88, 255], align: 'center' });
  const labels = [
    { from: 0, to: 1.6, title: 'Reposo · nodos de la ropa', sub: 'laterales del pantalón: 2 nodos' },
    { from: 1.6, to: 3.7, title: 'Saludo', sub: 'la curva se acorta al juntarse los nodos' },
    { from: 3.7, to: 8.7, title: 'Caminata', sub: 'bajo con inercia, zapatilla en apoyo' },
    { from: 8.7, to: 11.3, title: 'Flexión de rodilla', sub: 'nodo nuevo empujando el lateral' },
    { from: 11.3, to: 14.01, title: 'Cierre en reposo', sub: 'el nodo desaparece sin salto' },
  ];
  for (const L of labels) {
    const a = clamp(smoothstep(L.from, L.from + 0.3, t)
      * (1 - smoothstep(L.to - 0.3, L.to, t))
      + (L.from === 0 ? 1 - smoothstep(L.to - 0.3, L.to, t) : 0), 0, 1);
    if (a < 0.02) continue;
    draw.push({ type: 'poly', pts: roundedRect(90, 1740, W - 180, 124, 32),
      fill: [74, 44, 40, 232 * a] });
    draw.push({ type: 'text', x: W / 2, y: 1798, str: L.title, size: 42,
      fill: [255, 248, 240, 255 * a], align: 'center', bold: true });
    draw.push({ type: 'text', x: W / 2, y: 1844, str: L.sub, size: 30,
      fill: [245, 220, 210, 255 * a], align: 'center' });
  }
  return draw;
}

export function medidasModelo2() {
  const d = (a, b) => V.len(V.sub(P[a], P[b])) / FICHA.Hpx;
  return {
    alturaTotalH: 4.70,
    torsoH: (PIVOTES2.pelvis[1] - PIVOTES2.hombroDer[1]) / 100,
    piernaH: d('hipN', 'kneeN') + d('kneeN', 'ankN'),
    musloH: d('hipN', 'kneeN'), pantorrillaH: d('kneeN', 'ankN'),
    hombrosPivotesH: (P.shN[0] - P.shF[0]) / FICHA.Hpx,
    caderasPivotesH: (P.hipN[0] - P.hipF[0]) / FICHA.Hpx,
    // Ancho visible hombro+manga: codo (150 px del eje) + manga 35.
    hombroVisibleH: 185 * 2 / FICHA.Hpx,
    caderaVisibleH: formaHalf2(CURVA_CADERA2.maxY) * 2 / FICHA.Hpx,
    cinturaH: formaHalf2(CURVA_CADERA2.cinturaY) * 2 / FICHA.Hpx,
  };
}
