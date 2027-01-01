// Sistema de forma corporal (sobreposición anatómica) — MotorSVG.
//
// Idea pedida por Adolfo (2027-01-01): además del esqueleto
// articulable de movimiento existe un esqueleto de FORMA, más real,
// que NO se articula por sí mismo: define la silueta del cuerpo
// (cintura contorneada, cadera redondeada, pecho, cuello, muslos,
// pantorrillas, brazos). La piel y la ropa toman sus anchos de este
// contorno, así la forma no depende de rectas entre pivotes.
//
// Aparejamiento: cada punto anatómico de forma que tiene equivalente
// de movimiento (cuello, hombros, codos, muñecas, pelvis, caderas,
// rodillas, tobillos) coincide EXACTAMENTE con su pivote. La forma se
// construye desde las posiciones actuales de esos pivotes, por lo que
// al animar, contorno y pivotes se mueven juntos sin desfase.
import { V, clamp } from './engine.js';

// Perfil suave 1D (Catmull-Rom acotado entre vecinos para no crear
// bultos ni hundimientos que no estén en las estaciones).
// points: [[x, y], ...] ordenados por x. Devuelve f(x).
export function smoothProfile(points) {
  const pts = [...points].sort((a, b) => a[0] - b[0]);
  return (x) => {
    if (x <= pts[0][0]) return pts[0][1];
    if (x >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
    let i = 1;
    while (x > pts[i][0]) i++;
    const p1 = pts[i - 1], p2 = pts[i];
    const p0 = pts[Math.max(0, i - 2)], p3 = pts[Math.min(pts.length - 1, i + 1)];
    const t = (x - p1[0]) / (p2[0] - p1[0]);
    const t2 = t * t, t3 = t2 * t;
    // Pendientes tipo Catmull-Rom escaladas al tramo.
    const m1 = (p2[1] - p0[1]) / Math.max(1e-6, p2[0] - p0[0]) * (p2[0] - p1[0]);
    const m2 = (p3[1] - p1[1]) / Math.max(1e-6, p3[0] - p1[0]) * (p2[0] - p1[0]);
    const y = (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1
      + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
    const lo = Math.min(p1[1], p2[1]), hi = Math.max(p1[1], p2[1]);
    return clamp(y, lo, hi);
  };
}

// Definición de forma: estaciones del torso (y en unidades del
// personaje, semiancho en las mismas unidades) y de extremidades
// (fracción a lo largo del segmento, semiancho).
export function createBodyShape({ torsoStations, limbStations = {} }) {
  if (!torsoStations || torsoStations.length < 3) {
    throw new Error('body-shape: se necesitan al menos 3 estaciones de torso');
  }
  const halfWidth = smoothProfile(torsoStations.map((s) => [s.y, s.half]));
  return {
    torsoStations,
    limbStations,
    halfWidthAt: (y) => halfWidth(y),
    // Estación con semiancho mínimo/máximo en un rango de y (para
    // verificar cintura más estrecha que cadera, etc.).
    extremeIn(y0, y1, samples = 60) {
      let min = { y: y0, half: Infinity }, max = { y: y0, half: -Infinity };
      for (let i = 0; i <= samples; i++) {
        const y = y0 + (y1 - y0) * (i / samples);
        const half = halfWidth(y);
        if (half < min.half) min = { y, half };
        if (half > max.half) max = { y, half };
      }
      return { min, max };
    },
  };
}

// Contorno del torso: lado derecho de arriba abajo + izquierdo de
// abajo arriba. transformPoint lleva cada punto de reposo a la pose
// actual (la forma sigue a los huesos, no se articula sola).
export function torsoContour(shape, { y0, y1, samples = 40, centerX = 0,
  transformPoint = (p) => p } = {}) {
  const right = [], left = [];
  for (let i = 0; i <= samples; i++) {
    const y = y0 + (y1 - y0) * (i / samples);
    const half = shape.halfWidthAt(y);
    right.push(transformPoint([centerX + half, y]));
    left.push(transformPoint([centerX - half, y]));
  }
  return [...right, ...left.reverse()];
}

// Contorno de una extremidad entre dos puntos anatómicos aparejados
// (p. ej. cadera->rodilla): cápsula con semiancho variable y extremos
// redondeados. stations: [[fracción, semiancho], ...].
export function limbContour(a, b, stations, samples = 24) {
  const halfAt = smoothProfile(stations);
  const dir = V.norm(V.sub(b, a));
  const normal = V.perp(dir);
  const right = [], left = [];
  for (let i = 0; i <= samples; i++) {
    const f = i / samples;
    const c = V.lerp(a, b, f);
    // Redondez en los extremos: el semiancho cae con raíz cuadrada.
    const cap = Math.sqrt(clamp(1 - Math.pow(Math.abs(f - 0.5) * 2, 6), 0.04, 1));
    const half = halfAt(f) * (0.58 + 0.42 * cap);
    right.push(V.add(c, V.mul(normal, half)));
    left.push(V.add(c, V.mul(normal, -half)));
  }
  return [...right, ...left.reverse()];
}

// Error de aparejamiento entre puntos anatómicos de forma y pivotes
// de movimiento con el mismo nombre. Debe ser 0 por construcción.
export function pairingErrors(landmarks, pivots) {
  const errors = {};
  for (const name of Object.keys(pivots)) {
    if (!landmarks[name]) { errors[name] = Infinity; continue; }
    errors[name] = V.len(V.sub(landmarks[name], pivots[name]));
  }
  return errors;
}

const TEAL = [0, 150, 160, 255];
const MAGENTA = [214, 40, 140, 255];
const WHITE = [255, 255, 255, 255];

// Lista de dibujo de la sobreposición de forma: contorno corporal en
// magenta, líneas anatómicas centrales en turquesa y puntos
// anatómicos como anillos turquesa. Los pivotes de movimiento se
// dibujan aparte (rojos) y deben caer en el centro de cada anillo.
// landmarks: nombre -> [x, y] en pose actual.
// torso: puntos del contorno del torso ya transformados.
// limbs: [{a, b, stations}] extremidades en pose actual.
// spine: puntos de la línea central anatómica (cuello..pelvis).
// links: pares de nombres unidos por línea anatómica (clavículas,
// arco pélvico entre caderas, etc.).
export function torsoContourSides(shape, opts = {}) {
  const pts = torsoContour(shape, opts);
  const n = (opts.samples ?? 40) + 1;
  return [pts.slice(0, n), pts.slice(n).reverse()];
}

export function bodyShapeDrawList({ landmarks, torso = [], torsoSides = [], limbs = [],
  spine = [], links = [], contourWidth = 6, lineWidth = 5, ringR = 21,
  alpha = 1 } = {}) {
  const withA = (c) => [...c.slice(0, 3), (c[3] ?? 255) * alpha];
  const draw = [];
  for (const limb of limbs) {
    draw.push({ type: 'line',
      pts: [...limbContour(limb.a, limb.b, limb.stations), limbContour(limb.a, limb.b, limb.stations)[0]],
      stroke: withA(MAGENTA), width: contourWidth });
  }
  if (torso.length > 2) {
    draw.push({ type: 'line', pts: [...torso, torso[0]],
      stroke: withA(MAGENTA), width: contourWidth });
  }
  // Lados abiertos: sin línea recta que cierre la pelvis entre muslos.
  for (const side of torsoSides) {
    if (side.length > 1) {
      draw.push({ type: 'line', pts: side,
        stroke: withA(MAGENTA), width: contourWidth });
    }
  }
  if (spine.length > 1) {
    draw.push({ type: 'line', pts: spine, stroke: withA(TEAL), width: lineWidth });
  }
  for (const [a, b] of links) {
    if (landmarks[a] && landmarks[b]) {
      draw.push({ type: 'line', pts: [landmarks[a], landmarks[b]],
        stroke: withA(TEAL), width: lineWidth });
    }
  }
  for (const p of Object.values(landmarks)) {
    draw.push({ type: 'circle', c: p, r: ringR, fill: withA(WHITE),
      stroke: withA(TEAL), width: 6 });
  }
  return draw;
}
