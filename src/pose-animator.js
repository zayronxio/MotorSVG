// Ideas replicables de Pose Animator (TensorFlow, 2020) adaptadas a
// este motor SIN retroceder a Linear Blend Skinning: la deformación
// sigue siendo Dual Quaternion (engine.js dqBlend), que conserva
// volumen mejor que el LBS de Pose Animator.
//
// Incorporado aquí como utilidades puras y deterministas:
// 1. Pesos automáticos por distancia inversa al hueso, normalizados.
// 2. Deformación de curvas Bézier cúbicas con pesos separados para
//    punto ancla y manejadores, conservando colinealidad si en reposo
//    manejador y anclas están alineados.
// 3. Esqueleto embebido en SVG: grupo `skeleton` con anclas nombradas.
// 4. Suavizado por confianza y ocultamiento por baja confianza
//    (preparado para mocap; sin mocap no se usa en la demo).
// 5. Entrada opcional de keypoints tipo PoseNet/FaceMesh como fuente
//    de objetivos de pose (mapeo puro, sin modelo ni red).
// Pendiente/propuesto: rig facial denso tipo FaceMesh reducido; hoy
// el rostro se anima con parámetros (ojos, cejas, boca) en la chica.
import { V, clamp, dqBlend } from './engine.js';

function distToSegment(p, a, b) {
  const ab = V.sub(b, a);
  const f = clamp(V.dot(V.sub(p, a), ab) / (V.dot(ab, ab) || 1), 0, 1);
  return V.len(V.sub(p, V.add(a, V.mul(ab, f))));
}

// 1) Pesos automáticos: bones = [{bone, from, to}] en reposo.
// Devuelve [{bone, weight}] normalizado a 1, máximo maxBones huesos.
export function inverseDistanceWeights(point, bones,
  { power = 2, epsilon = 8, maxBones = 3 } = {}) {
  const scored = bones.map(({ bone, from, to }) => ({
    bone,
    w: 1 / Math.pow(distToSegment(point, from, to) + epsilon, power),
  })).sort((a, b) => b.w - a.w).slice(0, maxBones);
  const total = scored.reduce((a, s) => a + s.w, 0) || 1;
  return scored.map(({ bone, w }) => ({ bone, weight: w / total }));
}

function deformPoint(point, weights) {
  const items = weights.map(({ bone, weight }) => ({
    transform: bone.worldTransform(), weight,
  }));
  const blended = items.length === 1 ? items[0].transform : dqBlend(items);
  return blended.apply(point);
}

// 2) Bézier cúbica: segmento {p0,c0,c1,p1, weights:{p0,c0,c1,p1}}.
// Cada punto/manejador lleva sus propios pesos. Si en reposo un
// manejador es colineal con sus anclas, tras deformar se proyecta
// sobre la recta de las anclas deformadas conservando la razón, para
// no introducir quiebres donde el trazo era suave.
export function deformBezierSegment(seg) {
  const out = {
    p0: deformPoint(seg.p0, seg.weights.p0),
    c0: deformPoint(seg.c0, seg.weights.c0),
    c1: deformPoint(seg.c1, seg.weights.c1),
    p1: deformPoint(seg.p1, seg.weights.p1),
  };
  const collinear = (a, h, b) => {
    const ab = V.sub(b, a), ah = V.sub(h, a);
    return Math.abs(V.cross(V.norm(ab), V.norm(ah))) < 1e-6;
  };
  const project = (a, h, b, ha, hb) => {
    // Razón del manejador en reposo sobre el eje ancla-ancla
    const axis = V.sub(hb, ha);
    const ratio = V.dot(V.sub(h, ha), axis) / (V.dot(axis, axis) || 1);
    return V.add(a, V.mul(V.sub(b, a), ratio));
  };
  if (collinear(seg.p0, seg.c0, seg.p1)) {
    out.c0 = project(out.p0, seg.c0, out.p1, seg.p0, seg.p1);
  }
  if (collinear(seg.p0, seg.c1, seg.p1)) {
    out.c1 = project(out.p0, seg.c1, out.p1, seg.p0, seg.p1);
  }
  return out;
}
export const bezierToSvgPath = (segs) => segs.map((s, i) =>
  `${i === 0 ? `M ${s.p0[0].toFixed(1)} ${s.p0[1].toFixed(1)} ` : ''}`
  + `C ${s.c0[0].toFixed(1)} ${s.c0[1].toFixed(1)}, `
  + `${s.c1[0].toFixed(1)} ${s.c1[1].toFixed(1)}, `
  + `${s.p1[0].toFixed(1)} ${s.p1[1].toFixed(1)}`).join(' ');

// 3) Esqueleto embebido en el SVG, como en Pose Animator: grupo con
// id "skeleton" y un círculo nombrado por articulación (pose inicial).
export function skeletonSvgGroup(joints) {
  const circles = Object.entries(joints).map(([name, [x, y]]) =>
    `  <circle id="${name}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6"/>`);
  return `<g id="skeleton" fill="none" stroke="red">\n${circles.join('\n')}\n</g>`;
}

// 4) Suavizado por confianza (determinista si la entrada lo es):
// keypoint con confianza baja se mueve poco y puede ocultarse.
export function smoothKeypoint(prev, current, confidence, alpha = 0.6) {
  const k = clamp(alpha * clamp(confidence, 0, 1), 0, 1);
  return V.lerp(prev, current, k);
}
export const keypointVisible = (confidence, threshold = 0.3) =>
  confidence >= threshold;

// 5) Keypoints tipo PoseNet -> objetivos de pose del motor.
// keypoints: {leftWrist:{x,y,score}, rightWrist:..., leftAnkle:...}
// Devuelve solo los objetivos con confianza suficiente; el resto lo
// resuelve la animación por código (mezcla mocap + procedural).
export function poseNetTargets(keypoints, { threshold = 0.3 } = {}) {
  const map = {
    munecaIzq: 'leftWrist', munecaDer: 'rightWrist',
    tobilloIzq: 'leftAnkle', tobilloDer: 'rightAnkle',
    codoIzq: 'leftElbow', codoDer: 'rightElbow',
    rodillaIzq: 'leftKnee', rodillaDer: 'rightKnee',
  };
  const out = {};
  for (const [ours, theirs] of Object.entries(map)) {
    const kp = keypoints[theirs];
    if (kp && keypointVisible(kp.score ?? 1, threshold)) {
      out[ours] = [kp.x, kp.y];
    }
  }
  return out;
}
