// Video de inspección: pivotes y esqueleto de la chica joven.
// Uso: node tools/render-esqueleto.mjs [directorio-salida]
// Reutiliza frameDrawList/poseAt de personaje-chica.js (proporciones
// corregidas 4.45 H) y superpone los huesos reales del esqueleto:
// cada pivote es jointPos() del hueso (muñeca/tobillo: extremo del
// antebrazo/pantorrilla), así rota exactamente en su sitio.
import { mkdirSync, writeFileSync } from 'node:fs';
import { frameDrawList, poseAt, PUNTOS, W, H, FPS } from '../src/personaje-chica.js';

const DUR = 15;
const outDir = process.argv[2]
  || new URL('../personajes/chica-joven/render-esqueleto', import.meta.url).pathname;
mkdirSync(outDir, { recursive: true });

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Posiciones mundiales de cada pivote en el tiempo de pose tp.
function joints(tp) {
  const { sk, bobY } = poseAt(tp);
  const b = (id) => sk.get(id);
  const jp = (id) => { const p = b(id).jointPos(); return [p[0], p[1] + bobY]; };
  const end = (id, bind) => { const p = b(id).worldTransform().apply(bind); return [p[0], p[1] + bobY]; };
  return {
    cabeza: jp('head'), cuello: jp('neck'), pecho: jp('chest'),
    cintura: jp('spine'), pelvis: jp('pelvis'),
    hombroDer: jp('shN'), codoDer: jp('elN'), munecaDer: end('elN', PUNTOS.wrN),
    hombroIzq: jp('shF'), codoIzq: jp('elF'), munecaIzq: end('elF', PUNTOS.wrF),
    caderaDer: jp('hipN'), rodillaDer: jp('kneeN'), tobilloDer: end('kneeN', PUNTOS.ankN),
    caderaIzq: jp('hipF'), rodillaIzq: jp('kneeF'), tobilloIzq: end('kneeF', PUNTOS.ankF),
  };
}
const BONES = [
  ['cabeza', 'cuello'], ['cuello', 'pecho'], ['pecho', 'cintura'],
  ['cintura', 'pelvis'], ['cuello', 'hombroDer'], ['cuello', 'hombroIzq'],
  ['hombroDer', 'codoDer'], ['codoDer', 'munecaDer'],
  ['hombroIzq', 'codoIzq'], ['codoIzq', 'munecaIzq'],
  ['pelvis', 'caderaDer'], ['pelvis', 'caderaIzq'],
  ['caderaDer', 'rodillaDer'], ['rodillaDer', 'tobilloDer'],
  ['caderaIzq', 'rodillaIzq'], ['rodillaIzq', 'tobilloIzq'],
];
const MAIN = ['cuello', 'hombroDer', 'codoDer', 'munecaDer', 'hombroIzq',
  'codoIzq', 'munecaIzq', 'pelvis', 'caderaDer', 'rodillaDer', 'tobilloDer',
  'caderaIzq', 'rodillaIzq', 'tobilloIzq'];

// Personaje semitransparente: fuera textos, paneles y corazones de la demo.
function characterLayer(tp, alpha) {
  const out = [];
  for (const d of frameDrawList(tp)) {
    if (d.type === 'text') continue;
    const fill = d.fill || d.stroke;
    if (fill && ((fill[0] === 40 && fill[1] === 44) || (fill[0] === 74 && fill[1] === 52)
      || (fill[0] === 224 && fill[1] === 84)
      || (fill[0] === 90 && fill[1] === 100 && fill[2] === 130))) continue; // paneles/corazones
    // Vista de pesos y acercamiento del tenis de la demo: fuera.
    const ptsAll = d.pts || [d.c];
    const inRect = (x0, y0, x1, y1) => ptsAll.every((p) => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1);
    if (d.type === 'circle' && inRect(20, 910, 420, 1320)) continue;
    if (inRect(600, 910, 1060, 1310) && fill
      && ((fill[0] > 240 && fill[1] > 240) || (fill[1] > 150 && fill[0] < 90))) continue;
    if (d.type === 'poly' && d.pts.length === 4 && d.pts[0][0] === 0 && d.pts[0][1] === 0) continue; // fondo
    const c = { ...d };
    if (c.fill) c.fill = [...c.fill.slice(0, 3), (c.fill[3] ?? 255) * alpha];
    if (c.stroke) c.stroke = [...c.stroke.slice(0, 3), (c.stroke[3] ?? 255) * alpha];
    out.push(c);
  }
  return out;
}

const NAVY = [24, 42, 92, 255], RED = [214, 40, 57, 255], WHITE = [255, 255, 255, 255];
function skeletonLayer(J, { labels = [], pivotR = 15, boneW = 8 } = {}) {
  const draw = [];
  for (const [a, b] of BONES) {
    draw.push({ type: 'line', pts: [J[a], J[b]], stroke: WHITE, width: boneW + 7 });
    draw.push({ type: 'line', pts: [J[a], J[b]], stroke: NAVY, width: boneW });
  }
  for (const id of ['cabeza', 'pecho', 'cintura']) {
    draw.push({ type: 'circle', c: J[id], r: pivotR * 0.62, fill: WHITE, stroke: NAVY, width: 5 });
    draw.push({ type: 'circle', c: J[id], r: 3.5, fill: NAVY });
  }
  for (const id of MAIN) {
    draw.push({ type: 'circle', c: J[id], r: pivotR, fill: WHITE, stroke: RED, width: 6 });
    draw.push({ type: 'circle', c: J[id], r: 4.5, fill: RED });
  }
  for (const L of labels) {
    const p = J[L.id];
    const lx = p[0] + L.dx, ly = p[1] + L.dy;
    const w = L.txt.length * 17.5 + 34, h = 52;
    draw.push({ type: 'line', pts: [p, [lx, ly]], stroke: NAVY, width: 4 });
    const x0 = clamp(lx - w / 2, 12, W - w - 12), y0 = clamp(ly - h / 2, 190, H - 210);
    const pts = [];
    for (const [cx, cy, a0] of [[x0 + w - 16, y0 + 16, -90], [x0 + w - 16, y0 + h - 16, 0],
      [x0 + 16, y0 + h - 16, 90], [x0 + 16, y0 + 16, 180]]) {
      for (let i = 0; i <= 4; i++) {
        const a = (a0 + i * 22.5) * Math.PI / 180;
        pts.push([cx + Math.cos(a) * 16, cy + Math.sin(a) * 16]);
      }
    }
    draw.push({ type: 'poly', pts, fill: [24, 42, 92, 238] });
    draw.push({ type: 'text', x: x0 + w / 2, y: y0 + 37, str: L.txt, size: 30,
      fill: [255, 250, 238, 255], align: 'center', bold: true });
  }
  return draw;
}

function transform(draw, k, cx, cy) {
  // Escala k alrededor del centro de pantalla llevando (cx,cy) al centro.
  const map = (p) => [(p[0] - cx) * k + W / 2, (p[1] - cy) * k + H / 2 + 60];
  return draw.map((d) => {
    const c = { ...d };
    if (c.pts) c.pts = c.pts.map(map);
    if (c.c) { c.c = map(c.c); c.r = d.r * k; }
    if (c.width) c.width = d.width * Math.min(k, 1.7);
    return c;
  });
}
const mapPt = (p, k, cx, cy) => [(p[0] - cx) * k + W / 2, (p[1] - cy) * k + H / 2 + 60];

const REST_LABELS = [
  { id: 'cuello', txt: 'cuello', dx: -215, dy: -10 },
  { id: 'hombroIzq', txt: 'hombro izq.', dx: -250, dy: -46 },
  { id: 'hombroDer', txt: 'hombro der.', dx: 250, dy: -46 },
  { id: 'codoIzq', txt: 'codo izq.', dx: -235, dy: 6 },
  { id: 'codoDer', txt: 'codo der.', dx: 235, dy: 6 },
  { id: 'munecaIzq', txt: 'muñeca izq.', dx: -245, dy: 34 },
  { id: 'munecaDer', txt: 'muñeca der.', dx: 245, dy: 34 },
  { id: 'pelvis', txt: 'pelvis', dx: -230, dy: -58 },
  { id: 'caderaIzq', txt: 'cadera izq.', dx: -255, dy: 52 },
  { id: 'caderaDer', txt: 'cadera der.', dx: 255, dy: 52 },
  { id: 'rodillaIzq', txt: 'rodilla izq.', dx: -245, dy: 4 },
  { id: 'rodillaDer', txt: 'rodilla der.', dx: 245, dy: 4 },
  { id: 'tobilloIzq', txt: 'tobillo izq.', dx: -250, dy: 30 },
  { id: 'tobilloDer', txt: 'tobillo der.', dx: 250, dy: 30 },
];

function header(title, sub) {
  return [
    { type: 'poly', pts: [[0, 0], [W, 0], [W, 188], [0, 188]], fill: [248, 243, 226, 242] },
    { type: 'text', x: W / 2, y: 104, str: title, size: 52,
      fill: [24, 42, 92, 255], align: 'center', bold: true },
    { type: 'text', x: W / 2, y: 158, str: sub, size: 33,
      fill: [90, 96, 120, 255], align: 'center' },
  ];
}
function caption(txt) {
  return [
    { type: 'poly', pts: [[0, H - 128], [W, H - 128], [W, H], [0, H]], fill: [248, 243, 226, 242] },
    { type: 'text', x: W / 2, y: H - 64, str: txt, size: 34,
    fill: [24, 42, 92, 255], align: 'center', bold: true }];
}

function frame(t) {
  const draw = [{ type: 'poly', pts: [[0, 0], [W, 0], [W, H], [0, H]], fill: [248, 243, 226, 255] }];
  if (t < 3) { // reposo nombrado
    const tp = 0.3 + t * 0.05;
    draw.push(...characterLayer(tp, 0.5));
    draw.push(...skeletonLayer(joints(tp), { labels: REST_LABELS }));
    draw.push(...header('Pivotes y esqueleto', 'reposo · proporciones corregidas 4.45 H'));
    draw.push(...caption('cada círculo rojo es un pivote, dentro de la silueta'));
  } else if (t < 6) { // saludo
    const tp = 0.7 + (t - 3) * (2.9 / 3);
    draw.push(...characterLayer(tp, 0.5));
    draw.push(...skeletonLayer(joints(tp), { labels: [
      { id: 'hombroDer', txt: 'hombro', dx: 190, dy: -70 },
      { id: 'codoDer', txt: 'codo', dx: 200, dy: 30 },
      { id: 'munecaDer', txt: 'muñeca', dx: 185, dy: -56 },
    ] }));
    draw.push(...header('Saludo', 'hombro y codo rotan en su pivote'));
    draw.push(...caption('la extremidad gira sin desplazarse de su sitio'));
  } else if (t < 9.5) { // caminata
    const tp = 5.2 + (t - 6) * (4.3 / 3.5);
    draw.push(...characterLayer(tp, 0.5));
    draw.push(...skeletonLayer(joints(tp), { labels: [
      { id: 'caderaDer', txt: 'cadera', dx: 215, dy: -40 },
      { id: 'rodillaDer', txt: 'rodilla', dx: 225, dy: 16 },
      { id: 'tobilloDer', txt: 'tobillo', dx: 220, dy: 46 },
    ] }));
    draw.push(...header('Caminata', 'cadera, rodilla y tobillo en su pivote'));
    draw.push(...caption('sin compensación de tobillo: la zancada cabe'));
  } else if (t < 11.5) { // acercamiento hombro/codo (saludo otra vez)
    const tp = 1.5 + (t - 9.5) * 0.75;
    const J = joints(tp);
    const cx = (J.hombroDer[0] + J.codoDer[0]) / 2, cy = (J.hombroDer[1] + J.codoDer[1]) / 2;
    const k = 1.15 + smooth(9.5, 10.1, t) * 0.6;
    draw.push(...transform(characterLayer(tp, 0.42), k, cx, cy));
    const Jz = Object.fromEntries(Object.entries(J).map(([id, p]) => [id, mapPt(p, k, cx, cy)]));
    draw.push(...skeletonLayer(Jz, { pivotR: 19, boneW: 10, labels: [
      { id: 'hombroDer', txt: 'hombro', dx: -215, dy: -60 },
      { id: 'codoDer', txt: 'codo', dx: 205, dy: 66 },
      { id: 'munecaDer', txt: 'muñeca', dx: 190, dy: -70 },
    ] }));
    draw.push(...header('Acercamiento · brazo', 'hombro → codo → muñeca'));
    draw.push(...caption('el centro rojo no se mueve: ahí rota'));
  } else if (t < 13.5) { // acercamiento pierna (caminata otra vez)
    const tp = 6.1 + (t - 11.5) * 1.0;
    const J = joints(tp);
    const cx = (J.caderaDer[0] + J.tobilloDer[0]) / 2, cy = (J.caderaDer[1] + J.tobilloDer[1]) / 2;
    const k = 1.15 + smooth(11.5, 12.1, t) * 0.55;
    draw.push(...transform(characterLayer(tp, 0.42), k, cx, cy));
    const Jz = Object.fromEntries(Object.entries(J).map(([id, p]) => [id, mapPt(p, k, cx, cy)]));
    draw.push(...skeletonLayer(Jz, { pivotR: 19, boneW: 10, labels: [
      { id: 'caderaDer', txt: 'cadera', dx: 220, dy: -52 },
      { id: 'rodillaDer', txt: 'rodilla', dx: 230, dy: 20 },
      { id: 'tobilloDer', txt: 'tobillo', dx: 225, dy: 52 },
    ] }));
    draw.push(...header('Acercamiento · pierna', 'cadera → rodilla → tobillo'));
    draw.push(...caption('pivotes dentro de la silueta al flexionar'));
  } else { // solo esqueleto, cierre saludando
    const tp = 10.05 + (t - 13.5) * 1.05;
    draw.push(...skeletonLayer(joints(tp), { pivotR: 17, boneW: 9 }));
    draw.push(...header('Solo el esqueleto', 'el mismo movimiento, sin el dibujo'));
    draw.push(...caption('MotorSVG · chica joven 4.45 H'));
  }
  return draw;
}

const frames = [];
for (let f = 0; f < FPS * DUR; f++) frames.push(frame(f / FPS));
writeFileSync(`${outDir}/frames.json`, JSON.stringify({ W, H, FPS, frames }));
writeFileSync(`${outDir}/reposo.json`,
  JSON.stringify({ W, H, FPS, frames: [frame(1.2)] }));
console.log(`OK ${frames.length} fotogramas en ${outDir}`);
