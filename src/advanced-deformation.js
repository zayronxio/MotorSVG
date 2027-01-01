// MotorSVG 2.0 — Fase 1: piel inteligente y correctivos anatómicos.
//
// Sobre el Dual Quaternion Skinning de engine.js (que ya conserva el
// volumen local mejor que el LBS clásico), este módulo añade:
//   1. Pesos de influencia editables por vértice (setVertexWeights,
//      paintWeights) con normalización garantizada.
//   2. Suavizado de pesos entre vértices vecinos (smoothWeights),
//      respetando zonas rígidas/blandas por vértice (rigidity 0..1).
//   3. Correctivos de deformación por articulación (codo, hombro,
//      rodilla, cadera) activados por el ángulo de flexión, con
//      compresión interior y estiramiento exterior INDEPENDIENTES,
//      bulto muscular, pliegue (crease) y recogido longitudinal.
//   4. Conservación de volumen de la tira: tras deformar, el ancho
//      lateral se compensa para acercar el área a la de reposo sin
//      mover la línea central (las articulaciones no se desplazan).
//   5. Prevención de pliegues/cruces: el ancho nunca colapsa a cero
//      ni cambia de signo, y cada anillo mantiene el orden lateral de
//      sus vértices tras la deformación.
//
// Todo es función pura de la malla y la pose: determinista.
import { V, clamp, smoothstep, dqBlend, smoothQuadPoints } from './engine.js';

// ---------- Pesos editables ----------
export function normalizeWeights(weights) {
  const clean = weights
    .filter((w) => w && w.bone && Number.isFinite(w.weight) && w.weight > 0)
    .map((w) => ({ bone: w.bone, weight: w.weight }));
  if (!clean.length) throw new Error('normalizeWeights: sin pesos válidos');
  const sum = clean.reduce((a, w) => a + w.weight, 0);
  for (const w of clean) w.weight /= sum;
  // Fusionar duplicados del mismo hueso.
  const byBone = new Map();
  for (const w of clean) {
    byBone.set(w.bone, (byBone.get(w.bone) || 0) + w.weight);
  }
  return [...byBone.entries()]
    .map(([bone, weight]) => ({ bone, weight }))
    .sort((a, b) => b.weight - a.weight);
}

export function setVertexWeights(vertex, weights) {
  vertex.weights = normalizeWeights(weights);
  return vertex;
}

// Pincel de pesos: mezcla el hueso dado en los vértices dentro del
// radio (en espacio de reposo), con caída suave. strength 0..1 es la
// fracción máxima que el pincel puede tomar en el centro.
export function paintWeights(mesh, { center, radius, bone, strength = 0.8 }) {
  let touched = 0;
  for (const v of mesh.vertices) {
    const d = V.len(V.sub(v.bind, center));
    if (d >= radius) continue;
    const fall = 1 - smoothstep(0, radius, d);
    const take = clamp(strength, 0, 1) * fall * (1 - (v.rigidity || 0));
    if (take <= 0.001) continue;
    const rest = v.weights.map((w) => ({ bone: w.bone, weight: w.weight * (1 - take) }));
    rest.push({ bone, weight: take });
    v.weights = normalizeWeights(rest);
    touched++;
  }
  return touched;
}

// Zonas rígidas/blandas: rigidity 1 = el vértice no acepta suavizado
// ni pincel (p. ej. pecho, cráneo); 0 = blando (axila, pliegue).
export function assignRigidity(mesh, zones) {
  for (const v of mesh.vertices) {
    let r = 0;
    for (const z of zones) {
      if (v.sGlobal >= z.from && v.sGlobal <= z.to) r = Math.max(r, z.rigidity);
    }
    v.rigidity = clamp(r, 0, 1);
  }
  return mesh;
}

function neighborLists(mesh) {
  const n = mesh.vertices.length;
  const sets = Array.from({ length: n }, () => new Set());
  for (const q of mesh.quads) {
    for (let i = 0; i < q.length; i++) {
      const a = q[i], b = q[(i + 1) % q.length];
      sets[a].add(b); sets[b].add(a);
    }
  }
  return sets.map((s) => [...s]);
}

// Suavizado laplaciano de pesos: cada vértice se acerca al promedio de
// sus vecinos. factor 0..1 por iteración; los vértices rígidos se
// mueven proporcionalmente menos. Devuelve la variación máxima de
// peso (para verificar convergencia en pruebas).
export function smoothWeights(mesh, { iterations = 2, factor = 0.35 } = {}) {
  const neighbors = neighborLists(mesh);
  let maxDelta = 0;
  for (let it = 0; it < iterations; it++) {
    const next = mesh.vertices.map((v, i) => {
      const acc = new Map();
      const add = (weights, k) => {
        for (const w of weights) acc.set(w.bone, (acc.get(w.bone) || 0) + w.weight * k);
      };
      const f = clamp(factor, 0, 1) * (1 - (v.rigidity || 0));
      add(v.weights, 1 - f);
      const ns = neighbors[i];
      if (ns.length && f > 0) {
        for (const j of ns) add(mesh.vertices[j].weights, f / ns.length);
      }
      return normalizeWeights([...acc.entries()].map(([bone, weight]) => ({ bone, weight })));
    });
    mesh.vertices.forEach((v, i) => {
      const before = new Map(v.weights.map((w) => [w.bone, w.weight]));
      for (const w of next[i]) {
        maxDelta = Math.max(maxDelta, Math.abs(w.weight - (before.get(w.bone) || 0)));
      }
      v.weights = next[i];
    });
  }
  return maxDelta;
}

// Variación máxima de peso entre vértices vecinos (rugosidad del mapa
// de pesos). Sirve para comprobar que el suavizado hace efecto.
export function weightRoughness(mesh) {
  const neighbors = neighborLists(mesh);
  let rough = 0;
  mesh.vertices.forEach((v, i) => {
    const mine = new Map(v.weights.map((w) => [w.bone, w.weight]));
    for (const j of neighbors[i]) {
      const other = new Map(mesh.vertices[j].weights.map((w) => [w.bone, w.weight]));
      const bones = new Set([...mine.keys(), ...other.keys()]);
      let d = 0;
      for (const b of bones) d += Math.abs((mine.get(b) || 0) - (other.get(b) || 0));
      rough = Math.max(rough, d / 2);
    }
  });
  return rough;
}

// ---------- Correctivos anatómicos ----------
// Cada preset describe cómo responde la piel alrededor de la
// articulación. inner/outer son independientes a propósito: el
// interior se comprime y forma pliegue; el exterior se estira y
// abulta el músculo antes de la articulación.
export const CORRECTIVE_PRESETS = {
  codo: {
    innerCompression: 0.42, outerStretch: 0.20, bulge: 0.18,
    crease: 0.55, gather: 0.30, range: 1.9, falloff: 0.13, falloffProximal: 0.18, falloffDistal: 0.09,
  },
  hombro: {
    innerCompression: 0.30, outerStretch: 0.26, bulge: 0.30,
    crease: 0.35, gather: 0.18, range: 1.7, falloff: 0.16, falloffProximal: 0.22, falloffDistal: 0.11,
  },
  rodilla: {
    innerCompression: 0.38, outerStretch: 0.18, bulge: 0.14,
    crease: 0.50, gather: 0.26, range: 1.8, falloff: 0.12, falloffProximal: 0.17, falloffDistal: 0.09,
  },
  cadera: {
    innerCompression: 0.34, outerStretch: 0.16, bulge: 0.20,
    crease: 0.45, gather: 0.22, range: 1.5, falloff: 0.15, falloffProximal: 0.2, falloffDistal: 0.1,
  },
  generico: {
    innerCompression: 0.38, outerStretch: 0.22, bulge: 0.16,
    crease: 0.40, gather: 0.25, range: 1.6, falloff: 0.13, falloffProximal: 0.18, falloffDistal: 0.09,
  },
};

// Activación 0..1 del correctivo según el ángulo de flexión: entra
// suave, satura en el rango anatómico del preset.
export function correctiveAmount(flex, preset) {
  const p = typeof preset === 'string' ? CORRECTIVE_PRESETS[preset] : preset;
  return smoothstep(0.08, p.range, Math.abs(flex));
}

// Desplazamiento local (antes del skinning) que un correctivo aplica
// a un vértice: devuelve {widthScale, tangentShift} donde tangentShift
// es en px a lo largo del eje de la tira (recogido hacia el pliegue).
export function correctiveLocal(vertex, { sJoint, flex, innerSign, type = 'generico', strength = 1 }) {
  const p = CORRECTIVE_PRESETS[type] || CORRECTIVE_PRESETS.generico;
  const amount = correctiveAmount(flex, p) * strength;
  if (amount <= 0 || vertex.side === 0) return { widthScale: 1, tangentShift: 0 };
  // Asimetría proximal/distal (issue #10.2): hacia el músculo
  // proximal (s < sJoint, bíceps/cuádriceps) la gaussiana cae ancha;
  // hacia el pliegue distal cae estrecha y localizada.
  const falloff = vertex.sGlobal < sJoint
    ? (p.falloffProximal ?? p.falloff) : (p.falloffDistal ?? p.falloff);
  const d = (vertex.sGlobal - sJoint) / falloff;
  const gauss = Math.exp(-d * d);
  const sideAmt = Math.abs(vertex.side);
  let widthScale = 1;
  let tangentShift = 0;
  if (Math.sign(vertex.side) === innerSign) {
    // Interior: compresión + pliegue (pinch extra pegado a la junta)
    widthScale -= p.innerCompression * amount * gauss * sideAmt;
    widthScale -= p.crease * 0.35 * amount * Math.exp(-d * d * 4) * sideAmt;
    // Recogido: la piel interior se junta hacia la línea del pliegue
    // Continuo en sJoint (tanh, no Math.sign): cero en la junta y
    // recogido progresivo a ambos lados, sin salto que invierta anillos.
    tangentShift = -Math.tanh((vertex.sGlobal - sJoint) / (falloff * 0.5))
      * p.gather * amount * gauss * sideAmt * 26;
  } else {
    // Exterior: estiramiento sobre la junta + bulto antes de ella
    widthScale += p.outerStretch * amount * gauss * sideAmt;
    const d2 = (vertex.sGlobal - (sJoint - (p.falloffProximal ?? p.falloff) * 1.1)) / ((p.falloffProximal ?? p.falloff) * 0.8);
    widthScale += p.bulge * amount * Math.exp(-d2 * d2) * sideAmt;
  }
  return { widthScale, tangentShift };
}

// ---------- Área / volumen ----------
export function meshArea(points, quads) {
  let area = 0;
  for (const q of quads) {
    for (let i = 1; i < q.length - 1; i++) {
      const a = points[q[0]], b = points[q[i]], c = points[q[i + 1]];
      area += Math.abs(V.cross(V.sub(b, a), V.sub(c, a))) / 2;
    }
  }
  return area;
}

// Compensa el ancho lateral de cada anillo para acercar el área al
// objetivo sin mover la línea central. Corrección limitada para no
// crear deformaciones raras en flexiones extremas.
export function preserveVolume(mesh, deformed, targetArea, { maxCorrection = 0.18 } = {}) {
  const C = mesh.cols.length;
  const centerCol = mesh.cols.indexOf(0);
  let points = deformed.map((p) => [...p]);
  for (let iter = 0; iter < 3; iter++) {
    const area = meshArea(points, mesh.quads);
    if (!area || !targetArea) break;
    const ratio = targetArea / area;
    if (Math.abs(ratio - 1) < 0.004) break;
    const k = clamp(Math.sqrt(ratio), 1 - maxCorrection, 1 + maxCorrection);
    if (Math.abs(k - 1) < 0.001) break;
    points = points.map((p, i) => {
      const ring = Math.floor(i / C);
      const center = centerCol >= 0 ? points[ring * C + centerCol] : p;
      return V.add(center, V.mul(V.sub(p, center), k));
    });
  }
  return points;
}

// Prevención de cruces: en cada anillo, las proyecciones laterales
// deben mantener el orden de las columnas con una separación mínima.
export function preventFolds(mesh, deformed, { minGap = 2, minLongGap = 0.5 } = {}) {
  const C = mesh.cols.length;
  const points = deformed.map((p) => [...p]);
  // Tangente anatómica por anillo: dirección de reposo rotada por la
  // transformación de sus huesos. No se deriva de los centros
  // deformados, así un anillo cruzado/desplazado no tuerce el eje.
  const tangents = mesh.rings.map((ring, r) => {
    const a = mesh.rings[Math.max(0, r - 1)].center;
    const b = mesh.rings[Math.min(mesh.rings.length - 1, r + 1)].center;
    const bindT = V.norm(V.sub(b, a));
    let sin = 0, cos = 0;
    for (const w of ring.weights || []) {
      const ang = w.bone.worldTransform().angle;
      sin += Math.sin(ang) * w.weight; cos += Math.cos(ang) * w.weight;
    }
    return V.rot(bindT, Math.atan2(sin, cos));
  });
  for (let r = 0; r < mesh.rings.length; r++) {
    const idx = Array.from({ length: C }, (_, c) => r * C + c);
    // Eje lateral anatómico: normal = perp(tangente), igual que en
    // buildStripMesh. No se deriva de left->right deformado, así un
    // anillo ya cruzado se corrige en vez de reforzar el cruce.
    const axis = V.perp(tangents[r]);
    let prev = -Infinity;
    for (const i of idx) {
      const proj = V.dot(points[i], axis);
      if (proj < prev + minGap) {
        points[i] = V.add(points[i], V.mul(axis, prev + minGap - proj));
      }
      prev = Math.max(prev + minGap, V.dot(points[i], axis));
    }
    // Orden longitudinal: cada columna avanza respecto al anillo
    // anterior a lo largo de la tangente; sin inversión de anillos.
    if (r > 0) {
      const t = tangents[r - 1];
      for (let c = 0; c < C; c++) {
        const i = r * C + c, j = (r - 1) * C + c;
        const along = V.dot(V.sub(points[i], points[j]), t);
        if (along < minLongGap) {
          points[i] = V.add(points[i], V.mul(t, minLongGap - along));
        }
      }
    }
  }
  return points;
}

// ---------- Skinning avanzado ----------
// flexInfo: [{sJoint, flex, innerSign, type, strength}] — type elige
// el preset de correctivo ('codo'|'hombro'|'rodilla'|'cadera').
// opts: {preserveVolume: 0..1 fuerza, overlay: vista de pesos}
export function skinMeshAdvanced(mesh, flexInfo = [], opts = {}) {
  const boneTransforms = new Map();
  const getT = (bone) => {
    if (!boneTransforms.has(bone.id)) boneTransforms.set(bone.id, bone.worldTransform());
    return boneTransforms.get(bone.id);
  };
  const deformed = mesh.vertices.map((v) => {
    let widthScale = 1;
    let tangentShift = 0;
    for (const info of flexInfo) {
      const c = correctiveLocal(v, info);
      widthScale *= c.widthScale;
      tangentShift += c.tangentShift;
    }
    // El ancho nunca colapsa ni se invierte: sin pliegues cruzados.
    widthScale = clamp(widthScale, 0.32, 1.65);
    tangentShift = clamp(tangentShift, -30, 30);
    // Tangente en sentido creciente de sGlobal: normal = perp(dir)
    // en buildStripMesh, luego dir = -perp(normal).
    const tangent = V.mul(V.perp(v.normal), -1);
    const local = V.add(
      V.add(v.center, V.mul(V.sub(v.bind, v.center), widthScale)),
      V.mul(tangent, tangentShift),
    );
    const items = v.weights.map(({ bone, weight }) => ({ transform: getT(bone), weight }));
    const blended = items.length === 1 ? items[0].transform : dqBlend(items);
    return blended.apply(local);
  });
  const bindArea = meshArea(mesh.vertices.map((v) => v.bind), mesh.quads);
  let points = preventFolds(mesh, deformed);
  const volumeStrength = opts.preserveVolume ?? 0.75;
  if (volumeStrength > 0) {
    const areaNow = meshArea(points, mesh.quads);
    const target = areaNow + (bindArea - areaNow) * clamp(volumeStrength, 0, 1);
    points = preventFolds(mesh, preserveVolume(mesh, points, target));
  }
  const area = meshArea(points, mesh.quads);
  const draw = [];
  if (opts.overlay) {
    // Vista de pesos: quads tenues + vértices coloreados por hueso
    // dominante y rigidez (blanco = rígido).
    for (const q of mesh.quads) {
      draw.push({ type: 'poly', pts: q.map((i) => points[i]), fill: [40, 44, 60, 90] });
    }
    const palette = [[232, 92, 92], [92, 180, 232], [120, 220, 140],
      [240, 200, 90], [190, 130, 240], [240, 150, 90]];
    const boneIndex = new Map();
    mesh.vertices.forEach((v, i) => {
      const dom = v.weights[0];
      // Color mezclado por pesos: la transición suave se ve como
      // degradado entre huesos, no como bloques.
      const base = [0, 0, 0];
      for (const w of v.weights) {
        if (!boneIndex.has(w.bone.id)) boneIndex.set(w.bone.id, boneIndex.size);
        const c = palette[boneIndex.get(w.bone.id) % palette.length];
        base[0] += c[0] * w.weight; base[1] += c[1] * w.weight; base[2] += c[2] * w.weight;
      }
      const rig = v.rigidity || 0;
      const col = base.map((c) => c + (255 - c) * rig * 0.75);
      draw.push({ type: 'circle', c: points[i], r: 5 + dom.weight * 7,
        fill: [...col, 235] });
    });
  } else {
    for (const q of mesh.quads) {
      const col = [0, 0, 0, 0];
      for (const i of q) {
        const c = mesh.vertices[i].color;
        col[0] += c[0] / 4; col[1] += c[1] / 4; col[2] += c[2] / 4; col[3] += c[3] / 4;
      }
      draw.push({ type: 'poly', pts: smoothQuadPoints(mesh, points, q), fill: col });
    }
  }
  return { draw, deformed: points, bindArea, area, volumeRatio: bindArea ? area / bindArea : 1 };
}
