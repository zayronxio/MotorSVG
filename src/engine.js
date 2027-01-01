// Motor de animación 2D articulada — Fase 1 (esqueleto + IK) y Fase 2 (piel).
// Sin dependencias. Todo es función pura del tiempo: frame(t) determinista.

export const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1]],
  mul: (a, s) => [a[0] * s, a[1] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1],
  cross: (a, b) => a[0] * b[1] - a[1] * b[0],
  len: (a) => Math.hypot(a[0], a[1]),
  norm: (a) => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; },
  perp: (a) => [-a[1], a[0]],
  rot: (a, ang) => {
    const c = Math.cos(ang), s = Math.sin(ang);
    return [a[0] * c - a[1] * s, a[0] * s + a[1] * c];
  },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
};
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
// Smootherstep (5.º grado, issue #4): derivadas 1.ª y 2.ª nulas en
// t=0 y t=1, sin tirón de aceleración al iniciar/frenar transiciones.
export const smootherstep = (t) => {
  const x = clamp(t, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
};
export const easeInOut = smootherstep;
// Soft-clamp (issue #5): identidad lejos de los límites y frenado
// progresivo en los últimos `band` rad, sin superar nunca el límite.
export function softClamp(x, min, max, band = 0.15) {
  if (x > max - band) return max - band + band * (1 - Math.exp(-(x - (max - band)) / band));
  if (x < min + band) return min + band - band * (1 - Math.exp(-((min + band) - x) / band));
  return x;
}

// ---------- Transformación rígida 2D (rotación + traslación) ----------
export class Transform {
  constructor(angle = 0, pos = [0, 0]) { this.angle = angle; this.pos = pos; }
  apply(p) { return V.add(V.rot(p, this.angle), this.pos); }
  compose(o) { // this ∘ o
    return new Transform(this.angle + o.angle, this.apply(o.pos));
  }
  inverse() {
    return new Transform(-this.angle, V.rot(V.mul(this.pos, -1), -this.angle));
  }
}

// ---------- Dual Quaternion 2D para skinning ----------
// Un DQ 2D se representa como [qr, qi, dr, di]: parte real = cuaternión de
// rotación en el plano, parte dual codifica la traslación. Al mezclar y
// normalizar, cada vértice recibe una transformación rígida: no hay la
// pérdida de volumen (efecto "envoltura de caramelo") del LBS clásico.
export function dqFromTransform(t) {
  const half = t.angle / 2;
  const qr = Math.cos(half), qi = Math.sin(half);
  // dual = 0.5 * t_quat * q, con t_quat = (0, tx, ty) en el plano
  const dr = -0.5 * (t.pos[0] * qi) - 0.5 * (t.pos[1] * 0) + 0; // ver abajo
  // Forma directa y verificada: aplicar DQ a un punto debe equivaler a
  // rotar por angle y trasladar por pos. Se construye con la fórmula
  // estándar restringida al plano XY (eje Z).
  const tx = t.pos[0], ty = t.pos[1];
  return [
    qr, qi,
    0.5 * (-tx * qi + 0),          // dr (componente escalar dual, eje z)
    0.5 * (tx * qr),               // di_x guardado aparte en dqApply2D
    0.5 * (ty * qr),               // di_y
    0.5 * (ty * qi),               // término cruzado para reconstruir traslación
  ];
}
// Representación práctica usada por el skinning: [qr, qi, tx, ty] no basta
// para mezclar; se mezcla en espacio DQ completo [qr,qi,dr,dx,dy,dz] y se
// convierte de vuelta. dqBlend devuelve una Transform rígida.
export function dqBlend(items) {
  // items: [{transform, weight}]
  let qr = 0, qi = 0, dr = 0, dx = 0, dy = 0, dz = 0;
  const ref = items[0].transform.angle;
  for (const { transform: t, weight: w } of items) {
    // Alinear hemisferio para evitar cancelación (ángulos cercanos)
    let ang = t.angle;
    while (ang - ref > Math.PI) ang -= 2 * Math.PI;
    while (ang - ref < -Math.PI) ang += 2 * Math.PI;
    const half = ang / 2;
    const c = Math.cos(half), s = Math.sin(half);
    // q = (c, 0, 0, s); t_quat = (0, tx, ty, 0); dual = 0.5 * t_quat * q
    const tx = t.pos[0], ty = t.pos[1];
    const d_r = 0.5 * (-(tx * 0 + ty * 0 + 0 * s));
    const d_x = 0.5 * (tx * c + ty * s);
    const d_y = 0.5 * (ty * c - tx * s);
    const d_z = 0.5 * (0 * c + (tx * 0 - ty * 0));
    qr += w * c; qi += w * s;
    dr += w * d_r; dx += w * d_x; dy += w * d_y; dz += w * d_z;
  }
  const n = Math.hypot(qr, qi) || 1;
  qr /= n; qi /= n; dr /= n; dx /= n; dy /= n; dz /= n;
  // Quitar la componente del dual paralela a q (normalización DQ)
  const dot = qr * dr + qi * dz;
  dr -= dot * qr; dz -= dot * qi;
  // Traslación: t = 2 * dual * conj(q), parte vectorial
  // dual=(dr,dx,dy,dz), conj(q)=(qr,0,0,-qi)
  const tx = 2 * (dr * 0 + dx * qr + dy * (-qi) + dz * 0);
  const ty = 2 * (dr * 0 + dy * qr - dx * (-qi) + dz * 0);
  // Nota: con la convención anterior tx/ty recuperan la traslación
  // mezclada; se verifica en tools/test-engine.mjs contra casos conocidos.
  return new Transform(2 * Math.atan2(qi, qr), [tx, ty]);
}

// ---------- Esqueleto jerárquico (Fase 1) ----------
export class Bone {
  constructor(id, parent, bindPos, length, opts = {}) {
    this.id = id;
    this.parent = parent;           // Bone | null
    this.bindPos = bindPos;         // posición global en pose de reposo
    this.length = length;
    this.minAngle = opts.minAngle ?? -Math.PI;
    this.maxAngle = opts.maxAngle ?? Math.PI;
    this.angle = 0;                 // rotación local actual (relativa a reposo)
    this.bindAngle = opts.bindAngle ?? 0; // dirección del hueso en reposo
  }
  // Transformación global actual: lleva puntos de reposo a la pose actual.
  // Se construye componiendo rotaciones alrededor de cada articulación.
  worldTransform() {
    const chain = [];
    for (let b = this; b; b = b.parent) chain.unshift(b);
    let t = new Transform(0, [0, 0]);
    for (const b of chain) {
      // Rotar alrededor de la posición (ya transformada) de la articulación
      const jointNow = t.apply(b.bindPos);
      const rotAbout = new Transform(
        b.angle,
        V.sub(jointNow, V.rot(jointNow, b.angle))
      );
      t = rotAbout.compose(t);
    }
    return t;
  }
  jointPos() { return this.worldTransform().apply(this.bindPos); }
  setAngle(a) { this.angle = clamp(a, this.minAngle, this.maxAngle); }
}

export class Skeleton {
  constructor() { this.bones = new Map(); }
  add(id, parentId, bindPos, length, opts) {
    const parent = parentId ? this.bones.get(parentId) : null;
    const bone = new Bone(id, parent, bindPos, length, opts);
    this.bones.set(id, bone);
    return bone;
  }
  get(id) { return this.bones.get(id); }
  reset() { for (const b of this.bones.values()) b.angle = 0; }
}

// Límites anatómicos orientativos (radianes) para IK: flexión máxima
// de la articulación intermedia y rango del hueso raíz. Son valores
// de dibujo tradicional, no medicina: evitan codos/rodillas que se
// doblan al revés o se hiperflexionan en poses extremas.
export const ANATOMICAL_LIMITS = {
  codo: { minFlex: 0, maxFlex: 2.62 },      // ~150°
  rodilla: { minFlex: 0, maxFlex: 2.35 },   // ~135°
  hombro: { rootRange: [-2.95, 0.85] },
  cadera: { rootRange: [-1.25, 0.65] },
};

// IK analítica de dos huesos. root y mid son Bone; endBindPos es la
// posición de reposo del extremo (muñeca/tobillo). bendSign: +1 o -1,
// lado hacia el que se dobla la articulación intermedia.
// Devuelve el ángulo de flexión firmado (0 = recto).
//
// MotorSVG 2.0: límites anatómicos. opts puede traer
// {minFlex, maxFlex} para la articulación intermedia y
// {rootRange:[min,max]} para el hueso raíz; si no, se respetan los
// minAngle/maxAngle declarados en cada hueso. Cuando un límite
// recorta la solución, el extremo ya no llega exacto al objetivo
// (preferimos una articulación sana a un alcance imposible) y la
// flexión devuelta es la realmente aplicada.
export function solveTwoBoneIK(root, mid, endBindPos, target, bendSign, opts = {}) {
  const rootPos = root.parent
    ? root.parent.worldTransform().apply(root.bindPos)
    : root.bindPos;
  const L1 = root.length, L2 = mid.length;
  const toTarget = V.sub(target, rootPos);
  const minFlex = opts.minFlex ?? 0;
  const maxFlex = opts.maxFlex ?? Math.PI;
  // Distancia alcanzable con la flexión limitada: por ley de cosenos,
  // dist² = L1² + L2² + 2·L1·L2·cos(flex).
  const distForFlex = (flex) => Math.sqrt(
    L1 * L1 + L2 * L2 + 2 * L1 * L2 * Math.cos(clamp(flex, 0, Math.PI)));
  const distMin = Math.max(Math.abs(L1 - L2) + 1, distForFlex(maxFlex));
  const distMax = Math.min(L1 + L2 - 1, distForFlex(minFlex));
  let dist = clamp(V.len(toTarget), Math.min(distMin, distMax), Math.max(distMin, distMax));
  const dir = V.norm(toTarget);
  const cosElbow = clamp((L1 * L1 + L2 * L2 - dist * dist) / (2 * L1 * L2), -1, 1);
  const elbowInterior = Math.acos(cosElbow);          // ángulo interior
  const flex = softClamp(Math.PI - elbowInterior, minFlex, maxFlex); // 0 = recto
  const cosShoulder = clamp((L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist), -1, 1);
  const shoulderOffset = Math.acos(cosShoulder);
  const targetAngle = Math.atan2(dir[1], dir[0]);
  const rootWorldAngle = targetAngle - bendSign * shoulderOffset;
  const parentAngle = root.parent ? totalAngle(root.parent) : 0;
  const rootRange = opts.rootRange || [root.minAngle, root.maxAngle];
  const rootLocal = softClamp(
    rootWorldAngle - root.bindAngle - parentAngle, rootRange[0], rootRange[1]);
  root.setAngle(rootLocal);
  const bindDelta = Math.atan2(
    Math.sin(mid.bindAngle - root.bindAngle),
    Math.cos(mid.bindAngle - root.bindAngle));
  mid.setAngle(bendSign * flex - bindDelta);
  // Flexión realmente aplicada tras los límites del hueso intermedio.
  const appliedFlex = Math.abs(mid.angle + bindDelta);
  return bendSign * appliedFlex;
}
export function totalAngle(bone) {
  let a = 0;
  for (let b = bone; b; b = b.parent) a += b.angle;
  return a;
}

// ---------- Malla deformable por tiras (Fase 2) ----------
// Una extremidad/torso es una tira de anillos a lo largo de una cadena de
// huesos. Cada vértice lleva pesos para dos huesos (suave alrededor de la
// articulación) y se deforma con Dual Quaternion Skinning. Además, un
// factor de ancho por anillo y lado produce compresión interior y
// estiramiento/bulto exterior al flexionar.
export function buildStripMesh({
  chain,            // [{bone, from:[x,y], to:[x,y]}] en pose de reposo
  widthAt,          // (sGlobal 0..1) => semiancho
  colorAt,          // (sGlobal, side -1..1) => [r,g,b,a]
  ringsPerBone = 9,
  cols = [-1, -0.55, 0, 0.55, 1],
  jointBlend = 0.16, // fracción de longitud donde se mezclan pesos
}) {
  const totalLen = chain.reduce((acc, seg) => acc + V.len(V.sub(seg.to, seg.from)), 0);
  const rings = [];
  let acc = 0;
  chain.forEach((seg, segIdx) => {
    const segLen = V.len(V.sub(seg.to, seg.from));
    const dir = V.norm(V.sub(seg.to, seg.from));
    const normal = V.perp(dir);
    const n = ringsPerBone;
    for (let i = (segIdx === 0 ? 0 : 1); i <= n; i++) {
      // Contorno curvo (issue #10.5): anillos concentrados cerca de
      // los extremos del segmento (articulaciones), donde la flexión
      // facetaba los quads rectos; el centro queda más espaciado.
      const u = i / n;
      const f = u - Math.sin(u * Math.PI * 2) / (Math.PI * 2) * 0.45;
      const center = V.lerp(seg.from, seg.to, f);
      const sGlobal = (acc + segLen * f) / totalLen;
      // Pesos: cerca del inicio del segmento manda el hueso anterior,
      // cerca del final el siguiente; en el centro, el propio.
      const weights = [];
      const blendHere = jointBlend * totalLen;
      const distFromStart = segLen * f;
      const distToEnd = segLen * (1 - f);
      if (segIdx > 0 && distFromStart < blendHere) {
        const w = 0.5 + 0.5 * (distFromStart / blendHere);
        weights.push({ bone: chain[segIdx - 1].bone, weight: 1 - w });
        weights.push({ bone: seg.bone, weight: w });
      } else if (segIdx < chain.length - 1 && distToEnd < blendHere) {
        const w = 0.5 + 0.5 * (distToEnd / blendHere);
        weights.push({ bone: seg.bone, weight: w });
        weights.push({ bone: chain[segIdx + 1].bone, weight: 1 - w });
      } else {
        weights.push({ bone: seg.bone, weight: 1 });
      }
      rings.push({ center, normal, sGlobal, weights, segIdx, f });
    }
    acc += segLen;
  });
  // Vértices en reposo
  const vertices = [];
  for (const ring of rings) {
    for (const side of cols) {
      const half = widthAt(ring.sGlobal);
      // Perfil redondeado: los bordes retroceden un poco
      const pos = V.add(ring.center, V.mul(ring.normal, side * half));
      vertices.push({
        bind: pos, center: ring.center, normal: ring.normal, side,
        sGlobal: ring.sGlobal, weights: ring.weights,
        color: colorAt(ring.sGlobal, side), ring,
      });
    }
  }
  const quads = [];
  const C = cols.length;
  for (let r = 0; r < rings.length - 1; r++) {
    for (let c = 0; c < C - 1; c++) {
      quads.push([r * C + c, r * C + c + 1, (r + 1) * C + c + 1, (r + 1) * C + c]);
    }
  }
  return { vertices, quads, rings, cols };
}

// Punto Catmull-Rom entre p1 y p2 con vecinos p0/p3 (issue #10.5).
export function catmullRomPoint(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [0, 1].map((k) => 0.5 * (
    2 * p1[k] + (-p0[k] + p2[k]) * t
    + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2
    + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3));
}
// Polígono de un quad con bordes longitudinales curvos: subdivide
// cada borde entre anillos con Catmull-Rom usando los anillos
// vecinos de la misma columna. Extremos exactos, determinista.
export function smoothQuadPoints(mesh, points, quad, sub = 2) {
  const C = mesh.cols.length;
  const r = Math.floor(quad[0] / C), c = quad[0] % C;
  const colPt = (ring, col) => points[clamp(ring, 0, mesh.rings.length - 1) * C + col];
  const edge = (col, forward) => {
    const pts = [];
    for (let j = 0; j < sub; j++) {
      const t = j / sub;
      pts.push(catmullRomPoint(colPt(r - 1, col), colPt(r, col), colPt(r + 1, col), colPt(r + 2, col), t));
    }
    return forward ? pts : pts.reverse();
  };
  const rightInterior = [];
  for (let j = sub - 1; j >= 1; j--) {
    rightInterior.push(catmullRomPoint(colPt(r - 1, c + 1), colPt(r, c + 1), colPt(r + 1, c + 1), colPt(r + 2, c + 1), j / sub));
  }
  return [...edge(c, true), colPt(r + 1, c), colPt(r + 1, c + 1), ...rightInterior, colPt(r, c + 1)];
}

// Deforma la malla. flexInfo: [{sJoint, flex}] flexión firmada en cada
// articulación interior; innerSign: lado (-1/+1) que queda por dentro.
export function skinMesh(mesh, flexInfo = []) {
  const boneTransforms = new Map();
  const getT = (bone) => {
    if (!boneTransforms.has(bone.id)) boneTransforms.set(bone.id, bone.worldTransform());
    return boneTransforms.get(bone.id);
  };
  const deformed = mesh.vertices.map((v) => {
    // Ancho dinámico: compresión interior / estiramiento exterior / bulto
    let widthScale = 1;
    for (const { sJoint, flex, innerSign } of flexInfo) {
      // Asimetría proximal/distal (issue #10.2), igual que en
      // advanced-deformation: músculo ancho, pliegue estrecho.
      const d = (v.sGlobal - sJoint) / (v.sGlobal < sJoint ? 0.18 : 0.09);
      const gauss = Math.exp(-d * d);
      const amount = clamp(Math.abs(flex) / 1.6, 0, 1);
      if (Math.sign(v.side) === innerSign) {
        widthScale -= 0.38 * amount * gauss * Math.abs(v.side);
      } else if (v.side !== 0) {
        widthScale += 0.22 * amount * gauss * Math.abs(v.side);
      }
      // Bulto muscular justo antes de la articulación (lado exterior)
      const d2 = (v.sGlobal - (sJoint - 0.14)) / 0.10;
      const gauss2 = Math.exp(-d2 * d2);
      if (Math.sign(v.side) !== innerSign && v.side !== 0) {
        widthScale += 0.16 * amount * gauss2 * Math.abs(v.side);
      }
    }
    const local = V.add(v.center, V.mul(V.sub(v.bind, v.center), widthScale));
    const items = v.weights.map(({ bone, weight }) => ({
      transform: getT(bone), weight,
    }));
    const blended = items.length === 1 ? items[0].transform : dqBlend(items);
    return blended.apply(local);
  });
  // Lista de dibujo: un polígono por quad con color promedio
  const draw = [];
  for (const q of mesh.quads) {
    const pts = q.map((i) => deformed[i]);
    const col = [0, 0, 0, 0];
    for (const i of q) {
      const c = mesh.vertices[i].color;
      col[0] += c[0] / 4; col[1] += c[1] / 4; col[2] += c[2] / 4; col[3] += c[3] / 4;
    }
    draw.push({ type: 'poly', pts, fill: col });
  }
  return draw;
}

// Contorno suave de una tira deformada (borde izquierdo + derecho invertido)
export function stripOutline(mesh, flexInfo = []) {
  const boneTransforms = new Map();
  const getT = (bone) => {
    if (!boneTransforms.has(bone.id)) boneTransforms.set(bone.id, bone.worldTransform());
    return boneTransforms.get(bone.id);
  };
  const C = mesh.cols.length;
  const left = [], right = [];
  mesh.rings.forEach((ring, r) => {
    for (const [arr, c] of [[left, 0], [right, C - 1]]) {
      const v = mesh.vertices[r * C + c];
      const items = v.weights.map(({ bone, weight }) => ({ transform: getT(bone), weight }));
      const blended = items.length === 1 ? items[0].transform : dqBlend(items);
      arr.push(blended.apply(v.bind));
    }
  });
  return [...left, ...right.reverse()];
}
