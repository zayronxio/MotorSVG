// Clothing Engine — Fase 3.
// Prendas independientes de la piel: mallas propias (buildStripMesh) con
// zonas de propiedades distintas, deformadas con el mismo esqueleto y
// Dual Quaternion Skinning que la piel, más arrugas/pliegues por malla
// cerca de las articulaciones. Sin física secundaria (eso es Fase 4):
// todo es función determinista de la pose actual, y con flexión cero la
// prenda recupera exactamente su forma de reposo.
import { V, clamp, smoothstep, dqBlend, smoothQuadPoints } from './engine.js';
import { preventFolds } from './advanced-deformation.js';

// Una zona cubre un tramo s∈[from,to] de la prenda.
// stiffness: 0 flexible .. 1 rígida (cuánto resiste compresión/estiramiento)
// wrinkle:   0..1 cuánto se arruga cerca de una articulación flexionada
// color:     tinte para la vista de zonas (diagnóstico)
export function zoneAt(zones, s) {
  for (const z of zones) if (s >= z.from && s <= z.to) return z;
  return zones[zones.length - 1];
}

// Pliegues direccionales (issue #10.3): en vez de una onda uniforme
// a lo largo de s (efecto acordeón), las crestas irradian desde el
// punto de tensión de la articulación (axila, codo, cadera): la fase
// depende del ángulo alrededor de ese punto y de la distancia a él,
// así los pliegues apuntan hacia donde la tela tira. flexInfo puede
// declarar tensionPoint en coordenadas de reposo; si no, es el borde
// interior de la articulación.
export function tensionFocus(mesh, { sJoint, innerSign, tensionPoint }) {
  if (tensionPoint) return tensionPoint;
  const ring = mesh.rings[nearestRing(mesh, sJoint)];
  const C = mesh.cols.length;
  const edge = mesh.vertices[mesh.rings.indexOf(ring) * C + (innerSign < 0 ? 0 : C - 1)];
  return edge ? edge.bind : ring.center;
}
export function directionalFold(mesh, vertex, flexItem) {
  const focus = tensionFocus(mesh, flexItem);
  const dx = vertex.bind[0] - focus[0], dy = vertex.bind[1] - focus[1];
  const dist = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);
  // k entero: continuo en el corte de atan2. La distancia añade la
  // ondulación a lo largo de cada cresta radial.
  return Math.sin(angle * 7 + dist * 0.05);
}

export class Garment {
  // parts: [{ id, mesh, zones, foldColor }]
  constructor(id, parts) {
    this.id = id;
    this.parts = parts;
  }
  part(id) { return this.parts.find((p) => p.id === id); }
}

// Margen mínimo piel–ropa (issue #10.1): si la parte declara
// innerHalfAt(s, side) —semiancho de la piel/cápsula interna bajo la
// prenda— y minMargin (px, defecto 4), el borde deformado nunca queda
// a menos de innerHalfAt+minMargin del eje de la tira, ni siquiera en
// flexión cerrada donde la compresión interior y el ripple de arruga
// metían la prenda dentro de la piel. Sin innerHalfAt no hay piso:
// las capas que se solapan a propósito (chaqueta abierta) no cambian.
export function garmentMarginFloor(part, vertex, opts = {}) {
  const innerHalfAt = opts.innerHalfAt || part.innerHalfAt;
  if (!innerHalfAt || vertex.side === 0) return 0;
  const bindHalf = Math.hypot(vertex.bind[0] - vertex.center[0], vertex.bind[1] - vertex.center[1]);
  if (!bindHalf) return 0;
  const margin = opts.minMargin ?? part.minMargin ?? 4;
  const required = Math.abs(vertex.side) * (innerHalfAt(vertex.sGlobal, vertex.side) + margin);
  return required / bindHalf;
}

// Deforma una parte de prenda.
// flexInfo: [{ sJoint, flex, innerSign }] flexión firmada en la
// articulación situada en sJoint; innerSign = lado que se comprime.
// Devuelve { draw, deformed } — draw lista para la lista de dibujo,
// deformed vértices deformados (para pruebas y vista de malla).
export function deformGarmentPart(part, flexInfo = [], opts = {}) {
  const { mesh, zones } = part;
  const overlay = opts.overlay ?? 0; // 0..1 vista de zonas/malla
  const boneTransforms = new Map();
  const getT = (bone) => {
    if (!boneTransforms.has(bone.id)) boneTransforms.set(bone.id, bone.worldTransform());
    return boneTransforms.get(bone.id);
  };

  const deformedRaw = mesh.vertices.map((v) => {
    const zone = zoneAt(zones, v.sGlobal);
    let widthScale = 1;
    let ripple = 0;      // desplazamiento normal de arruga (px en reposo)
    let bunch = 0;       // acortamiento longitudinal junto a la articulación
    for (const { sJoint, flex, innerSign, tensionPoint } of flexInfo) {
      const amount = smoothstep(0, 1.35, Math.abs(flex)); // issue #6
      if (amount === 0) continue;
      const d = (v.sGlobal - sJoint) / 0.14;
      const gauss = Math.exp(-d * d);
      // Compresión interior / estiramiento exterior, modulados por zona:
      // pecho rígido apenas cede; axila y manga flexible ceden mucho.
      const give = 1 - zone.stiffness * 0.75;
      if (Math.sign(v.side) === innerSign) {
        widthScale -= 0.34 * give * amount * gauss * Math.abs(v.side);
      } else if (v.side !== 0) {
        widthScale += 0.18 * give * amount * gauss * Math.abs(v.side);
      }
      // Arrugas: ondulación de la malla que crece con la flexión y con
      // la propiedad wrinkle de la zona; más marcada en el lado interior.
      const sideFactor = Math.sign(v.side) === innerSign ? 1 : 0.45;
      // Ripple modula el contorno: signo por lado (expande/contrae),
      // no desplaza la sección en bloque; frecuencia sin aliasing.
      ripple += directionalFold(mesh, v, { sJoint, innerSign, tensionPoint })
        * 7.5 * zone.wrinkle * amount * gauss * sideFactor * v.side;
      // La tela se recoge hacia la articulación por dentro (pliegue).
      // Recogido continuo en sJoint (tanh, no Math.sign).
      bunch += -Math.tanh((v.sGlobal - sJoint) / 0.07) * 10
        * zone.wrinkle * amount * gauss
        * (Math.sign(v.side) === innerSign ? 1 : 0.3);
    }
    // widthScale acotado: flexiones acumuladas no invierten la malla.
    widthScale = clamp(widthScale, 0.32, 1.65);
    bunch = clamp(bunch, -14, 14);
    ripple = clamp(ripple, -10, 10);
    // Piso de margen piel–ropa: primero el ancho, luego el ripple no
    // puede contraer el borde por debajo del margen garantizado.
    const floor = garmentMarginFloor(part, v, opts);
    if (floor > 0) {
      widthScale = Math.max(widthScale, floor);
      const bindHalf = V.len(V.sub(v.bind, v.center));
      const required = floor * bindHalf;
      const lateral = bindHalf * widthScale + Math.sign(v.side) * ripple;
      if (lateral < required) ripple += Math.sign(v.side) * (required - lateral);
    }
    const dir = tangentOf(mesh, v);
    let local = V.add(v.center, V.mul(V.sub(v.bind, v.center), widthScale));
    local = V.add(local, V.mul(v.normal, ripple));
    local = V.add(local, V.mul(dir, bunch));
    const items = v.weights.map(({ bone, weight }) => ({ transform: getT(bone), weight }));
    const blended = items.length === 1 ? items[0].transform : dqBlend(items);
    return blended.apply(local);
  });
  // Sin cruces laterales ni inversión longitudinal de anillos.
  const deformed = preventFolds(mesh, deformedRaw);
  // Garantía en mundo del margen: el blend DQ y preventFolds pueden
  // acortar la distancia lateral aunque el piso local se cumpliera.
  // Cada vértice queda al menos a |side|*(piel+margen) del centro de
  // su anillo, empujado hacia fuera sin mover la línea central.
  if (opts.innerHalfAt || part.innerHalfAt) {
    const innerHalfAt = opts.innerHalfAt || part.innerHalfAt;
    const margin = opts.minMargin ?? part.minMargin ?? 4;
    const C0 = mesh.cols.length;
    const centerCol = mesh.cols.indexOf(0);
    mesh.rings.forEach((ring, r) => {
      const center = centerCol >= 0 ? deformed[r * C0 + centerCol] : ring.center;
      for (let c = 0; c < C0; c++) {
        const v = mesh.vertices[r * C0 + c];
        if (v.side === 0) continue;
        const required = Math.abs(v.side) * (innerHalfAt(v.sGlobal, v.side) + margin);
        const d = V.sub(deformed[r * C0 + c], center);
        const dist = V.len(d);
        if (dist < required) {
          const dir = dist > 1e-6 ? V.mul(d, 1 / dist) : V.mul(v.normal, Math.sign(v.side));
          deformed[r * C0 + c] = V.add(center, V.mul(dir, required));
        }
      }
    });
  }

  const draw = [];
  const C = mesh.cols.length;
  for (const q of mesh.quads) {
    const pts = q.map((i) => deformed[i]);
    const col = [0, 0, 0, 0];
    let sAvg = 0;
    for (const i of q) {
      const c = mesh.vertices[i].color;
      col[0] += c[0] / 4; col[1] += c[1] / 4; col[2] += c[2] / 4; col[3] += c[3] / 4;
      sAvg += mesh.vertices[i].sGlobal / 4;
    }
    // Sombreado de arruga: oscurece los valles de la ondulación.
    let shadeF = 1;
    const zone = zoneAt(zones, sAvg);
    const bindAvg = [0, 0];
    for (const i of q) { bindAvg[0] += mesh.vertices[i].bind[0] / 4; bindAvg[1] += mesh.vertices[i].bind[1] / 4; }
    for (const item of flexInfo) {
      const { sJoint, flex } = item;
      const amount = smoothstep(0, 1.35, Math.abs(flex)); // issue #6
      const d = (sAvg - sJoint) / 0.14;
      const gauss = Math.exp(-d * d);
      shadeF -= 0.16 * zone.wrinkle * amount * gauss
        * (0.5 + 0.5 * directionalFold(mesh, { bind: bindAvg }, item));
    }
    col[0] *= shadeF; col[1] *= shadeF; col[2] *= shadeF;
    if (overlay > 0 && zone.color) {
      for (let k = 0; k < 3; k++) col[k] = col[k] * (1 - overlay * 0.38) + zone.color[k] * overlay * 0.38;
    }
    draw.push({ type: 'poly', pts: smoothQuadPoints(mesh, deformed, q), fill: col });
    if (overlay > 0.02) {
      draw.push({
        type: 'line', pts: [pts[0], pts[1], pts[2], pts[3], pts[0]],
        stroke: [30, 40, 60, 55 * overlay], width: 2,
      });
    }
  }

  // Líneas de pliegue: trazos cortos en el lado interior de cada
  // articulación flexionada, con alfa proporcional a la flexión.
  const foldColor = part.foldColor || [30, 45, 70];
  for (const { sJoint, flex, innerSign } of flexInfo) {
    const amount = smoothstep(0, 1.35, Math.abs(flex)); // issue #6
    if (amount < 0.08) continue;
    for (const off of [-0.055, -0.02, 0.015, 0.05]) {
      const s = clamp(sJoint + off, 0.01, 0.99);
      const ringIdx = nearestRing(mesh, s);
      const row = mesh.cols.map((_, c) => deformed[ringIdx * C + c]);
      // Segmento desde el borde interior hasta pasado el centro.
      const inner = innerSign < 0 ? row[0] : row[C - 1];
      const mid = row[Math.floor(C / 2)];
      const end = V.lerp(inner, mid, 0.9);
      // Convergencia hacia el punto de tensión: el extremo interior
      // se acerca longitudinalmente a la articulación (abanico).
      const jointRing = nearestRing(mesh, sJoint);
      const jointMid = deformed[jointRing * C + Math.floor(C / 2)];
      const sag = V.mul(V.sub(jointMid, inner), 0.10);
      draw.push({
        type: 'line',
        pts: [inner, V.add(V.lerp(inner, mid, 0.55), sag), end],
        stroke: [...foldColor, 125 * amount * (1 - Math.abs(off) * 6)],
        width: 4,
      });
    }
  }
  return { draw, deformed };
}

function tangentOf(mesh, v) {
  const rings = mesh.rings;
  const i = rings.indexOf(v.ring);
  const a = rings[Math.max(0, i - 1)].center;
  const b = rings[Math.min(rings.length - 1, i + 1)].center;
  return V.norm(V.sub(b, a));
}
function nearestRing(mesh, s) {
  let best = 0, bd = 1e9;
  mesh.rings.forEach((r, i) => {
    const d = Math.abs(r.sGlobal - s);
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}

// Lista de dibujo completa de una prenda.
// flexByPart: { partId: flexInfo }
export function garmentDrawList(garment, flexByPart = {}, opts = {}) {
  const draw = [];
  for (const part of garment.parts) {
    draw.push(...deformGarmentPart(part, flexByPart[part.id] || [], opts).draw);
  }
  return draw;
}
