// Personaje "chica joven" reconstruido desde la ficha antropométrica
// de Adolfo (personajes/chica-joven/ficha_chica_svg/especificacion.json).
//
// Convención de la ficha: H = altura de la cabeza; puntos de esqueleto
// normalizados con 100 unidades = 1 H, origen en el centro del eje de
// la cabeza, Y hacia abajo. Aquí 1 H = 270 px y el origen se coloca en
// (540, 300) del lienzo 1080×1920.
//
// Corrección MotorSVG 2.0 (2027-01-01): la ficha declaraba altura
// total 4.45 H, inconsistente con sus pivotes (tobillo en y=465,
// 4.65 H) más el calzado (0.30 H). La altura total geométrica es
// 4.95 H; se corrigió en especificacion.json, aquí y en las pruebas.
// Pivotes y anchos no cambian.
import {
  V, clamp, smoothstep, easeInOut, Skeleton, solveTwoBoneIK,
  buildStripMesh, totalAngle, ANATOMICAL_LIMITS,
} from './engine.js';
import {
  skinMeshAdvanced, assignRigidity, smoothWeights,
} from './advanced-deformation.js';
import { Garment, garmentDrawList } from './clothing.js';
import { SecondaryChain, ribbonPolygon } from './physics.js';
import { gaitState, shoeDrawList } from './footwear.js';

export const W = 1080, H = 1920, FPS = 30, DURATION = 12;

// ---- Ficha (unidades: 100 = 1 H) ----
export const FICHA = {
  Hpx: 270,
  origen: [540, 300],
  alturaTotalH: 4.95,
  alturaTotalDeclaradaOriginalH: 4.45,
  anchosH: {
    cabello: 1.20, rostro: 0.76, hombros: 1.38, pecho: 1.15,
    cintura: 0.92, caderas: 1.13,
    brazoSuperior: 0.23, codo: 0.21, antebrazo: 0.19, muneca: 0.12,
    manoLargo: 0.43, manoAncho: 0.25,
    muslo: 0.48, rodilla: 0.35, pantorrilla: 0.35, tobillo: 0.20,
    pieLargo: 0.42, pieAncho: 0.40, calzadoAlto: 0.30,
    ojoAncho: 0.17, ojoAlto: 0.12, bocaAncho: 0.25,
  },
  // Pivotes normalizados de la ficha (x, y); 100 = 1 H.
  pivotes: {
    centroCabeza: [0, 50], cuello: [0, 100],
    hombroIzq: [-69, 115], hombroDer: [69, 115],
    codoIzq: [-85, 185], codoDer: [85, 185],
    munecaIzq: [-82, 250], munecaDer: [82, 250],
    centroPelvis: [0, 285],
    caderaIzq: [-48, 285], caderaDer: [48, 285],
    rodillaIzq: [-37, 380], rodillaDer: [37, 380],
    tobilloIzq: [-35, 465], tobilloDer: [35, 465],
  },
};
const S = FICHA.Hpx / 100;               // px por unidad de ficha
const U = (h) => h * FICHA.Hpx;          // H -> px
const pt = ([x, y]) => [FICHA.origen[0] + x * S, FICHA.origen[1] + y * S];
const PV = Object.fromEntries(
  Object.entries(FICHA.pivotes).map(([k, v]) => [k, pt(v)]));

// Puntos derivados (interpolados sobre el eje, no en la ficha):
// pecho y cintura a partir de torso 24% + pelvis 7% de la ficha.
const P = {
  ...PV,
  pecho: pt([0, 168]), cintura: pt([0, 232]),
  // Der = lado cercano (derecha del espectador, saluda); Izq = lejano.
  shN: PV.hombroDer, elN: PV.codoDer, wrN: PV.munecaDer,
  shF: PV.hombroIzq, elF: PV.codoIzq, wrF: PV.munecaIzq,
  hipN: PV.caderaDer, kneeN: PV.rodillaDer, ankN: PV.tobilloDer,
  hipF: PV.caderaIzq, kneeF: PV.rodillaIzq, ankF: PV.tobilloIzq,
  pelvis: PV.centroPelvis, neck: PV.cuello, head: PV.centroCabeza,
};
export const PUNTOS = P;

const SKIN = [246, 205, 170, 255], SKIN_SH = [228, 178, 138, 255];
const HAIR = [74, 44, 32, 255], HAIR_L = [116, 74, 50, 255], HAIR_D = [52, 30, 22, 255];
const DENIM = [66, 110, 156, 255], DENIM_D = [48, 84, 124, 255], DENIM_L = [92, 134, 178, 255];
const JEANS = [58, 98, 146, 255], JEANS_D = [44, 76, 116, 255];
const WHITE = [252, 250, 246, 255], GREEN = [52, 176, 110, 255];
const GOLD = [222, 176, 72, 255];
const shade = (c, f) => [c[0] * f, c[1] * f, c[2] * f, c[3]];
const profile = (pts) => (s) => {
  for (let i = 1; i < pts.length; i++) {
    if (s <= pts[i][0]) {
      const [s0, v0] = pts[i - 1], [s1, v1] = pts[i];
      return v0 + (v1 - v0) * ((s - s0) / (s1 - s0));
    }
  }
  return pts[pts.length - 1][1];
};
const len = (a, b) => V.len(V.sub(P[b], P[a]));
const ang = (a, b) => Math.atan2(P[b][1] - P[a][1], P[b][0] - P[a][0]);

function buildSkeleton() {
  const sk = new Skeleton();
  // Límites anatómicos (MotorSVG 2.0): rangos de dibujo tradicional
  // por articulación; la IK los respeta vía minAngle/maxAngle.
  sk.add('pelvis', null, P.pelvis, len('pelvis', 'cintura'), { bindAngle: ang('pelvis', 'cintura'), minAngle: -0.35, maxAngle: 0.35 });
  sk.add('spine', 'pelvis', P.cintura, len('cintura', 'pecho'), { bindAngle: ang('cintura', 'pecho'), minAngle: -0.3, maxAngle: 0.3 });
  sk.add('chest', 'spine', P.pecho, len('pecho', 'neck'), { bindAngle: ang('pecho', 'neck'), minAngle: -0.45, maxAngle: 0.45 });
  sk.add('neck', 'chest', P.neck, len('neck', 'head'), { bindAngle: ang('neck', 'head'), minAngle: -0.4, maxAngle: 0.4 });
  sk.add('head', 'neck', P.head, 0, { minAngle: -0.65, maxAngle: 0.65 });
  sk.add('shN', 'chest', P.shN, len('shN', 'elN'), { bindAngle: ang('shN', 'elN'), minAngle: ANATOMICAL_LIMITS.hombro.rootRange[0], maxAngle: ANATOMICAL_LIMITS.hombro.rootRange[1] });
  sk.add('elN', 'shN', P.elN, len('elN', 'wrN'), { bindAngle: ang('elN', 'wrN'), minAngle: -2.85, maxAngle: 0.15 });
  sk.add('shF', 'chest', P.shF, len('shF', 'elF'), { bindAngle: ang('shF', 'elF'), minAngle: -0.85, maxAngle: 2.95 });
  sk.add('elF', 'shF', P.elF, len('elF', 'wrF'), { bindAngle: ang('elF', 'wrF'), minAngle: -0.15, maxAngle: 2.85 });
  sk.add('hipN', 'pelvis', P.hipN, len('hipN', 'kneeN'), { bindAngle: ang('hipN', 'kneeN'), minAngle: ANATOMICAL_LIMITS.cadera.rootRange[0], maxAngle: ANATOMICAL_LIMITS.cadera.rootRange[1] });
  sk.add('kneeN', 'hipN', P.kneeN, len('kneeN', 'ankN'), { bindAngle: ang('kneeN', 'ankN'), minAngle: -0.05, maxAngle: 2.45 });
  sk.add('hipF', 'pelvis', P.hipF, len('hipF', 'kneeF'), { bindAngle: ang('hipF', 'kneeF'), minAngle: ANATOMICAL_LIMITS.cadera.rootRange[0], maxAngle: ANATOMICAL_LIMITS.cadera.rootRange[1] });
  sk.add('kneeF', 'hipF', P.kneeF, len('kneeF', 'ankF'), { bindAngle: ang('kneeF', 'ankF'), minAngle: -0.05, maxAngle: 2.45 });
  return sk;
}

function blendShoulder(mesh, chest, shoulder, reach) {
  for (const v of mesh.vertices) {
    const { segIdx, f } = v.ring;
    if (segIdx !== 0 || f >= reach) continue;
    const w = 0.35 + 0.65 * smoothstep(0, reach, f);
    v.weights = [{ bone: shoulder, weight: w }, { bone: chest, weight: 1 - w }];
  }
}

function buildMeshes(sk) {
  const b = (id) => sk.get(id);
  const skinColor = (base) => (s, side) => shade(base, 0.88 + 0.12 * (0.5 - side * 0.5));
  const clothColor = (base) => (s, side) => shade(base, 0.84 + 0.16 * (0.5 - side * 0.5));
  const A = FICHA.anchosH;
  // Semianchos desde la ficha (H -> px / 2)
  const hw = (h) => U(h) / 2;

  const body = {
    torso: buildStripMesh({
      chain: [
        { bone: b('pelvis'), from: pt([0, 300]), to: P.cintura },
        { bone: b('spine'), from: P.cintura, to: P.pecho },
        { bone: b('chest'), from: P.pecho, to: pt([0, 108]) },
      ],
      widthAt: profile([[0, hw(A.caderas) * 0.92], [0.35, hw(A.cintura)],
        [0.72, hw(A.pecho)], [1, hw(A.hombros) * 0.62]]),
      colorAt: skinColor(SKIN), ringsPerBone: 8,
    }),
    armN: buildStripMesh({
      chain: [{ bone: b('shN'), from: P.shN, to: P.elN },
        { bone: b('elN'), from: P.elN, to: P.wrN }],
      widthAt: profile([[0, hw(A.brazoSuperior) + 6], [0.48, hw(A.codo)],
        [0.75, hw(A.antebrazo)], [1, hw(A.muneca) + 3]]),
      colorAt: skinColor(SKIN), ringsPerBone: 11,
    }),
    armF: buildStripMesh({
      chain: [{ bone: b('shF'), from: P.shF, to: P.elF },
        { bone: b('elF'), from: P.elF, to: P.wrF }],
      widthAt: profile([[0, hw(A.brazoSuperior) + 4], [0.48, hw(A.codo) - 2],
        [1, hw(A.muneca) + 2]]),
      colorAt: skinColor(SKIN_SH), ringsPerBone: 9,
    }),
    legN: buildStripMesh({
      chain: [{ bone: b('hipN'), from: P.hipN, to: P.kneeN },
        { bone: b('kneeN'), from: P.kneeN, to: P.ankN }],
      widthAt: profile([[0, hw(A.muslo)], [0.5, hw(A.rodilla)],
        [0.72, hw(A.pantorrilla)], [1, hw(A.tobillo)]]),
      colorAt: skinColor(SKIN), ringsPerBone: 11,
    }),
    legF: buildStripMesh({
      chain: [{ bone: b('hipF'), from: P.hipF, to: P.kneeF },
        { bone: b('kneeF'), from: P.kneeF, to: P.ankF }],
      widthAt: profile([[0, hw(A.muslo) - 4], [0.5, hw(A.rodilla) - 3],
        [1, hw(A.tobillo) - 2]]),
      colorAt: skinColor(SKIN_SH), ringsPerBone: 9,
    }),
  };

  // Chaqueta de mezclilla abierta: torso completo + panel blanco de
  // camiseta encima en el centro + mangas largas hasta la muñeca.
  const chaqueta = new Garment('chaqueta', [
    {
      id: 'torso',
      mesh: buildStripMesh({
        chain: [
          { bone: b('pelvis'), from: pt([0, 292]), to: P.cintura },
          { bone: b('spine'), from: P.cintura, to: P.pecho },
          { bone: b('chest'), from: P.pecho, to: pt([0, 106]) },
        ],
        widthAt: profile([[0, hw(A.caderas) * 0.9], [0.32, hw(A.cintura) + 8],
          [0.7, hw(A.pecho) + 10], [1, hw(A.hombros) * 0.64]]),
        colorAt: clothColor(DENIM), ringsPerBone: 10,
      }),
      zones: [
        { name: 'cintura', from: 0, to: 0.3, stiffness: 0.4, wrinkle: 0.8 },
        { name: 'pecho', from: 0.3, to: 0.78, stiffness: 0.85, wrinkle: 0.25 },
        { name: 'axila', from: 0.78, to: 1, stiffness: 0.1, wrinkle: 1 },
      ],
      foldColor: [30, 56, 88],
    },
    {
      id: 'camiseta',
      mesh: buildStripMesh({
        chain: [
          { bone: b('pelvis'), from: pt([0, 288]), to: P.cintura },
          { bone: b('spine'), from: P.cintura, to: P.pecho },
          { bone: b('chest'), from: P.pecho, to: pt([0, 112]) },
        ],
        widthAt: profile([[0, 58], [0.4, 52], [0.75, 60], [1, 44]]),
        colorAt: clothColor(WHITE), ringsPerBone: 10,
      }),
      zones: [
        { name: 'cintura', from: 0, to: 0.35, stiffness: 0.35, wrinkle: 0.7 },
        { name: 'pecho', from: 0.35, to: 1, stiffness: 0.8, wrinkle: 0.2 },
      ],
      foldColor: [200, 196, 188],
    },
    {
      id: 'mangaN',
      mesh: buildStripMesh({
        chain: [{ bone: b('shN'), from: pt([62, 108]), to: P.elN },
          { bone: b('elN'), from: P.elN, to: pt([82, 242]) }],
        widthAt: profile([[0, hw(A.brazoSuperior) + 12], [0.45, hw(A.codo) + 9],
          [0.8, hw(A.antebrazo) + 7], [1, hw(A.muneca) + 9]]),
        colorAt: clothColor(DENIM), ringsPerBone: 11,
      }),
      zones: [
        { name: 'axila', from: 0, to: 0.25, stiffness: 0.1, wrinkle: 1 },
        { name: 'manga', from: 0.25, to: 0.62, stiffness: 0.5, wrinkle: 0.6 },
        { name: 'codo', from: 0.62, to: 1, stiffness: 0.2, wrinkle: 0.9 },
      ],
      foldColor: [30, 56, 88],
    },
    {
      id: 'mangaF',
      mesh: buildStripMesh({
        chain: [{ bone: b('shF'), from: pt([-62, 108]), to: P.elF },
          { bone: b('elF'), from: P.elF, to: pt([-82, 242]) }],
        widthAt: profile([[0, hw(A.brazoSuperior) + 10], [0.45, hw(A.codo) + 7],
          [1, hw(A.muneca) + 7]]),
        colorAt: clothColor(DENIM_D), ringsPerBone: 9,
      }),
      zones: [
        { name: 'axila', from: 0, to: 0.25, stiffness: 0.1, wrinkle: 1 },
        { name: 'manga', from: 0.25, to: 1, stiffness: 0.45, wrinkle: 0.7 },
      ],
      foldColor: [26, 48, 76],
    },
  ]);

  const pantalonZones = [
    { name: 'cadera', from: 0, to: 0.22, stiffness: 0.55, wrinkle: 0.7 },
    { name: 'muslo', from: 0.22, to: 0.45, stiffness: 0.6, wrinkle: 0.4 },
    { name: 'rodilla', from: 0.45, to: 0.62, stiffness: 0.15, wrinkle: 1 },
    { name: 'tobillo', from: 0.62, to: 1, stiffness: 0.5, wrinkle: 0.55 },
  ];
  const pantalones = new Garment('pantalones', [
    {
      id: 'piernaN',
      mesh: buildStripMesh({
        chain: [{ bone: b('hipN'), from: pt([48, 278]), to: P.kneeN },
          { bone: b('kneeN'), from: P.kneeN, to: pt([35, 458]) }],
        widthAt: profile([[0, hw(A.muslo) - 4], [0.5, hw(A.rodilla) - 2],
          [0.75, hw(A.pantorrilla) - 4], [1, hw(A.tobillo) + 6]]),
        colorAt: clothColor(JEANS), ringsPerBone: 12,
      }),
      zones: pantalonZones, foldColor: [28, 50, 82],
    },
    {
      id: 'piernaF',
      mesh: buildStripMesh({
        chain: [{ bone: b('hipF'), from: pt([-48, 278]), to: P.kneeF },
          { bone: b('kneeF'), from: P.kneeF, to: pt([-35, 458]) }],
        widthAt: profile([[0, hw(A.muslo) - 8], [0.5, hw(A.rodilla) - 5],
          [1, hw(A.tobillo) + 4]]),
        colorAt: clothColor(JEANS_D), ringsPerBone: 10,
      }),
      zones: pantalonZones, foldColor: [24, 44, 72],
    },
  ]);

  blendShoulder(body.armN, b('chest'), b('shN'), 0.4);
  blendShoulder(body.armF, b('chest'), b('shF'), 0.4);
  blendShoulder(chaqueta.part('mangaN').mesh, b('chest'), b('shN'), 0.5);
  blendShoulder(chaqueta.part('mangaF').mesh, b('chest'), b('shF'), 0.5);
  // MotorSVG 2.0 Fase 1: zonas rígidas/blandas + suavizado de pesos.
  // Pecho rígido; pliegues de codo/rodilla blandos; el resto medio.
  assignRigidity(body.torso, [
    { from: 0, to: 0.3, rigidity: 0.45 },
    { from: 0.55, to: 1, rigidity: 0.85 },
  ]);
  for (const arm of [body.armN, body.armF]) {
    assignRigidity(arm, [
      { from: 0, to: 0.18, rigidity: 0.55 },
      { from: 0.38, to: 0.62, rigidity: 0.05 },
      { from: 0.9, to: 1, rigidity: 0.6 },
    ]);
  }
  for (const leg of [body.legN, body.legF]) {
    assignRigidity(leg, [
      { from: 0, to: 0.16, rigidity: 0.5 },
      { from: 0.42, to: 0.62, rigidity: 0.05 },
      { from: 0.92, to: 1, rigidity: 0.65 },
    ]);
  }
  for (const mesh of [body.torso, body.armN, body.armF, body.legN, body.legF]) {
    smoothWeights(mesh, { iterations: 2, factor: 0.35 });
  }
  return { body, chaqueta, pantalones };
}

const ellipsePts = (c, rx, ry, rot = 0, n = 36) => {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push(V.add(c, V.rot([Math.cos(a) * rx, Math.sin(a) * ry], rot)));
  }
  return pts;
};
function smoothCurve(pts, closed = true, per = 8) {
  const out = [];
  const n = pts.length;
  const get = (i) => pts[closed ? ((i % n) + n) % n : clamp(i, 0, n - 1)];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    for (let j = 0; j < per; j++) {
      const t = j / per, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((k) => 0.5 * (
        2 * p1[k] + (-p0[k] + p2[k]) * t +
        (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
        (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3
      )));
    }
  }
  return out;
}

// Pose pura en t: reposo -> saludo -> salto con giro -> caminata -> cierre.
export function poseAt(t) {
  const sk = buildSkeleton();
  const b = (id) => sk.get(id);
  const wave = smoothstep(0.7, 1.4, t) * (1 - smoothstep(3.0, 3.6, t))
    + smoothstep(10.1, 10.7, t) * (1 - smoothstep(11.5, 12.0, t));
  const waveAmt = clamp(wave, 0, 1);
  const legDemo = smoothstep(5.2, 5.8, t) * (1 - smoothstep(9.5, 10.1, t));
  const breathe = Math.sin(t * 2.1) * 0.016;
  b('chest').setAngle(breathe - 0.04 * waveAmt);
  b('spine').setAngle(-breathe * 0.6);
  b('head').setAngle(-0.13 * waveAmt + Math.sin(t * 1.7) * 0.025);
  b('neck').setAngle(-0.04 * waveAmt);
  b('shF').setAngle(-0.04 + Math.sin(t * 2.1) * 0.025);
  b('elF').setAngle(0.10);

  const waveTarget = [pt([128, 62])[0] + Math.sin(t * Math.PI * 3.0) * 62,
    pt([128, 62])[1] + Math.cos(t * Math.PI * 3.0) * 22];
  const restTarget = pt([88, 258]);
  const armTarget = V.lerp(restTarget, waveTarget, easeInOut(waveAmt));
  const armFlex = solveTwoBoneIK(b('shN'), b('elN'), P.wrN, armTarget, -1, ANATOMICAL_LIMITS.codo);

  // Fase 5: marcha con contacto. Ciclo de 1.15 s por pie, desfasados
  // medio ciclo. En apoyo el tobillo retrocede a velocidad constante
  // (sin deslizamiento respecto al suelo que se mueve igual).
  const walkPhase = (t - 5.2) * Math.PI * 1.5;
  const gaitN = gaitState((t - 5.2) / 1.15);
  const gaitF = gaitState((t - 5.2) / 1.15 + 0.5);
  const stepN = gaitN.xNorm, stepF = gaitF.xNorm;
  const bobWalk = -legDemo * Math.abs(Math.cos(walkPhase)) * 9;
  // Rodillas suaves: el tobillo de reposo va 12 px sobre su pivote de
  // ficha para que la pierna alcance la zancada sin estirarse; la
  // suela queda así sobre el suelo (ver groundY en frameDrawList).
  const footTarget = (ank, gait) => V.lerp([ank[0], ank[1] - 12],
    [ank[0] + gait.xNorm * 42, ank[1] - 12 - gait.liftNorm * 74 - bobWalk],
    easeInOut(legDemo));
  const footN = footTarget(P.ankN, gaitN);
  const footF = footTarget(P.ankF, gaitF);
  const legFlex = solveTwoBoneIK(b('hipN'), b('kneeN'), P.ankN, footN, 1, ANATOMICAL_LIMITS.rodilla);
  const legFlexF = solveTwoBoneIK(b('hipF'), b('kneeF'), P.ankF, footF, 1, ANATOMICAL_LIMITS.rodilla);
  b('shF').setAngle(-0.04 + Math.sin(t * 2.1) * 0.025 - legDemo * stepN * 0.34);
  b('elF').setAngle(0.10 + legDemo * 0.22);

  const hopT = clamp((t - 3.8) / 1.15, 0, 1);
  const hop = (t > 3.8 && t < 4.95) ? Math.sin(hopT * Math.PI) : 0;
  const spin = (t > 3.8 && t < 4.95) ? Math.sin(hopT * Math.PI * 2) : 0;
  b('chest').setAngle(b('chest').angle + spin * 0.30);
  b('head').setAngle(b('head').angle + spin * 0.38);
  b('pelvis').setAngle(spin * 0.10);
  const bobY = Math.sin(t * 2.1) * 3.5 * (1 - legDemo) - hop * 140 + bobWalk;
  return { sk, waveAmt, legDemo, walkPhase, stepN, stepF, gaitN, gaitF,
    armFlex, legFlex, legFlexF, hop, bobY };
}

const poseCache = new Map();
function poseCached(tau) {
  const key = Math.round(tau * 120);
  if (!poseCache.has(key)) poseCache.set(key, poseAt(key / 120));
  return poseCache.get(key);
}
function boneAnchor(boneId, bindPoint) {
  return (tau) => {
    const { sk, bobY } = poseCached(tau);
    const bone = sk.get(boneId);
    const p = bone.worldTransform().apply(bindPoint);
    return { pos: [p[0], p[1] + bobY], angle: totalAngle(bone) };
  };
}
function bodyColliders(tau) {
  const { sk, bobY } = poseCached(tau);
  const at = (id, p) => {
    const q = sk.get(id).worldTransform().apply(p);
    return [q[0], q[1] + bobY];
  };
  return [
    { c: at('head', P.head), r: U(0.42) },
    { a: at('chest', P.pecho), b: at('pelvis', P.pelvis), r: U(0.46) },
  ];
}
const strand = (n, lenPx, bend) => Array.from({ length: n }, (_, i) => {
  const f = i / (n - 1);
  return [bend * Math.sin(f * Math.PI * 0.75), lenPx * f];
});
function hairChains() {
  // Cabello largo hasta la cintura (~1.9 H desde la coronilla)
  return {
    izq: new SecondaryChain({
      restOffsets: strand(9, U(1.75), -52),
      anchorAt: boneAnchor('head', pt([-38, 22])),
      gravity: 2400, damping: 0.982, stiffness: 0.05, colliders: bodyColliders,
    }),
    der: new SecondaryChain({
      restOffsets: strand(9, U(1.75), 52),
      anchorAt: boneAnchor('head', pt([38, 22])),
      gravity: 2400, damping: 0.982, stiffness: 0.05, colliders: bodyColliders,
    }),
    centro: new SecondaryChain({
      restOffsets: strand(9, U(1.85), 14),
      anchorAt: boneAnchor('head', pt([8, 8])),
      gravity: 2400, damping: 0.984, stiffness: 0.045, colliders: bodyColliders,
    }),
  };
}

function hand(forearmBone, wristBind, waveAmt, bobY, far = false) {
  const wrist = forearmBone.worldTransform().apply(wristBind);
  const angF = totalAngle(forearmBone) + Math.atan2(
    wristBind[1] - forearmBone.bindPos[1], wristBind[0] - forearmBone.bindPos[0]);
  const dir = [Math.cos(angF), Math.sin(angF)];
  const palmLen = U(FICHA.anchosH.manoLargo) * 0.55;
  const palm = V.add(wrist, V.mul(dir, palmLen * 0.55));
  const col = far ? SKIN_SH : SKIN;
  const out = [{ type: 'poly',
    pts: ellipsePts([palm[0], palm[1] + bobY],
      U(FICHA.anchosH.manoAncho) / 2.4, palmLen * 0.55, angF), fill: col }];
  const spread = 0.22 + waveAmt * 0.5;
  const fingerLen = U(FICHA.anchosH.manoLargo) * 0.46;
  for (let i = -2; i <= 2; i++) {
    const a = angF + i * spread * 0.4;
    const base = V.add(palm, V.rot([palmLen * 0.42, i * 12], angF));
    const tip = V.add(base, [Math.cos(a) * (fingerLen - Math.abs(i) * 7),
      Math.sin(a) * (fingerLen - Math.abs(i) * 7)]);
    out.push({ type: 'line',
      pts: [[base[0], base[1] + bobY], [tip[0], tip[1] + bobY]],
      stroke: col, width: 16 });
  }
  return out;
}

function shoe(shinBone, ankleBind, gait, far, bobY, hop = 0) {
  const ankle = shinBone.worldTransform().apply(ankleBind);
  const g = hop > 0.03
    ? { ...gait, heelLift: hop * 0.35, toeFlex: hop * 0.3, pitch: hop * 0.38 }
    : gait;
  return shoeDrawList({
    ankle: [ankle[0], ankle[1] + bobY], Hpx: FICHA.Hpx, gait: g, far,
  });
}

export function frameDrawList(t) {
  const { sk, waveAmt, legDemo, stepN, stepF, gaitN, gaitF,
    armFlex, legFlex, legFlexF, hop, bobY } = poseAt(t);
  const meshes = buildMeshes(sk);
  const b = (id) => sk.get(id);
  const shift = (pts) => pts.map((p) => [p[0], p[1] + bobY]);
  const draw = [];

  // Fondo amarillo cálido como la hoja de referencia
  draw.push({ type: 'poly', pts: [[0, 0], [W, 0], [W, H], [0, H]], fill: [250, 224, 92, 255] });
  const groundY = P.ankN[1] - 12 + 0.20 * FICHA.Hpx;
  draw.push({ type: 'poly', pts: ellipsePts([540, groundY + 6], 340, 34), fill: [238, 204, 70, 255] });
  // Marcas del suelo: en caminata se mueven a la velocidad del pie en
  // apoyo (84 px por apoyo de 0.62*1.15 s), para ver que no desliza.
  const groundSpeed = legDemo * (84 / (0.62 * 1.15));
  const dashOff = -((t * groundSpeed) % 96);
  for (let x = dashOff - 96; x < W + 96; x += 96) {
    draw.push({ type: 'line', pts: [[x, groundY + 22], [x + 52, groundY + 22]],
      stroke: [214, 178, 54, 255], width: 7 });
  }

  const armSJoint = len('shN', 'elN') / (len('shN', 'elN') + len('elN', 'wrN'));
  const legSJoint = len('hipN', 'kneeN') / (len('hipN', 'kneeN') + len('kneeN', 'ankN'));
  const headT = b('head').worldTransform();
  const chestT = b('chest').worldTransform();
  const chains = hairChains();

  // Cabello trasero: masa larga + mechones con física
  const hairBackBind = [
    pt([-52, 18]), pt([-60, 90]), pt([-56, 185]), pt([-38, 262]),
    pt([0, 282]), pt([42, 258]), pt([58, 180]), pt([60, 88]),
    pt([50, 16]), pt([0, -6]),
  ];
  const hairBack = hairBackBind.map((p) => {
    const wHead = clamp((pt([0, 210])[1] - p[1]) / U(1.6), 0, 1);
    const m = V.lerp(chestT.apply(p), headT.apply(p), wHead);
    return [m[0], m[1] + bobY];
  });
  draw.push({ type: 'poly', pts: smoothCurve(hairBack), fill: HAIR_D });
  for (const [chain, col, w0] of [[chains.centro, HAIR_D, 96],
    [chains.izq, HAIR, 78], [chains.der, HAIR_L, 78]]) {
    const pts = chain.simulate(t);
    draw.push({ type: 'poly',
      pts: smoothCurve(ribbonPolygon(pts, (f) => w0 * (1 - f) + 18 * f)),
      fill: col });
  }

  // Piel con correctivos anatómicos (MotorSVG 2.0 Fase 1).
  const pushMesh = (mesh, flexInfo) => {
    const { draw: dlist } = skinMeshAdvanced(mesh, flexInfo, { preserveVolume: 0.75 });
    for (const d of dlist) draw.push({ ...d, pts: shift(d.pts) });
  };
  const pushGarment = (garment, flexByPart, partIds) => {
    for (const id of partIds) {
      const part = garment.part(id);
      for (const d of garmentDrawList({ parts: [part] }, flexByPart, {})) {
        draw.push({ ...d, pts: shift(d.pts) });
      }
    }
  };
  const legFlexN = [
    { sJoint: legSJoint, flex: legFlex, innerSign: 1, type: 'rodilla' },
    { sJoint: 0.1, flex: legDemo * stepN * 0.9, innerSign: -1, type: 'cadera' }];
  const legFlexFInfo = [
    { sJoint: legSJoint, flex: legFlexF, innerSign: 1, type: 'rodilla' },
    { sJoint: 0.1, flex: legDemo * stepF * 0.9, innerSign: -1, type: 'cadera' }];
  const armFlexInfo = [
    { sJoint: armSJoint, flex: armFlex, innerSign: -1, type: 'codo' },
    { sJoint: 0.1, flex: clamp(Math.abs(totalAngle(b('shN'))), 0, 1.8),
      innerSign: -1, type: 'hombro' }];
  const shoulderFlex = clamp(Math.abs(totalAngle(b('shN'))), 0, 1.6);

  // Lejos -> cerca: pierna izq, brazo izq, torso, pierna der, chaqueta…
  pushMesh(meshes.body.legF, legFlexFInfo);
  pushGarment(meshes.pantalones, { piernaF: legFlexFInfo }, ['piernaF']);
  draw.push(...shoe(b('kneeF'), P.ankF, gaitF, true, bobY, hop));
  pushMesh(meshes.body.armF, [{ sJoint: armSJoint, flex: b('elF').angle, innerSign: 1, type: 'codo' }]);
  pushGarment(meshes.chaqueta,
    { mangaF: [{ sJoint: 0.55, flex: 0.3 + legDemo * 0.6, innerSign: 1 }] }, ['mangaF']);
  pushMesh(meshes.body.torso, []);
  // Cintura del pantalón (caderas 1.13 H) bajo la chaqueta
  const pelvisT = b('pelvis').worldTransform();
  const hipHalf = U(FICHA.anchosH.caderas) / 2;
  draw.push({ type: 'poly',
    pts: shift(smoothCurve([
      [P.pelvis[0] - hipHalf, pt([0, 272])[1]], [P.pelvis[0] + hipHalf, pt([0, 272])[1]],
      [P.pelvis[0] + hipHalf * 0.94, pt([0, 312])[1]],
      [P.pelvis[0], pt([0, 324])[1]],
      [P.pelvis[0] - hipHalf * 0.94, pt([0, 312])[1]],
    ].map((p) => pelvisT.apply(p)))),
    fill: JEANS_D });
  pushMesh(meshes.body.legN, legFlexN);
  pushGarment(meshes.pantalones, { piernaN: legFlexN }, ['piernaN']);
  draw.push(...shoe(b('kneeN'), P.ankN, gaitN, false, bobY, hop));

  pushGarment(meshes.chaqueta, {
    torso: [{ sJoint: 0.85, flex: waveAmt * 0.5, innerSign: -1 },
      { sJoint: 0.18, flex: 0.1 + legDemo * 0.7, innerSign: -1 }],
  }, ['torso']);
  pushGarment(meshes.chaqueta, {
    camiseta: [{ sJoint: 0.2, flex: 0.08 + legDemo * 0.5, innerSign: -1 }],
  }, ['camiseta']);
  // Detalles chaqueta: solapas, botones, bolsillos de pecho
  const cp = (p) => { const q = chestT.apply(p); return [q[0], q[1] + bobY]; };
  for (const sgn of [-1, 1]) {
    draw.push({ type: 'poly',
      pts: smoothCurve([pt([sgn * 18, 112]), pt([sgn * 44, 128]),
        pt([sgn * 30, 168]), pt([sgn * 16, 150])].map(cp)),
      fill: DENIM_D });
    draw.push({ type: 'poly',
      pts: [pt([sgn * 34, 176]), pt([sgn * 58, 176]),
        pt([sgn * 58, 202]), pt([sgn * 34, 202])].map(cp),
      fill: DENIM_L });
    draw.push({ type: 'line',
      pts: [pt([sgn * 34, 176]), pt([sgn * 58, 176])].map(cp),
      stroke: DENIM_D, width: 5 });
  }
  for (const y of [150, 188, 226, 262]) {
    draw.push({ type: 'circle', c: cp(pt([24, y])), r: 6, fill: DENIM_L });
    draw.push({ type: 'circle', c: cp(pt([-24, y])), r: 6, fill: DENIM_L });
  }
  // Collar dorado sobre la camiseta
  draw.push({ type: 'line',
    pts: smoothCurve([pt([-16, 116]), pt([0, 138]), pt([16, 116])].map(cp), false),
    stroke: GOLD, width: 4 });
  draw.push({ type: 'circle', c: cp(pt([0, 140])), r: 6, fill: GOLD });

  const shoulderN = b('shN').jointPos();
  draw.push({ type: 'circle', c: [shoulderN[0] - 6, shoulderN[1] + 8 + bobY], r: 44, fill: DENIM });
  pushMesh(meshes.body.armN, armFlexInfo);
  pushGarment(meshes.chaqueta,
    { mangaN: [{ sJoint: armSJoint, flex: armFlex, innerSign: -1 },
      { sJoint: 0.12, flex: shoulderFlex, innerSign: -1 }] }, ['mangaN']);
  draw.push(...hand(b('elN'), P.wrN, waveAmt, bobY));
  draw.push(...hand(b('elF'), P.wrF, 0, bobY, true));

  // ----- Cabeza y rostro (medidas de la ficha) -----
  const hp = (p) => { const q = headT.apply(p); return [q[0], q[1] + bobY]; };
  const blink = (t % 3.4) > 3.28 ? 0.12 : 1;
  const happy = clamp(waveAmt + hop, 0, 1);
  // Cuello
  draw.push({ type: 'poly',
    pts: [pt([-13, 82]), pt([13, 82]), pt([15, 118]), pt([-15, 118])].map(hp),
    fill: SKIN_SH });
  // Orejas + aretes dorados
  for (const sgn of [-1, 1]) {
    draw.push({ type: 'poly',
      pts: ellipsePts(hp(pt([sgn * 39, 58])), 13, 19), fill: SKIN_SH });
    draw.push({ type: 'circle', c: hp(pt([sgn * 40, 82])), r: 8, fill: GOLD });
  }
  // Rostro: ancho 0.76 H, alto visible 0.73 H, mentón suave
  const faceBind = [
    pt([-34, 22]), pt([-38, 48]), pt([-32, 78]), pt([-16, 97]),
    pt([0, 101]), pt([16, 97]), pt([32, 78]), pt([38, 48]),
    pt([34, 22]), pt([16, 8]), pt([-16, 8]),
  ];
  draw.push({ type: 'poly', pts: smoothCurve(faceBind.map(hp)), fill: SKIN });
  // Cabello frontal: raya lateral, ondas a los lados del rostro
  const hairFront = [
    pt([-52, 66]), pt([-56, 22]), pt([-34, -4]), pt([8, -10]),
    pt([44, 2]), pt([56, 34]), pt([52, 78]), pt([44, 52]),
    pt([40, 26]), pt([18, 12]), pt([-14, 14]), pt([-36, 30]),
    pt([-42, 58]),
  ].map(hp);
  draw.push({ type: 'poly', pts: smoothCurve(hairFront), fill: HAIR });
  draw.push({ type: 'poly',
    pts: smoothCurve([pt([-30, 6]), pt([16, -4]), pt([44, 16]),
      pt([14, 10]), pt([-22, 18])].map(hp)),
    fill: HAIR_L });
  // Mechones frontales sobre los hombros (como la referencia)
  for (const sgn of [-1, 1]) {
    const lock = [pt([sgn * 44, 40]), pt([sgn * 56, 92]),
      pt([sgn * 46, 140]), pt([sgn * 54, 190]), pt([sgn * 38, 232]),
      pt([sgn * 28, 196]), pt([sgn * 36, 148]), pt([sgn * 28, 104]),
      pt([sgn * 34, 52])];
    const pts = lock.map((p) => {
      const wHead = clamp((pt([0, 190])[1] - p[1]) / U(1.5), 0, 1);
      const m = V.lerp(chestT.apply(p), headT.apply(p), wHead);
      return [m[0], m[1] + bobY];
    });
    draw.push({ type: 'poly', pts: smoothCurve(pts), fill: sgn < 0 ? HAIR : HAIR_L });
  }
  // Ojos grandes almendrados: 0.17 H × 0.12 H
  const eyeW = U(FICHA.anchosH.ojoAncho) / 2, eyeH = U(FICHA.anchosH.ojoAlto) / 2;
  for (const sgn of [-1, 1]) {
    const ex = pt([sgn * 19, 52]);
    draw.push({ type: 'poly',
      pts: ellipsePts(hp(ex), eyeW, eyeH * blink), fill: WHITE });
    if (blink > 0.5) {
      draw.push({ type: 'poly',
        pts: ellipsePts(hp(pt([sgn * 19, 53])), eyeW * 0.52, eyeH * 0.78),
        fill: [96, 58, 36, 255] });
      draw.push({ type: 'poly',
        pts: ellipsePts(hp(pt([sgn * 19, 53])), eyeW * 0.28, eyeH * 0.45),
        fill: [36, 22, 18, 255] });
      draw.push({ type: 'circle', c: hp(pt([sgn * 19 + 4, 48])), r: 5, fill: WHITE });
    }
    // Pestañas y ceja
    draw.push({ type: 'line',
      pts: smoothCurve([pt([sgn * 19 - 10, 50]), pt([sgn * 19, 44]),
        pt([sgn * 19 + 10, 50])].map(hp), false),
      stroke: [52, 32, 26, 255], width: 6 });
    draw.push({ type: 'line',
      pts: smoothCurve([pt([sgn * 19 - 11, 38 - happy * 2]),
        pt([sgn * 19, 35 - happy * 3]), pt([sgn * 19 + 11, 38 - happy * 2])].map(hp), false),
      stroke: HAIR, width: 7 });
  }
  // Nariz y boca (ancho 0.25 H)
  draw.push({ type: 'line', pts: [hp(pt([2, 60])), hp(pt([-1, 70]))],
    stroke: SKIN_SH, width: 6 });
  const mouthHalf = U(FICHA.anchosH.bocaAncho) / 2 / S; // en unidades ficha
  const open = happy * 7;
  draw.push({ type: 'poly',
    pts: smoothCurve([pt([-mouthHalf, 80]), pt([0, 88 + open]),
      pt([mouthHalf, 80]), pt([0, 84])].map(hp)),
    fill: [178, 86, 86, 255] });
  if (happy > 0.45) {
    draw.push({ type: 'poly',
      pts: smoothCurve([pt([-mouthHalf * 0.8, 81]), pt([0, 85]),
        pt([mouthHalf * 0.8, 81]), pt([0, 83])].map(hp)),
      fill: WHITE });
  }
  draw.push({ type: 'poly', pts: ellipsePts(hp(pt([-27, 72])), 20, 12),
    fill: [244, 160, 140, 100] });
  draw.push({ type: 'poly', pts: ellipsePts(hp(pt([27, 72])), 20, 12),
    fill: [244, 160, 140, 100] });

  // Corazones al cierre
  if (t > 10.2) {
    const a = clamp((t - 10.2) / 0.5, 0, 1);
    for (let i = 0; i < 3; i++) {
      const hx = 806 + i * 70, hy = 400 - ((t * 44 + i * 37) % 120);
      draw.push({ type: 'poly', pts: heart([hx, hy], 24),
        fill: [224, 84, 104, 220 * a] });
    }
  }

  // Panel de pesos/correctivos (MotorSVG 2.0): brazo al saludar,
  // pierna al caminar. Vértices coloreados por hueso dominante;
  // blanco = zona rígida. Se juzga el mapa de pesos suavizado.
  const weightsPanel = (mesh, flexInfo, title, alpha) => {
    if (alpha < 0.03) return;
    const px = 36, py = 930, pw = 368, ph = 368;
    draw.push({ type: 'poly', pts: roundedRect(px, py, pw, ph, 36),
      fill: [40, 44, 60, 238 * alpha] });
    draw.push({ type: 'text', x: px + pw / 2, y: py + 52, str: title,
      size: 27, fill: [252, 246, 230, 255 * alpha], align: 'center', bold: true });
    const { draw: overlay } = skinMeshAdvanced(mesh, flexInfo,
      { preserveVolume: 0.75, overlay: true });
    const all = overlay.flatMap((d) => d.pts || [d.c]);
    const xs = all.map((q) => q[0]), ys = all.map((q) => q[1] + bobY);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const k = Math.min((pw - 56) / Math.max(1, maxX - minX),
      (ph - 110) / Math.max(1, maxY - minY));
    const ox = px + pw / 2 - ((minX + maxX) / 2) * k;
    const oy = py + 74 + (ph - 110) / 2 - ((minY + maxY) / 2) * k;
    const map = (q) => [q[0] * k + ox, (q[1] + bobY) * k + oy];
    for (const d of overlay) {
      if (d.type === 'poly') {
        draw.push({ type: 'poly', pts: d.pts.map(map),
          fill: [90, 100, 130, 120 * alpha] });
      } else if (d.type === 'circle') {
        draw.push({ type: 'circle', c: map(d.c), r: Math.max(3, d.r * k * 1.6),
          fill: [...d.fill.slice(0, 3), 235 * alpha] });
      }
    }
    draw.push({ type: 'text', x: px + pw / 2, y: py + ph - 22,
      str: 'color = hueso · blanco = rígido', size: 21,
      fill: [210, 216, 235, 255 * alpha], align: 'center' });
  };
  weightsPanel(meshes.body.armN, armFlexInfo, 'Pesos · hombro y codo', waveAmt);
  weightsPanel(meshes.body.legN, legFlexN, 'Pesos · cadera y rodilla', legDemo);

  // Acercamiento lateral del tenis cercano durante la caminata:
  // se juzgan suela, talón y punta en grande, con el estado actual.
  if (legDemo > 0.03) {
    const a = legDemo;
    draw.push({ type: 'poly', pts: roundedRect(612, 930, 436, 360, 36),
      fill: [74, 52, 24, 238 * a] });
    draw.push({ type: 'text', x: 830, y: 986, str: 'Tenis · vista lateral',
      size: 34, fill: [252, 246, 230, 255 * a], align: 'center', bold: true });
    const zoomGround = 1218;
    draw.push({ type: 'line', pts: [[644, zoomGround], [1016, zoomGround]],
      stroke: [240, 222, 180, 255 * a], width: 6 });
    const zoomHpx = 430;
    const zoomAnkle = [812 + gaitN.xNorm * 30,
      zoomGround - 0.20 * zoomHpx - gaitN.liftNorm * 52];
    for (const d of shoeDrawList({ ankle: zoomAnkle, Hpx: zoomHpx, gait: gaitN })) {
      draw.push(d.type === 'line' ? { ...d, width: 12 } : d);
    }
    const estadoTxt = {
      'apoyo-completo': '1 · Apoyo completo',
      'elevacion-talon': '2 · Elevación del talón',
      'flexion-punta': '3 · Flexión de la punta',
      'vuelo': 'Balanceo · sin contacto',
    }[gaitN.state];
    draw.push({ type: 'text', x: 830, y: 1266, str: estadoTxt, size: 33,
      fill: [252, 246, 230, 255 * a], align: 'center', bold: true });
  }

  // Textos
  draw.push({ type: 'text', x: W / 2, y: 112, str: 'MotorSVG 2.0 · piel y correctivos',
    size: 44, fill: [74, 52, 24, 255], align: 'center', bold: true });
  draw.push({ type: 'text', x: W / 2, y: 164, str: 'Motor 2D articulado con SVG',
    size: 32, fill: [120, 88, 36, 255], align: 'center' });
  const labels = [
    { from: 0, to: 0.75, title: 'Reposo según la ficha', sub: 'pivotes y anchos en unidades H' },
    { from: 0.75, to: 3.7, title: 'Saludo · correctivos 2.0', sub: 'compresión interior · estiramiento exterior' },
    { from: 3.7, to: 5.2, title: 'Salto con giro', sub: 'inercia en el cabello largo' },
    { from: 5.2, to: 10.0, title: 'Caminata · cadera y rodilla', sub: 'correctivos y volumen conservado' },
    { from: 10.0, to: 12.01, title: 'Cierre feliz', sub: 'se asienta sin oscilación infinita' },
  ];
  for (const L of labels) {
    const a = clamp(smoothstep(L.from, L.from + 0.35, t)
      * (1 - smoothstep(L.to - 0.35, L.to, t))
      + (L.from === 0 ? 1 - smoothstep(L.to - 0.35, L.to, t) : 0), 0, 1);
    if (a < 0.02) continue;
    draw.push({ type: 'poly', pts: roundedRect(90, 1740, W - 180, 124, 32),
      fill: [74, 52, 24, 232 * a] });
    draw.push({ type: 'text', x: W / 2, y: 1798, str: L.title, size: 42,
      fill: [252, 246, 230, 255 * a], align: 'center', bold: true });
    draw.push({ type: 'text', x: W / 2, y: 1844, str: L.sub, size: 30,
      fill: [240, 222, 180, 255 * a], align: 'center' });
  }
  return draw;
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
function heart(c, s) {
  const pts = [];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(a), 3);
    const y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
    pts.push([c[0] + x * s / 16, c[1] - y * s / 16]);
  }
  return pts;
}

// Medidas resultantes en reposo, para la prueba de proporciones.
export function medidasReposo() {
  const d = (a, b) => V.len(V.sub(P[a], P[b])) / FICHA.Hpx; // en H
  return {
    hombrosH: (P.shN[0] - P.shF[0]) / FICHA.Hpx,
    caderasPivotesH: (P.hipN[0] - P.hipF[0]) / FICHA.Hpx,
    brazoSuperiorH: d('shN', 'elN'),
    antebrazoH: d('elN', 'wrN'),
    musloH: d('hipN', 'kneeN'),
    pantorrillaH: d('kneeN', 'ankN'),
    tobilloYH: FICHA.pivotes.tobilloDer[1] / 100,
    alturaConCalzadoH: FICHA.pivotes.tobilloDer[1] / 100 + FICHA.anchosH.calzadoAlto,
  };
}

// Mallas en reposo para pruebas de pesos/correctivos.
export function meshesEnReposo() {
  const sk = buildSkeleton();
  return { sk, ...buildMeshes(sk) };
}
