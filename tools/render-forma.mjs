// Video de inspección: esqueleto de movimiento + esqueleto de forma.
// Uso: node tools/render-forma.mjs [directorio-salida]
// Magenta/turquesa = forma anatómica no articulable (contorno y
// puntos); rojo = pivotes de movimiento, aparejados en el centro de
// cada anillo turquesa. Caderas más juntas, cintura contorneada y
// cadera redondeada.
import { mkdirSync, writeFileSync } from 'node:fs';
import {
  frameDrawList, poseAt, articulacionesEnPose, formaEnPose, W, H, FPS,
} from '../src/personaje-chica.js';

const DUR = 15;
const outDir = process.argv[2]
  || new URL('../personajes/chica-joven/render-forma', import.meta.url).pathname;
mkdirSync(outDir, { recursive: true });
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function characterLayer(tp, alpha) {
  const out = [];
  for (const d of frameDrawList(tp)) {
    if (d.type === 'text') continue;
    const fill = d.fill || d.stroke;
    if (fill && ((fill[0] === 40 && fill[1] === 44) || (fill[0] === 74 && fill[1] === 52)
      || (fill[0] === 224 && fill[1] === 84)
      || (fill[0] === 90 && fill[1] === 100 && fill[2] === 130)
      || (fill[0] === 214 && fill[1] === 178) || (fill[0] === 238 && fill[1] === 204))) continue; // suelo demo
    const ptsAll = d.pts || [d.c];
    const inRect = (x0, y0, x1, y1) => ptsAll.every((p) => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1);
    if (d.type === 'circle' && inRect(20, 910, 420, 1320)) continue;
    if (inRect(600, 910, 1060, 1310) && fill
      && ((fill[0] > 240 && fill[1] > 240) || (fill[1] > 150 && fill[0] < 90))) continue;
    if (d.type === 'poly' && d.pts.length === 4 && d.pts[0][0] === 0 && d.pts[0][1] === 0) continue;
    const c = { ...d };
    if (c.fill) c.fill = [...c.fill.slice(0, 3), (c.fill[3] ?? 255) * alpha];
    if (c.stroke) c.stroke = [...c.stroke.slice(0, 3), (c.stroke[3] ?? 255) * alpha];
    out.push(c);
  }
  return out;
}

const NAVY = [24, 42, 92, 255], RED = [214, 40, 57, 255], WHITE = [255, 255, 255, 255];
const MAIN = ['cuello', 'hombroDer', 'codoDer', 'munecaDer', 'hombroIzq',
  'codoIzq', 'munecaIzq', 'pelvis', 'caderaDer', 'rodillaDer', 'tobilloDer',
  'caderaIzq', 'rodillaIzq', 'tobilloIzq'];
const BONES = [['cuello', 'pecho'], ['pecho', 'cintura'],
  ['cintura', 'pelvis'], ['hombroDer', 'codoDer'], ['codoDer', 'munecaDer'],
  ['hombroIzq', 'codoIzq'], ['codoIzq', 'munecaIzq'],
  ['caderaDer', 'rodillaDer'], ['rodillaDer', 'tobilloDer'],
  ['caderaIzq', 'rodillaIzq'], ['rodillaIzq', 'tobilloIzq']];

function movementLayer(J, labels = []) {
  const draw = [];
  for (const [a, b] of BONES) {
    draw.push({ type: 'line', pts: [J[a], J[b]], stroke: [255, 255, 255, 200], width: 11 });
    draw.push({ type: 'line', pts: [J[a], J[b]], stroke: NAVY, width: 5 });
  }
  for (const id of MAIN) {
    draw.push({ type: 'circle', c: J[id], r: 12, fill: WHITE, stroke: RED, width: 6 });
    draw.push({ type: 'circle', c: J[id], r: 4, fill: RED });
  }
  for (const L of labels) {
    const p = L.at || J[L.id];
    const lx = p[0] + L.dx, ly = p[1] + L.dy;
    const w = L.txt.length * 17.5 + 36, h = 54;
    const x0 = clamp(lx - w / 2, 12, W - w - 12), y0 = clamp(ly - h / 2, 196, H - 220);
    draw.push({ type: 'line', pts: [p, [x0 + w / 2, y0 + h / 2]], stroke: L.col || NAVY, width: 4 });
    const pts = [];
    for (const [cx, cy, a0] of [[x0 + w - 16, y0 + 16, -90], [x0 + w - 16, y0 + h - 16, 0],
      [x0 + 16, y0 + h - 16, 90], [x0 + 16, y0 + 16, 180]]) {
      for (let i = 0; i <= 4; i++) {
        const a = (a0 + i * 22.5) * Math.PI / 180;
        pts.push([cx + Math.cos(a) * 16, cy + Math.sin(a) * 16]);
      }
    }
    draw.push({ type: 'poly', pts, fill: [...(L.col || NAVY).slice(0, 3), 240] });
    draw.push({ type: 'text', x: x0 + w / 2, y: y0 + 38, str: L.txt, size: 30,
      fill: [255, 250, 238, 255], align: 'center', bold: true });
  }
  return draw;
}

function transform(draw, k, cx, cy) {
  const map = (p) => [(p[0] - cx) * k + W / 2, (p[1] - cy) * k + H / 2 + 40];
  return draw.map((d) => {
    const c = { ...d };
    if (c.pts) c.pts = c.pts.map(map);
    if (c.c) { c.c = map(c.c); c.r = d.r * k; }
    if (c.width) c.width = d.width * Math.min(k, 1.6);
    return c;
  });
}
const mapPt = (p, k, cx, cy) => [(p[0] - cx) * k + W / 2, (p[1] - cy) * k + H / 2 + 40];

function header(title, sub) {
  return [
    { type: 'poly', pts: [[0, 0], [W, 0], [W, 188], [0, 188]], fill: [248, 243, 226, 244] },
    { type: 'text', x: W / 2, y: 100, str: title, size: 50,
      fill: NAVY, align: 'center', bold: true },
    { type: 'text', x: W / 2, y: 156, str: sub, size: 32,
      fill: [90, 96, 120, 255], align: 'center' },
  ];
}
function caption(txt) {
  return [
    { type: 'poly', pts: [[0, H - 128], [W, H - 128], [W, H], [0, H]], fill: [248, 243, 226, 244] },
    { type: 'text', x: W / 2, y: H - 64, str: txt, size: 33,
      fill: NAVY, align: 'center', bold: true }];
}
const MAGENTA = [176, 28, 112, 255], TEAL = [0, 120, 130, 255];

function layers(tp, alpha = 0.55) {
  const pose = poseAt(tp);
  return {
    J: articulacionesEnPose(pose),
    draw: [...characterLayer(tp, alpha), ...formaEnPose(pose, 0.96)],
  };
}

function frame(t) {
  const draw = [{ type: 'poly', pts: [[0, 0], [W, 0], [W, H], [0, H]], fill: [248, 243, 226, 255] }];
  if (t < 3.5) { // reposo, ambas capas nombradas
    const tp = 0.3 + t * 0.04;
    const { J, draw: base } = layers(tp);
    draw.push(...base);
    draw.push(...movementLayer(J, [
      { id: 'cintura', txt: 'cintura contorneada', dx: -300, dy: -30, col: MAGENTA },
      { id: 'caderaDer', txt: 'cadera redondeada', dx: 300, dy: 40, col: MAGENTA },
      { id: 'caderaIzq', txt: 'pivotes más juntos', dx: -290, dy: 95, col: RED },
      { id: 'hombroDer', txt: 'pivote = punto anatómico', dx: 265, dy: -95, col: TEAL },
    ]));
    draw.push(...header('Forma + movimiento', 'magenta/turquesa: forma · rojo: pivotes'));
    draw.push(...caption('cada pivote cae en el centro de su anillo'));
  } else if (t < 6.5) { // saludo
    const tp = 0.7 + (t - 3.5) * (2.9 / 3);
    const { J, draw: base } = layers(tp);
    draw.push(...base);
    draw.push(...movementLayer(J, [
      { id: 'hombroDer', txt: 'hombro aparejado', dx: 215, dy: -80, col: TEAL },
      { id: 'codoDer', txt: 'codo aparejado', dx: 215, dy: 45, col: TEAL },
    ]));
    draw.push(...header('Saludo', 'la forma sigue a los pivotes, no se articula sola'));
    draw.push(...caption('contorno de brazo y torso acompañan'));
  } else if (t < 10) { // caminata
    const tp = 5.2 + (t - 6.5) * (4.3 / 3.5);
    const { J, draw: base } = layers(tp);
    draw.push(...base);
    draw.push(...movementLayer(J, [
      { id: 'caderaDer', txt: 'cadera', dx: 235, dy: -55, col: MAGENTA },
      { id: 'rodillaDer', txt: 'rodilla aparejada', dx: 245, dy: 25, col: TEAL },
    ]));
    draw.push(...header('Caminata', 'caderas juntas, muslos sin cruzarse'));
    draw.push(...caption('la silueta redondeada se mantiene al andar'));
  } else if (t < 13) { // acercamiento cintura/cadera, caminata lenta
    const tp = 6.4 + (t - 10) * 0.55;
    const { J, draw: base } = layers(tp, 0.5);
    const cx = J.pelvis[0], cy = J.pelvis[1] - 70;
    const k = 1.25 + smooth(10, 10.7, t) * 0.85;
    draw.push(...transform(base, k, cx, cy));
    const Jz = Object.fromEntries(Object.entries(J).map(([id, p]) => [id, mapPt(p, k, cx, cy)]));
    draw.push(...movementLayer(Jz, [
      { id: 'cintura', txt: 'cintura 0.76 H', dx: -310, dy: -60, col: MAGENTA },
      { id: 'caderaDer', txt: 'cadera 1.10 H', dx: 310, dy: 30, col: MAGENTA },
      { id: 'pelvis', txt: 'pivotes 0.60 H', dx: -300, dy: 150, col: RED },
    ]));
    draw.push(...header('Acercamiento · cintura y cadera', 'contorno de forma sobre la piel'));
    draw.push(...caption('pivotes juntos, silueta ancha y redonda'));
  } else { // cierre: solo forma + esqueleto saludando
    const tp = 10.05 + (t - 13) * 0.95;
    const pose = poseAt(tp);
    const J = articulacionesEnPose(pose);
    draw.push(...formaEnPose(pose, 0.96));
    draw.push(...movementLayer(J));
    draw.push(...header('Solo forma + esqueleto', 'sin el dibujo: contorno y pivotes'));
    draw.push(...caption('MotorSVG · chica joven 4.45 H'));
  }
  return draw;
}

const frames = [];
for (let f = 0; f < FPS * DUR; f++) frames.push(frame(f / FPS));
writeFileSync(`${outDir}/frames.json`, JSON.stringify({ W, H, FPS, frames }));
writeFileSync(`${outDir}/reposo.json`, JSON.stringify({ W, H, FPS, frames: [frame(1.4)] }));
console.log(`OK ${frames.length} fotogramas en ${outDir}`);
