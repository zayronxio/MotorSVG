// Personaje de demostración y escena. frameDrawList(t) es pura:
// mismo t => misma lista de dibujo (determinismo, aceptación 10).
import {
  V, clamp, smoothstep, easeInOut, Skeleton, solveTwoBoneIK,
  buildStripMesh, skinMesh, totalAngle,
} from './engine.js';
import { Garment, garmentDrawList, deformGarmentPart } from './clothing.js';
import { SecondaryChain, ribbonPolygon, FreeEdge, freeEdgeChains } from './physics.js';

export const W = 1080, H = 1920, FPS = 30, DURATION = 12;

const SKIN = [243, 202, 165, 255], SKIN_SH = [222, 172, 128, 255];
const HAIR = [76, 45, 33, 255], HAIR_L = [112, 70, 48, 255];
const DENIM = [64, 107, 152, 255], DENIM_D = [46, 82, 122, 255];
const JEANS = [54, 94, 142, 255], JEANS_D = [42, 74, 114, 255];
const WHITE = [250, 248, 243, 255], TEAL = [45, 178, 165, 255];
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

// ---------- Esqueleto (pose de reposo, personaje de frente 3/4) ----------
const P = {
  pelvis: [520, 1090], spine: [525, 968], chest: [530, 850],
  neck: [535, 765], head: [540, 712],
  shN: [568, 845], elN: [642, 1072], wrN: [692, 1292],
  shF: [492, 852], elF: [428, 1080], wrF: [452, 1300],
  hipN: [556, 1106], kneeN: [576, 1368], ankN: [562, 1608],
  hipF: [488, 1106], kneeF: [472, 1368], ankF: [484, 1608],
};
const len = (a, b) => V.len(V.sub(P[b], P[a]));
const ang = (a, b) => Math.atan2(P[b][1] - P[a][1], P[b][0] - P[a][0]);

function buildSkeleton() {
  const sk = new Skeleton();
  sk.add('pelvis', null, P.pelvis, len('pelvis', 'spine'), { bindAngle: ang('pelvis', 'spine') });
  sk.add('spine', 'pelvis', P.spine, len('spine', 'chest'), { bindAngle: ang('spine', 'chest') });
  sk.add('chest', 'spine', P.chest, len('chest', 'neck'), { bindAngle: ang('chest', 'neck') });
  sk.add('neck', 'chest', P.neck, len('neck', 'head'), { bindAngle: ang('neck', 'head') });
  sk.add('head', 'neck', P.head, 0);
  sk.add('shN', 'chest', P.shN, len('shN', 'elN'), { bindAngle: ang('shN', 'elN') });
  sk.add('elN', 'shN', P.elN, len('elN', 'wrN'), { bindAngle: ang('elN', 'wrN'), minAngle: -2.6, maxAngle: 2.6 });
  sk.add('shF', 'chest', P.shF, len('shF', 'elF'), { bindAngle: ang('shF', 'elF') });
  sk.add('elF', 'shF', P.elF, len('elF', 'wrF'), { bindAngle: ang('elF', 'wrF') });
  sk.add('hipN', 'pelvis', P.hipN, len('hipN', 'kneeN'), { bindAngle: ang('hipN', 'kneeN') });
  sk.add('kneeN', 'hipN', P.kneeN, len('kneeN', 'ankN'), { bindAngle: ang('kneeN', 'ankN'), minAngle: -2.4, maxAngle: 2.4 });
  sk.add('hipF', 'pelvis', P.hipF, len('hipF', 'kneeF'), { bindAngle: ang('hipF', 'kneeF') });
  sk.add('kneeF', 'hipF', P.kneeF, len('kneeF', 'ankF'), { bindAngle: ang('kneeF', 'ankF') });
  return sk;
}

// ---------- Mallas (se construyen una vez, en reposo) ----------
function buildMeshes(sk) {
  const b = (id) => sk.get(id);
  const skinColor = (base) => (s, side) => shade(base, 0.86 + 0.14 * (0.5 - side * 0.5));
  const clothColor = (base) => (s, side) => shade(base, 0.82 + 0.18 * (0.5 - side * 0.5));
  const sleeveEnd = (a, c, f) => V.lerp(P[a], P[c], f);
  const body = {
    torso: buildStripMesh({
      chain: [
        { bone: b('pelvis'), from: [520, 1135], to: P.spine },
        { bone: b('spine'), from: P.spine, to: P.chest },
        { bone: b('chest'), from: P.chest, to: [535, 778] },
      ],
      widthAt: profile([[0, 92], [0.4, 80], [0.78, 98], [1, 64]]),
      colorAt: skinColor(SKIN), ringsPerBone: 8,
    }),
    armN: buildStripMesh({
      chain: [
        { bone: b('shN'), from: P.shN, to: P.elN },
        { bone: b('elN'), from: P.elN, to: P.wrN },
      ],
      widthAt: profile([[0, 42], [0.3, 38], [0.52, 33], [0.62, 30], [1, 23]]),
      colorAt: skinColor(SKIN), ringsPerBone: 11,
    }),
    armF: buildStripMesh({
      chain: [
        { bone: b('shF'), from: P.shF, to: P.elF },
        { bone: b('elF'), from: P.elF, to: P.wrF },
      ],
      widthAt: profile([[0, 39], [0.52, 31], [1, 21]]),
      colorAt: skinColor(SKIN_SH), ringsPerBone: 9,
    }),
    legN: buildStripMesh({
      chain: [
        { bone: b('hipN'), from: P.hipN, to: P.kneeN },
        { bone: b('kneeN'), from: P.kneeN, to: P.ankN },
      ],
      widthAt: profile([[0, 54], [0.35, 47], [0.52, 40], [0.75, 34], [1, 26]]),
      colorAt: skinColor(SKIN), ringsPerBone: 11,
    }),
    legF: buildStripMesh({
      chain: [
        { bone: b('hipF'), from: P.hipF, to: P.kneeF },
        { bone: b('kneeF'), from: P.kneeF, to: P.ankF },
      ],
      widthAt: profile([[0, 51], [0.52, 38], [1, 25]]),
      colorAt: skinColor(SKIN_SH), ringsPerBone: 9,
    }),
  };
  // --- Fase 3: prendas independientes con zonas ---
  const camiseta = new Garment('camiseta', [
    {
      id: 'torso',
      mesh: buildStripMesh({
        chain: [
          { bone: b('pelvis'), from: [520, 1148], to: P.spine },
          { bone: b('spine'), from: P.spine, to: P.chest },
          { bone: b('chest'), from: P.chest, to: [535, 792] },
        ],
        widthAt: profile([[0, 106], [0.35, 94], [0.75, 112], [1, 80]]),
        colorAt: clothColor(TEAL), ringsPerBone: 10,
      }),
      zones: [
        { name: 'cintura', from: 0, to: 0.3, stiffness: 0.35, wrinkle: 0.8, color: [240, 180, 80] },
        { name: 'pecho', from: 0.3, to: 0.78, stiffness: 0.85, wrinkle: 0.25, color: [90, 200, 190] },
        { name: 'axila', from: 0.78, to: 1, stiffness: 0.1, wrinkle: 1, color: [240, 110, 110] },
      ],
      foldColor: [24, 110, 102],
    },
    {
      id: 'mangaN',
      mesh: buildStripMesh({
        chain: [{ bone: b('shN'), from: [560, 828], to: sleeveEnd('shN', 'elN', 0.62) }],
        widthAt: profile([[0, 58], [0.5, 52], [1, 47]]),
        colorAt: clothColor(TEAL), ringsPerBone: 9,
      }),
      zones: [
        { name: 'axila', from: 0, to: 0.35, stiffness: 0.1, wrinkle: 1, color: [240, 110, 110] },
        { name: 'manga', from: 0.35, to: 1, stiffness: 0.45, wrinkle: 0.7, color: [120, 170, 240] },
      ],
      foldColor: [24, 110, 102],
    },
    {
      id: 'mangaF',
      mesh: buildStripMesh({
        chain: [{ bone: b('shF'), from: [500, 836], to: sleeveEnd('shF', 'elF', 0.62) }],
        widthAt: profile([[0, 54], [1, 44]]),
        colorAt: clothColor(shade(TEAL, 0.85)), ringsPerBone: 8,
      }),
      zones: [
        { name: 'axila', from: 0, to: 0.35, stiffness: 0.1, wrinkle: 1, color: [240, 110, 110] },
        { name: 'manga', from: 0.35, to: 1, stiffness: 0.45, wrinkle: 0.7, color: [120, 170, 240] },
      ],
      foldColor: [24, 110, 102],
    },
  ]);
  const pantalonZones = [
    { name: 'cadera', from: 0, to: 0.22, stiffness: 0.55, wrinkle: 0.7, color: [240, 180, 80] },
    { name: 'muslo', from: 0.22, to: 0.45, stiffness: 0.6, wrinkle: 0.4, color: [90, 200, 190] },
    { name: 'rodilla', from: 0.45, to: 0.62, stiffness: 0.15, wrinkle: 1, color: [240, 110, 110] },
    { name: 'tobillo', from: 0.62, to: 1, stiffness: 0.5, wrinkle: 0.55, color: [120, 170, 240] },
  ];
  const pantalones = new Garment('pantalones', [
    {
      id: 'piernaN',
      mesh: buildStripMesh({
        chain: [
          { bone: b('hipN'), from: [556, 1092], to: P.kneeN },
          { bone: b('kneeN'), from: P.kneeN, to: [562, 1592] },
        ],
        widthAt: profile([[0, 68], [0.35, 59], [0.52, 51], [0.78, 44], [1, 36]]),
        colorAt: clothColor(JEANS), ringsPerBone: 12,
      }),
      zones: pantalonZones, foldColor: [30, 52, 86],
    },
    {
      id: 'piernaF',
      mesh: buildStripMesh({
        chain: [
          { bone: b('hipF'), from: [488, 1092], to: P.kneeF },
          { bone: b('kneeF'), from: P.kneeF, to: [484, 1592] },
        ],
        widthAt: profile([[0, 64], [0.52, 48], [1, 34]]),
        colorAt: clothColor(JEANS_D), ringsPerBone: 10,
      }),
      zones: pantalonZones, foldColor: [30, 52, 86],
    },
  ]);
  // Raíz del brazo y de la manga repartida entre pecho y hombro, para que
  // el hombro se estire al levantar el brazo en lugar de abrirse.
  // Margen mínimo piel–ropa (issue #10.1).
  camiseta.part('mangaN').innerHalfAt = profile([[0, 42], [0.5, 38], [1, 34]]);
  camiseta.part('mangaN').minMargin = 4;
  camiseta.part('mangaF').innerHalfAt = profile([[0, 39], [1, 32]]);
  camiseta.part('mangaF').minMargin = 4;
  pantalones.part('piernaN').innerHalfAt = profile([[0, 54], [0.35, 47], [0.52, 40], [0.78, 34], [1, 26]]);
  pantalones.part('piernaN').minMargin = 4;
  pantalones.part('piernaF').innerHalfAt = profile([[0, 51], [0.52, 38], [1, 25]]);
  pantalones.part('piernaF').minMargin = 4;
  blendShoulder(body.armN, b('chest'), b('shN'), 0.4);
  blendShoulder(body.armF, b('chest'), b('shF'), 0.4);
  blendShoulder(camiseta.part('mangaN').mesh, b('chest'), b('shN'), 0.6);
  blendShoulder(camiseta.part('mangaF').mesh, b('chest'), b('shF'), 0.6);
  return { body, camiseta, pantalones };
}

// reach: fracción del primer segmento donde se reparten los pesos.
function blendShoulder(mesh, chest, shoulder, reach) {
  for (const v of mesh.vertices) {
    const { segIdx, f } = v.ring;
    if (segIdx !== 0 || f >= reach) continue;
    const w = 0.35 + 0.65 * smoothstep(0, reach, f);
    v.weights = [{ bone: shoulder, weight: w }, { bone: chest, weight: 1 - w }];
  }
}


const ellipsePts = (c, rx, ry, rot = 0, n = 36) => {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push(V.add(c, V.rot([Math.cos(a) * rx, Math.sin(a) * ry], rot)));
  }
  return pts;
};
// Curva suave por puntos de control (Catmull-Rom muestreada)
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

// Pose del esqueleto en el tiempo t (sin mallas): la usa el dibujo y
// también la física secundaria para conocer las anclas en cada paso.
export function poseAt(t) {
  const sk = buildSkeleton();
  const b = (id) => sk.get(id);

  // ----- Pose por tiempo -----
  const wave = smoothstep(0.1, 0.8, t) * (1 - smoothstep(2.6, 3.2, t))
    + smoothstep(9.6, 10.2, t) * (1 - smoothstep(11.2, 11.8, t));
  const waveAmt = clamp(wave, 0, 1);
  const legDemo = smoothstep(5.4, 6.0, t) * (1 - smoothstep(8.6, 9.3, t));
  const breathe = Math.sin(t * 2.1) * 0.018;
  b('chest').setAngle(breathe - 0.05 * waveAmt);
  b('spine').setAngle(-breathe * 0.6);
  b('head').setAngle(-0.16 * waveAmt + Math.sin(t * 1.7) * 0.03);
  b('neck').setAngle(-0.05 * waveAmt);
  b('shF').setAngle(0.10 + Math.sin(t * 2.1) * 0.03);
  b('elF').setAngle(-0.18);

  // Brazo cercano por IK: saludo con oscilación de muñeca
  const waveTarget = [
    845 + Math.sin(t * Math.PI * 3.2) * 78,
    585 + Math.cos(t * Math.PI * 3.2) * 26,
  ];
  const restTarget = [706, 1252]; // mano cerca de la cadera, codo flexionado
  const armTarget = V.lerp(restTarget, waveTarget, easeInOut(waveAmt));
  const armFlex = solveTwoBoneIK(b('shN'), b('elN'), P.wrN, armTarget, -1);

  // Caminata en el sitio por IK: pasos alternados, rodillas flexionan
  const walkPhase = (t - 5.4) * Math.PI * 1.5;
  const stepN = Math.sin(walkPhase), stepF = Math.sin(walkPhase + Math.PI);
  const footTargetN = V.lerp(P.ankN,
    [562 + stepN * 96, 1596 - Math.max(0, Math.cos(walkPhase)) * 96],
    easeInOut(legDemo));
  const footTargetF = V.lerp(P.ankF,
    [484 + stepF * 92, 1596 - Math.max(0, Math.cos(walkPhase + Math.PI)) * 92],
    easeInOut(legDemo));
  const legFlex = solveTwoBoneIK(b('hipN'), b('kneeN'), P.ankN, footTargetN, 1);
  const legFlexF = solveTwoBoneIK(b('hipF'), b('kneeF'), P.ankF, footTargetF, 1);
  // Balanceo de brazo lejano al caminar (la manga lo acompaña)
  b('shF').setAngle(0.10 + Math.sin(t * 2.1) * 0.03 + legDemo * stepN * 0.38);
  b('elF').setAngle(-0.18 - legDemo * 0.25);

  const hop = Math.sin(clamp((t - 3.4) / 1.15, 0, 1) * Math.PI)
    * (t > 3.4 && t < 4.55 ? 1 : 0);
  const spin = Math.sin(clamp((t - 3.4) / 1.15, 0, 1) * Math.PI * 2)
    * (t > 3.4 && t < 4.55 ? 1 : 0);
  b('chest').setAngle(b('chest').angle + spin * 0.34);
  b('head').setAngle(b('head').angle + spin * 0.42);
  b('pelvis').setAngle(spin * 0.12);
  const bobY = Math.sin(t * 2.1) * 4 - hop * 150
    - legDemo * Math.abs(Math.cos(walkPhase)) * 12;
  return { sk, waveAmt, legDemo, walkPhase, stepN, stepF,
    armFlex, legFlex, legFlexF, hop, bobY };
}


// ----- Fase 4: cadenas de física secundaria -----
// Las anclas salen de poseAt(tau); caché por paso fijo (determinista,
// el resultado no depende de la caché, solo ahorra recalcular poses).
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
// Colisores del cuerpo en el mundo: cabeza (círculo) y torso (segmento)
function bodyColliders(tau) {
  const { sk, bobY } = poseCached(tau);
  const at = (id, pt) => {
    const p = sk.get(id).worldTransform().apply(pt);
    return [p[0], p[1] + bobY];
  };
  return [
    { c: at('head', [548, 618]), r: 104 },
    { a: at('chest', [532, 830]), b: at('pelvis', [522, 1110]), r: 96 },
  ];
}
const strand = (n, len, bend) => Array.from({ length: n }, (_, i) => {
  const f = i / (n - 1);
  return [bend * Math.sin(f * Math.PI * 0.7), len * f];
});
function secondaryChains() {
  return {
    peloIzq: new SecondaryChain({
      seqKey: 'demo.peloIzq',
      restOffsets: strand(8, 470, -46), anchorAt: boneAnchor('head', [472, 575]),
      gravity: 2400, damping: 0.982, stiffness: 0.055, colliders: bodyColliders,
    }),
    peloDer: new SecondaryChain({
      seqKey: 'demo.peloDer',
      restOffsets: strand(8, 470, 46), anchorAt: boneAnchor('head', [622, 575]),
      gravity: 2400, damping: 0.982, stiffness: 0.055, colliders: bodyColliders,
    }),
    bufanda: new SecondaryChain({
      seqKey: 'demo.bufanda',
      restOffsets: [[0, 0], [54, 26], [100, 66], [132, 122], [148, 190], [152, 262]],
      anchorAt: boneAnchor('neck', [598, 792]),
      gravity: 2100, damping: 0.978, stiffness: 0.045, colliders: bodyColliders,
    }),
    faldon: freeEdgeChains([452, 525, 598].map((x) => ({
      anchorAt: boneAnchor('pelvis', [x, 1060]),
    })), { seqKeyPrefix: 'demo.faldon' }),
    // Bordes libres de manga corta (issue #10.4): inercia al saludar.
    mangaN: freeEdgeChains([[572, 1000], [614, 986], [656, 972]].map((pt) => ({
      anchorAt: boneAnchor('shN', pt),
      restOffsets: [[0, 0], [12, 38], [24, 76]],
    })), { stiffness: 0.09, seqKeyPrefix: 'demo.mangaN' }),
    mangaF: freeEdgeChains([[404, 1006], [446, 992], [488, 978]].map((pt) => ({
      anchorAt: boneAnchor('shF', pt),
      restOffsets: [[0, 0], [-10, 38], [-20, 76]],
    })), { stiffness: 0.09, seqKeyPrefix: 'demo.mangaF' }),
  };
}

export function frameDrawList(t) {
  const { sk, waveAmt, legDemo, walkPhase, stepN, stepF,
    armFlex, legFlex, legFlexF, hop, bobY } = poseAt(t);
  const meshes = buildMeshes(sk);
  const b = (id) => sk.get(id);
  const shift = (pts) => pts.map((p) => [p[0], p[1] + bobY]);

  const draw = [];
  // ----- Fondo -----
  draw.push({ type: 'poly', pts: [[0, 0], [W, 0], [W, H], [0, H]], fill: [252, 240, 214, 255] });
  draw.push({ type: 'poly', pts: [[0, 1645], [W, 1645], [W, H], [0, H]], fill: [243, 222, 184, 255] });
  draw.push({ type: 'poly', pts: ellipsePts([540, 1662], 330, 42), fill: [224, 202, 166, 255] });

  const armSJoint = len('shN', 'elN') / (len('shN', 'elN') + len('elN', 'wrN'));
  const legSJoint = len('hipN', 'kneeN') / (len('hipN', 'kneeN') + len('kneeN', 'ankN'));

  // ----- Cabello trasero (con balanceo simple) -----
  const headT = b('head').worldTransform();
  const chestT = b('chest').worldTransform();
  const sway = 0;
  const hairBackBind = [
    [452, 560], [448, 760], [462, 980], [500, 1065], [560, 1040],
    [612, 950], [630, 740], [624, 555], [545, 492],
  ];
  const hairBack = hairBackBind.map((p) => {
    const wHead = clamp((900 - p[1]) / 420, 0, 1);
    const a = chestT.apply(p), c = headT.apply(p);
    const m = V.lerp(a, c, wHead);
    return [m[0] + sway * clamp((p[1] - 650) / 420, 0, 1), m[1] + bobY];
  });
  draw.push({ type: 'poly', pts: smoothCurve(hairBack), fill: HAIR });
  const chains = secondaryChains();
  for (const [chain, col] of [[chains.peloIzq, HAIR], [chains.peloDer, HAIR_L]]) {
    const pts = chain.simulate(t);
    draw.push({ type: 'poly', pts: smoothCurve(ribbonPolygon(pts,
      (f) => 74 * (1 - f) + 20 * f)), fill: col });
  }

  // ----- Cuerpo y prendas (Fase 3): lejos -> cerca -----
  const pushMesh = (mesh, flexInfo) => {
    for (const d of skinMesh(mesh, flexInfo)) draw.push({ ...d, pts: shift(d.pts) });
  };
  const overlay = 0;
  const pushGarment = (garment, flexByPart, partIds) => {
    for (const id of partIds) {
      const part = garment.part(id);
      for (const d of garmentDrawList(
        { parts: [part] }, flexByPart, { overlay })) {
        draw.push({ ...d, pts: shift(d.pts) });
      }
    }
  };
  const legFlexInfoN = [{ sJoint: legSJoint, flex: legFlex, innerSign: 1 },
    { sJoint: 0.1, flex: legDemo * stepN * 0.9, innerSign: -1 }];
  const legFlexInfoF = [{ sJoint: legSJoint, flex: legFlexF, innerSign: 1 },
    { sJoint: 0.1, flex: legDemo * stepF * 0.9, innerSign: -1 }];
  const shoulderFlex = clamp(Math.abs(totalAngle(b('shN'))) , 0, 1.6);
  pushMesh(meshes.body.legF, []);
  pushGarment(meshes.pantalones, { piernaF: legFlexInfoF }, ['piernaF']);
  draw.push(...shoe(b('kneeF'), P.ankF, clamp(Math.abs(legFlexF), 0, 1), true, bobY));
  pushMesh(meshes.body.armF, []);
  {
    const part = meshes.camiseta.part('mangaF');
    const g = deformGarmentPart(part, [{ sJoint: 0.18, flex: 0.35 + legDemo * 0.7, innerSign: 1 }], { overlay });
    new FreeEdge({ chains: chains.mangaF, edge: 'end', depth: 0.35, maxOffset: [14, 10] }).apply(part.mesh, g.deformed, t);
    for (const d of g.draw) draw.push({ ...d, pts: shift(d.pts) });
  }
  pushMesh(meshes.body.torso, []);
  // cintura del pantalón bajo el dobladillo de la camiseta
  const pelvisT = b('pelvis').worldTransform();
  draw.push({
    type: 'poly',
    pts: shift([[432, 1100], [616, 1100], [618, 1150], [520, 1170], [430, 1146]]
      .map((p) => pelvisT.apply(p))),
    fill: JEANS_D,
  });
  pushMesh(meshes.body.legN, [{ sJoint: legSJoint, flex: legFlex, innerSign: 1 }]);
  pushGarment(meshes.pantalones, { piernaN: legFlexInfoN }, ['piernaN']);
  draw.push(...shoe(b('kneeN'), P.ankN, clamp(Math.abs(legFlex), 0, 1), false, bobY));
  const torso = meshes.camiseta.part('torso');
  const shirt = deformGarmentPart(torso, [
    { sJoint: 0.88, flex: waveAmt * 0.4, innerSign: -1 },
    { sJoint: 0.16, flex: 0.12 + legDemo * 0.8, innerSign: -1 },
  ], { overlay });
  new FreeEdge({ chains: chains.faldon, edge: 'start', depth: 0.28 }).apply(torso.mesh, shirt.deformed, t);
  for (const d of shirt.draw) draw.push({ ...d, pts: shift(d.pts) });
  // Casquete del hombro: cubre la unión entre torso y manga.
  const shoulderN = b('shN').jointPos();
  draw.push({ type: 'circle', c: [shoulderN[0] - 8, shoulderN[1] + 6 + bobY], r: 40, fill: TEAL });
  pushMesh(meshes.body.armN, [{ sJoint: armSJoint, flex: armFlex, innerSign: -1 }]);
  {
    const part = meshes.camiseta.part('mangaN');
    const g = deformGarmentPart(part, [{ sJoint: 0.2, flex: shoulderFlex, innerSign: -1 }], { overlay });
    new FreeEdge({ chains: chains.mangaN, edge: 'end', depth: 0.35, maxOffset: [14, 10] }).apply(part.mesh, g.deformed, t);
    for (const d of g.draw) draw.push({ ...d, pts: shift(d.pts) });
  }
  // ----- Manos -----
  draw.push(...hand(b('elN'), P.wrN, waveAmt, bobY));
  draw.push(...hand(b('elF'), P.wrF, 0, bobY, true));

  { // bufanda: cadena secundaria con inercia sobre el pecho
    const pts = chains.bufanda.simulate(t);
    const neckP = b('neck').worldTransform().apply([548, 788]);
    draw.push({ type: 'poly', pts: ellipsePts([neckP[0], neckP[1] + bobY], 72, 30),
      fill: [214, 84, 98, 255] });
    draw.push({ type: 'poly', pts: smoothCurve(ribbonPolygon(pts,
      (f) => 42 - 10 * f)), fill: [232, 106, 117, 255] });
    draw.push({ type: 'poly', pts: smoothCurve(ribbonPolygon(pts,
      (f) => 15 - 4 * f)), fill: [244, 160, 140, 255] });
  }

  // ----- Cabeza y cara -----
  const hp = (p) => { const q = headT.apply(p); return [q[0], q[1] + bobY]; };
  const blink = (t % 3.4) > 3.28 ? 0.12 : 1;
  const happy = clamp(waveAmt + hop, 0, 1);
  draw.push({ type: 'poly', pts: ellipsePts(hp([548, 618]), 108, 118), fill: SKIN });
  // cabello frontal con flequillo lateral
  const hairFront = [
    [452, 640], [448, 540], [500, 478], [585, 472], [642, 528],
    [648, 640], [622, 700], [628, 590], [596, 540], [520, 522],
    [472, 560], [466, 700],
  ].map(hp);
  draw.push({ type: 'poly', pts: smoothCurve(hairFront), fill: HAIR });
  draw.push({
    type: 'poly',
    pts: smoothCurve([[486, 512], [560, 486], [624, 530], [560, 512], [500, 532]].map(hp)),
    fill: HAIR_L,
  });
  // oreja y arete
  draw.push({ type: 'poly', pts: ellipsePts(hp([462, 648]), 17, 24), fill: SKIN_SH });
  draw.push({ type: 'circle', c: hp([462, 682]), r: 9, fill: [232, 184, 75, 255] });
  // ojos, cejas, nariz, boca, rubor
  for (const ex of [522, 592]) {
    draw.push({ type: 'poly', pts: ellipsePts(hp([ex, 632]), 15, 19 * blink), fill: [52, 36, 30, 255] });
    if (blink > 0.5) draw.push({ type: 'circle', c: hp([ex + 5, 625]), r: 5, fill: WHITE });
    draw.push({
      type: 'line', pts: [hp([ex - 20, 598 - happy * 4]), hp([ex + 20, 594 - happy * 6])],
      stroke: [76, 45, 33, 255], width: 8,
    });
  }
  draw.push({ type: 'line', pts: [hp([562, 648]), hp([556, 672])], stroke: SKIN_SH, width: 7 });
  const mouthOpen = happy * 16;
  draw.push({
    type: 'poly',
    pts: smoothCurve([[528, 692], [556, 706 + mouthOpen], [590, 690], [558, 700]].map(hp)),
    fill: [176, 84, 84, 255],
  });
  draw.push({ type: 'poly', pts: ellipsePts(hp([496, 678]), 22, 13), fill: [244, 160, 140, 110] });
  draw.push({ type: 'poly', pts: ellipsePts(hp([622, 674]), 20, 12), fill: [244, 160, 140, 110] });

  // ----- Corazones al final -----
  if (t > 10.0) {
    const a = clamp((t - 10.0) / 0.5, 0, 1);
    for (let i = 0; i < 3; i++) {
      const hx = 790 + i * 74, hy = 430 - ((t * 46 + i * 37) % 130);
      draw.push({ type: 'poly', pts: heart([hx, hy], 26), fill: [232, 106, 117, 220 * a] });
    }
  }

  // ----- Esqueleto visible (Fase 1) -----
  const skelAlpha = 0;
  if (skelAlpha > 0.02) {
    const joints = ['pelvis', 'spine', 'chest', 'neck', 'head', 'shN', 'elN',
      'shF', 'elF', 'hipN', 'kneeN', 'hipF', 'kneeF'];
    const jp = {};
    for (const id of joints) { const p = b(id).jointPos(); jp[id] = [p[0], p[1] + bobY]; }
    jp.wrN = shift([b('elN').worldTransform().apply(P.wrN)])[0];
    jp.wrF = shift([b('elF').worldTransform().apply(P.wrF)])[0];
    jp.ankN = shift([b('kneeN').worldTransform().apply(P.ankN)])[0];
    jp.ankF = shift([b('kneeF').worldTransform().apply(P.ankF)])[0];
    const links = [['pelvis', 'spine'], ['spine', 'chest'], ['chest', 'neck'],
      ['neck', 'head'], ['chest', 'shN'], ['shN', 'elN'], ['elN', 'wrN'],
      ['chest', 'shF'], ['shF', 'elF'], ['elF', 'wrF'],
      ['pelvis', 'hipN'], ['hipN', 'kneeN'], ['kneeN', 'ankN'],
      ['pelvis', 'hipF'], ['hipF', 'kneeF'], ['kneeF', 'ankF']];
    for (const [a, c] of links) {
      draw.push({ type: 'line', pts: [jp[a], jp[c]], stroke: [38, 90, 140, 235 * skelAlpha], width: 9 });
    }
    for (const id of Object.keys(jp)) {
      draw.push({ type: 'circle', c: jp[id], r: 15, fill: [255, 255, 255, 240 * skelAlpha], stroke: [38, 90, 140, 255 * skelAlpha], width: 6 });
    }
  }

  // ----- Textos -----
  draw.push({ type: 'text', x: W / 2, y: 118, str: 'Motor 2D articulado', size: 54, fill: [43, 58, 74, 255], align: 'center', bold: true });
  draw.push({ type: 'text', x: W / 2, y: 172, str: 'Fase 4 · Física secundaria', size: 34, fill: [110, 96, 78, 255], align: 'center' });
  const labels = [
    { from: 0, to: 3.3, title: 'Cabello, bufanda y faldón', sub: 'reaccionan con retraso al saludar' },
    { from: 3.3, to: 5.3, title: 'Salto con giro', sub: 'inercia y gravedad, paso fijo' },
    { from: 5.3, to: 9.4, title: 'Caminata', sub: 'faldón y cabello se balancean' },
    { from: 9.4, to: 12.01, title: 'Se asienta', sub: 'amortiguación sin oscilación infinita' },
  ];
  for (const L of labels) {
    const a = clamp(smoothstep(L.from, L.from + 0.4, t) * (1 - smoothstep(L.to - 0.4, L.to, t)) + (L.from === 0 ? (1 - smoothstep(L.to - 0.4, L.to, t)) : 0), 0, 1);
    if (a < 0.02) continue;
    draw.push({ type: 'poly', pts: roundedRect(90, 1732, W - 180, 128, 34), fill: [43, 58, 74, 232 * a] });
    draw.push({ type: 'text', x: W / 2, y: 1792, str: L.title, size: 44, fill: [247, 243, 234, 255 * a], align: 'center', bold: true });
    draw.push({ type: 'text', x: W / 2, y: 1840, str: L.sub, size: 31, fill: [205, 216, 226, 255 * a], align: 'center' });
  }
  return draw;
}

function roundedRect(x, y, w, h, r) {
  const pts = [];
  for (const [cx, cy, a0] of [[x + w - r, y + r, -90], [x + w - r, y + h - r, 0], [x + r, y + h - r, 90], [x + r, y + r, 180]]) {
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
function hand(forearmBone, wristBind, waveAmt, bobY, far = false) {
  const t = forearmBone.worldTransform();
  const wrist = t.apply(wristBind);
  const angF = totalAngle(forearmBone) + Math.atan2(
    wristBind[1] - forearmBone.bindPos[1], wristBind[0] - forearmBone.bindPos[0]);
  const dir = [Math.cos(angF), Math.sin(angF)];
  const palm = V.add(wrist, V.mul(dir, 24));
  const col = far ? SKIN_SH : SKIN;
  const out = [{ type: 'poly', pts: ellipsePts([palm[0], palm[1] + bobY], 30, 36, angF), fill: col }];
  // Dedos: abanico al saludar, recogidos en reposo
  const spread = 0.25 + waveAmt * 0.55;
  for (let i = -2; i <= 2; i++) {
    const a = angF + i * spread * 0.42;
    const base = V.add(palm, V.rot([22, i * 11], angF));
    const tip = V.add(base, [Math.cos(a) * (44 - Math.abs(i) * 6), Math.sin(a) * (44 - Math.abs(i) * 6)]);
    out.push({
      type: 'line',
      pts: [[base[0], base[1] + bobY], [tip[0], tip[1] + bobY]],
      stroke: col, width: 17,
    });
  }
  return out;
}
function shoe(shinBone, ankleBind, flexAmt, far, bobY) {
  const t = shinBone.worldTransform();
  const ankle = t.apply(ankleBind);
  const shinAng = totalAngle(shinBone) + Math.atan2(
    ankleBind[1] - shinBone.bindPos[1], ankleBind[0] - shinBone.bindPos[0]);
  // El pie busca el suelo: orientación casi horizontal, punta flexiona
  const footAng = clamp((shinAng - Math.PI / 2) * 0.35, -0.5, 0.65);
  const local = [
    [-38, -16], [30, -20], [78, -8 - flexAmt * 16], [96, 8 - flexAmt * 20],
    [92, 24], [-40, 24], [-48, 6],
  ];
  const pts = local.map((p) => {
    const q = V.add(ankle, V.rot(p, footAng));
    return [q[0], q[1] + bobY];
  });
  const sole = [[-46, 24], [92, 24], [90, 38], [-44, 38]].map((p) => {
    const q = V.add(ankle, V.rot(p, footAng));
    return [q[0], q[1] + bobY];
  });
  return [
    { type: 'poly', pts: smoothCurve(pts), fill: far ? shade(WHITE, 0.86) : WHITE },
    { type: 'poly', pts: sole, fill: far ? shade(TEAL, 0.8) : TEAL },
  ];
}
