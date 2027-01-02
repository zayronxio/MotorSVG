// Escena equivalente SIN MotorSVG: método tradicional cut-out.
// Piezas rígidas dibujadas por código (torso, cabeza, cabello,
// brazos y piernas como segmentos con pivote) animadas con
// fotogramas clave escritos a mano e interpolación entre claves,
// como en una marioneta de recortes clásica. No hay esqueleto
// deformable, ni IK, ni curvas dinámicas, ni física secundaria:
// la ropa y el cabello son piezas fijas que rotan enteras y los
// pies deslizan al paso. Mismo encuadre, duración, coreografía y
// música que la versión con motor para comparar justo.
// Este archivo no importa nada del motor, a propósito.

export const W = 1080, H = 1920, FPS = 30, DURATION = 24;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, t) => {
  const x = clamp((t - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
};
const lerp = (a, b, f) => a + (b - a) * f;
const rot = ([x, y], ang) => [x * Math.cos(ang) - y * Math.sin(ang),
  x * Math.sin(ang) + y * Math.cos(ang)];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const ellipse = (c, rx, ry, n = 28) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2;
  return [c[0] + Math.cos(a) * rx, c[1] + Math.sin(a) * ry];
});

// Fotogramas clave de un ciclo de paso (1 s, 2 tiempos a 120 bpm),
// escritos a mano: ángulos en radianes de cada pieza rígida.
// [brazoDer, antebrazoDer, brazoIzq, antebrazoIzq,
//  musloDer, pantorrillaDer, musloIzq, pantorrillaIzq, torso, cabeza]
const CLAVES = [
  [-0.5, -0.4, 2.6, 0.5, -0.32, 0.15, 0.28, 0.55, 0.10, -0.16],
  [-1.4, -0.6, 1.4, 0.6, -0.05, 0.60, 0.05, 0.10, 0.00, 0.00],
  [-2.6, -0.5, 0.5, 0.4, 0.28, 0.55, -0.32, 0.15, -0.10, 0.16],
  [-1.4, -0.6, 1.4, 0.6, 0.05, 0.10, -0.05, 0.60, 0.00, 0.00],
];
function poseClave(t, fase) {
  const ciclo = ((t + fase / (Math.PI * 2)) % 1 + 1) % 1;
  const pos = ciclo * CLAVES.length;
  const i = Math.floor(pos) % CLAVES.length;
  const j = (i + 1) % CLAVES.length;
  let f = pos - Math.floor(pos);
  f = f * f * (3 - 2 * f); // intercalado suave entre claves
  const acento = smooth(3.4, 3.7, t % 4) * (1 - smooth(3.95, 4.0, t % 4));
  const rodillas = 1 + 0.9 * smooth(13, 14, t) * (1 - smooth(19, 20, t));
  const p = CLAVES[i].map((v, k) => lerp(v, CLAVES[j][k], f));
  // Acento: ambos brazos arriba (clave extra forzada a mano).
  p[0] = lerp(p[0], -2.7, acento); p[2] = lerp(p[2], 2.7, acento);
  p[5] *= rodillas; p[7] *= rodillas;
  return p;
}

function piezaSegmento(draw, origen, ang, largo, ancho, color) {
  const fin = add(origen, rot([0, largo], ang));
  draw.push({ type: 'line', pts: [origen, fin], stroke: color, width: ancho });
  return fin;
}

// Personaje cut-out: piezas rígidas en orden de capas fijo.
// variante 0: top turquesa, pantalón ancho rosa, tacones rojos.
// variante 1: chaqueta de mezclilla, jeans, tenis.
function personajeCutout(cx, piesY, t, fase, variante, espejo) {
  const entra = smooth(0, 2, t);
  const p = poseClave(t, fase).map((v) => v * entra);
  const rebote = entra * 14 * Math.abs(Math.cos(Math.PI * 2 * t + fase));
  const cadera = [cx, piesY - 330 + rebote];
  const torsoAng = p[8] * espejo;
  const hombroC = add(cadera, rot([0, -205], torsoAng));
  const cabezaC = add(hombroC, rot([0, -92], torsoAng + p[9] * espejo));
  const piel = variante ? [242, 201, 164, 255] : [242, 166, 140, 255];
  const pielS = variante ? [217, 168, 120, 255] : [227, 141, 115, 255];
  const cabello = variante ? [90, 58, 40, 255] : [74, 28, 28, 255];
  const top = variante ? [70, 105, 150, 255] : [75, 158, 184, 255];
  const topS = variante ? [52, 82, 120, 255] : [58, 128, 152, 255];
  const pant = variante ? [60, 80, 130, 255] : [248, 213, 205, 255];
  const pantS = variante ? [46, 64, 108, 255] : [239, 194, 186, 255];
  const zapato = variante ? [245, 245, 240, 255] : [227, 104, 91, 255];
  const draw = [];
  draw.push({ type: 'poly', pts: ellipse([cx, piesY + 6], 105, 16), fill: [120, 95, 70, 90] });
  // Cabello trasero: una sola pieza rígida que rota con la cabeza.
  const peloPts = [[-58, -58], [-66, 40], [-52, 190], [-20, 245],
    [24, 245], [54, 185], [64, 30], [52, -62], [0, -82]]
    .map((q) => add(cabezaC, rot([q[0] * espejo, q[1]], torsoAng + p[9] * espejo)));
  draw.push({ type: 'poly', pts: peloPts, fill: cabello });
  const lado = (sgn, brazo, ante, muslo, pantorrilla, colTop, colPant, colPiel) => {
    const hombro = add(hombroC, rot([sgn * 62 * espejo, 6], torsoAng));
    const codo = piezaSegmento(draw, hombro, (brazo + torsoAng) * espejo, 118, 34, colPiel);
    // Manga rígida sobre el primer tramo del brazo.
    piezaSegmento(draw, hombro, (brazo + torsoAng) * espejo, 52, 46, colTop);
    const muneca = piezaSegmento(draw, codo,
      (brazo + ante + torsoAng) * espejo, 108, 27, colPiel);
    draw.push({ type: 'circle', c: muneca, r: 17, fill: colPiel });
    const caderaL = add(cadera, [sgn * 34 * espejo, 0]);
    const rodilla = piezaSegmento(draw, caderaL, muslo * espejo, 168, variante ? 58 : 86, colPant);
    const tobillo = piezaSegmento(draw, rodilla,
      (muslo - pantorrilla) * espejo, 162, variante ? 46 : 76, colPant);
    // Zapato rígido pegado al tobillo.
    draw.push({ type: 'poly', pts: [
      [tobillo[0] - 16, tobillo[1] - 6], [tobillo[0] + 52 * espejo, tobillo[1] + 8],
      [tobillo[0] + 54 * espejo, tobillo[1] + 20], [tobillo[0] - 18, tobillo[1] + 20],
    ], fill: zapato });
  };
  // Lado lejano, torso, lado cercano: orden fijo de recortes.
  lado(-1, p[2], p[3], p[6], p[7], topS, pantS, pielS);
  const torsoPts = [[-66, 0], [66, 0], [46, -120], [58, -212],
    [-58, -212], [-46, -120]]
    .map((q) => add(cadera, rot([q[0] * espejo, q[1]], torsoAng)));
  draw.push({ type: 'poly', pts: torsoPts, fill: top });
  if (variante) { // camiseta blanca rígida bajo la chaqueta
    const cam = [[-30, -8], [30, -8], [24, -200], [-24, -200]]
      .map((q) => add(cadera, rot([q[0] * espejo, q[1]], torsoAng)));
    draw.push({ type: 'poly', pts: cam, fill: [250, 248, 242, 255] });
  }
  // Pelvis/pantalón alto como pieza única.
  const pelvisPts = [[-72, -34], [72, -34], [62, 52], [-62, 52]]
    .map((q) => add(cadera, rot([q[0] * espejo, q[1]], torsoAng * 0.5)));
  draw.push({ type: 'poly', pts: pelvisPts, fill: pant });
  lado(1, p[0], p[1], p[4], p[5], top, pant, piel);
  // Cabeza rígida con rostro pintado en la pieza.
  draw.push({ type: 'poly', pts: ellipse(cabezaC, 56, 68), fill: piel });
  const frente = [[-58, -18], [-50, -66], [0, -84], [52, -64], [58, -14],
    [38, -34], [0, -44], [-38, -32]]
    .map((q) => add(cabezaC, rot([q[0] * espejo, q[1]], torsoAng + p[9] * espejo)));
  draw.push({ type: 'poly', pts: frente, fill: cabello });
  for (const sgn of [-1, 1]) {
    const ojo = add(cabezaC, rot([sgn * 21, -6], torsoAng + p[9] * espejo));
    draw.push({ type: 'circle', c: ojo, r: 6, fill: [59, 35, 32, 255] });
  }
  const boca = add(cabezaC, rot([0, 26], torsoAng + p[9] * espejo));
  draw.push({ type: 'poly', pts: ellipse(boca, 15, 7), fill: [180, 90, 74, 255] });
  return draw;
}

function salaTradicional(t) {
  const draw = [];
  draw.push({ type: 'poly', pts: [[0, 0], [W, 0], [W, H], [0, H]], fill: [247, 243, 234, 255] });
  // Pared trasera y suelo en el mismo encuadre que la sala 2.5D.
  draw.push({ type: 'poly', pts: [[70, 545], [1010, 545], [1010, 1120], [70, 1120]], fill: [238, 226, 208, 255] });
  draw.push({ type: 'poly', pts: [[0, 1920], [0, 1120], [70, 1120], [70, 545], [0, 620]], fill: [226, 210, 188, 255] });
  draw.push({ type: 'poly', pts: [[1080, 1920], [1080, 1120], [1010, 1120], [1010, 545], [1080, 620]], fill: [232, 216, 196, 255] });
  draw.push({ type: 'poly', pts: [[0, 1920], [1080, 1920], [1010, 1120], [70, 1120]], fill: [214, 188, 158, 255] });
  draw.push({ type: 'poly', pts: [[660, 650], [950, 650], [950, 900], [660, 900]], fill: [252, 205, 150, 255] });
  draw.push({ type: 'poly', pts: [[130, 670], [390, 670], [390, 880], [130, 880]], fill: [190, 150, 120, 255] });
  for (let i = 0; i <= 12; i++) {
    const x = 90 + i * 75;
    const y = 615 - Math.sin((i / 12) * Math.PI) * 34;
    const cols = [[240, 120, 90, 255], [250, 200, 90, 255],
      [110, 190, 170, 255], [240, 150, 190, 255]];
    const pulso = 0.75 + 0.25 * Math.sin(t * Math.PI * 4 + i * 1.7);
    draw.push({ type: 'circle', c: [x, y], r: 11 * pulso, fill: cols[i % 4] });
  }
  // Alfombra, sofá, estantería, lámpara y mesa como recortes planos.
  draw.push({ type: 'poly', pts: [[180, 1420], [900, 1420], [990, 1245], [90, 1245]], fill: [195, 165, 145, 255] });
  draw.push({ type: 'poly', pts: [[300, 980], [780, 980], [780, 1145], [300, 1145]], fill: [75, 125, 155, 255] });
  draw.push({ type: 'poly', pts: [[318, 1000], [528, 1000], [528, 1085], [318, 1085]], fill: [84, 140, 174, 255] });
  draw.push({ type: 'poly', pts: [[552, 1000], [762, 1000], [762, 1085], [552, 1085]], fill: [84, 140, 174, 255] });
  draw.push({ type: 'poly', pts: [[60, 745], [205, 745], [205, 1145], [60, 1145]], fill: [130, 95, 65, 255] });
  for (let i = 0; i < 3; i++) {
    for (let b = 0; b < 4; b++) {
      draw.push({ type: 'poly', pts: [
        [78 + b * 30, 780 + i * 120], [98 + b * 30, 780 + i * 120],
        [98 + b * 30, 865 + i * 120], [78 + b * 30, 865 + i * 120]],
      fill: [[180, 90, 80, 255], [90, 140, 160, 255], [200, 170, 90, 255], [120, 160, 110, 255]][(b + i) % 4] });
    }
  }
  draw.push({ type: 'poly', pts: [[905, 790], [1005, 790], [985, 905], [925, 905]], fill: [245, 215, 150, 255] });
  draw.push({ type: 'line', pts: [[955, 905], [955, 1145]], stroke: [120, 100, 80, 255], width: 10 });
  draw.push({ type: 'poly', pts: [[390, 1135], [690, 1135], [660, 1210], [420, 1210]], fill: [165, 120, 80, 255] });
  draw.push({ type: 'poly', pts: [[492, 1042], [588, 1042], [588, 1135], [492, 1135]], fill: [60, 58, 72, 255] });
  draw.push({ type: 'circle', c: [540, 1092], r: 27, fill: [90, 88, 105, 255] });
  return draw;
}

export function frameBaileTradicional(t) {
  const draw = salaTradicional(t);
  const entra = smooth(0, 2, t);
  const s = Math.sin(Math.PI * 2 * t);
  const acerca = smooth(19.5, 20.5, t) * (1 - smooth(23, 24, t));
  const sep = 255 - 85 * acerca;
  const cxA = 540 - sep + 66 * s * entra;
  const cxB = 540 + sep - 66 * s * entra;
  draw.push(...personajeCutout(cxA, 1334, t, 0, 0, 1));
  draw.push(...personajeCutout(cxB, 1315, t, Math.PI, 1, -1));
  for (let i = 0; i < 5; i++) {
    const ciclo = ((t * 0.55 + i * 0.21) % 1);
    const nx = 540 + Math.sin(i * 2.4 + t * 1.3) * 150 + (i - 2) * 46;
    const ny = 1010 - ciclo * 430;
    const alpha = Math.round(230 * Math.sin(ciclo * Math.PI));
    if (alpha < 20) continue;
    draw.push({ type: 'text', x: nx, y: ny, str: i % 2 ? '♪' : '♫',
      size: 54, fill: [150, 90, 140, alpha], align: 'center', bold: true });
  }
  draw.push({ type: 'text', x: W / 2, y: 130, str: 'Baile en la sala',
    size: 58, fill: [74, 44, 40, 255], align: 'center', bold: true });
  draw.push({ type: 'text', x: W / 2, y: 190, str: 'método tradicional · piezas rígidas con pivotes',
    size: 33, fill: [130, 100, 90, 255], align: 'center' });
  const faseTxt = t < 2 ? 'Entran a la alfombra'
    : t < 8 ? 'Paso lateral en contrafase'
      : t < 13 ? 'Brazos alternos y acento'
        : t < 20 ? 'Rodillas altas'
          : 'Finale: se acercan y saludan';
  draw.push({ type: 'poly', pts: [[90, 1690], [W - 90, 1690], [W - 90, 1814], [90, 1814]],
    fill: [74, 44, 40, 235] });
  draw.push({ type: 'text', x: W / 2, y: 1752, str: faseTxt, size: 42,
    fill: [255, 248, 240, 255], align: 'center', bold: true });
  draw.push({ type: 'text', x: W / 2, y: 1798,
    str: 'fotogramas clave e intercalado · sin deformación ni física',
    size: 30, fill: [245, 220, 210, 255], align: 'center' });
  return draw;
}
