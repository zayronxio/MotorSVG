// Escena completa: dos personas bailando en la sala 2.5D con
// MotorSVG. Modelo 2 femenino y chica joven, cada una con su
// esqueleto, IK, piel/ropa deformables, curvas dinámicas y física
// secundaria de cabello y bajos. Bailan en contrafase sobre la
// alfombra (caminable), sin empalmar huellas de muebles, con orden
// por profundidad. Sin perfil: vista frontal 3/4 del motor; el
// giro final es balanceo y espejo, no espalda fingida.
import { crearSala } from './scene25d.js';
import { frameDrawListModelo2 } from './personaje-modelo2.js';
import { frameDrawList as frameChica } from './personaje-chica.js';
import { puntoLibre } from './collision25d.js';
import { clamp, smoothstep } from './engine.js';

export const W = 1080, H = 1920, FPS = 30, DURATION = 24;
const Y_OFF = 120;
const ALTURA_MUNDO = 345, ALTURA_FUENTE = 1440;
const ANCLA = [540, 1695]; // suela en el lienzo fuente de ambas

const proj = (camera, p) => {
  const s = camera.project(p);
  return [s.x, s.y + Y_OFF];
};
const polyMundo = (camera, pts, fill) => ({
  type: 'poly', pts: pts.map((p) => proj(camera, p)), fill,
});
const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k, c[3]];

function salaDrawList(camera, room, t) {
  const { minX, maxX, minZ, maxZ, height } = room.bounds;
  const draw = [];
  draw.push({ type: 'poly', pts: [[0, 0], [W, 0], [W, H], [0, H]], fill: [247, 243, 234, 255] });
  draw.push(polyMundo(camera, [
    { x: minX, y: 0, z: maxZ }, { x: maxX, y: 0, z: maxZ },
    { x: maxX, y: height, z: maxZ }, { x: minX, y: height, z: maxZ },
  ], [238, 226, 208, 255]));
  draw.push(polyMundo(camera, [
    { x: minX, y: 0, z: minZ }, { x: minX, y: 0, z: maxZ },
    { x: minX, y: height, z: maxZ }, { x: minX, y: height, z: minZ },
  ], [226, 210, 188, 255]));
  draw.push(polyMundo(camera, [
    { x: maxX, y: 0, z: maxZ }, { x: maxX, y: 0, z: minZ },
    { x: maxX, y: height, z: minZ }, { x: maxX, y: height, z: maxZ },
  ], [232, 216, 196, 255]));
  // Ventana con luz de tarde y cuadro.
  draw.push(polyMundo(camera, [
    { x: 120, y: 170, z: maxZ }, { x: 430, y: 170, z: maxZ },
    { x: 430, y: 340, z: maxZ }, { x: 120, y: 340, z: maxZ },
  ], [252, 205, 150, 255]));
  draw.push(polyMundo(camera, [
    { x: -430, y: 190, z: maxZ }, { x: -170, y: 190, z: maxZ },
    { x: -170, y: 330, z: maxZ }, { x: -430, y: 330, z: maxZ },
  ], [190, 150, 120, 255]));
  draw.push(polyMundo(camera, [
    { x: minX, y: 0, z: minZ }, { x: maxX, y: 0, z: minZ },
    { x: maxX, y: 0, z: maxZ }, { x: minX, y: 0, z: maxZ },
  ], [214, 188, 158, 255]));
  for (const g of camera.gridDrawList({
    step: 100, halfX: 550, zMin: minZ, zMax: maxZ,
    color: [180, 155, 125, 110], axisColor: [180, 155, 125, 110], width: 1.5,
  })) draw.push({ ...g, pts: g.pts.map(([x, y]) => [x, y + Y_OFF]) });
  // Guirnalda de focos de fiesta sobre la pared trasera.
  for (let i = 0; i <= 12; i++) {
    const x = -480 + i * 80;
    const y = 352 - Math.sin((i / 12) * Math.PI) * 26;
    const p = proj(camera, { x, y, z: maxZ - 6 });
    const cols = [[240, 120, 90, 255], [250, 200, 90, 255],
      [110, 190, 170, 255], [240, 150, 190, 255]];
    const pulso = 0.75 + 0.25 * Math.sin(t * Math.PI * 4 + i * 1.7);
    draw.push({ type: 'circle', c: p, r: 11 * pulso, fill: cols[i % 4] });
  }
  return draw;
}

function muebleDrawList(camera, f) {
  const x0 = f.x - f.w / 2, x1 = f.x + f.w / 2;
  const z0 = f.z - f.d / 2, z1 = f.z + f.d / 2;
  const y0 = f.y, y1 = f.y + f.h;
  const c = [
    { x: x0, y: y0, z: z0 }, { x: x1, y: y0, z: z0 },
    { x: x1, y: y0, z: z1 }, { x: x0, y: y0, z: z1 },
    { x: x0, y: y1, z: z0 }, { x: x1, y: y1, z: z0 },
    { x: x1, y: y1, z: z1 }, { x: x0, y: y1, z: z1 },
  ];
  const cara = (ids, k) => polyMundo(camera, ids.map((i) => c[i]), shade(f.color, k));
  const draw = [cara([4, 5, 6, 7], 1.0)];
  if (f.h > 10) {
    draw.push(cara([0, 1, 5, 4], 0.82));
    draw.push(cara(f.x < 0 ? [1, 2, 6, 5] : [3, 0, 4, 7], 0.68));
  }
  const frente = (fx0, fy0, fx1, fy1, col) => polyMundo(camera, [
    { x: fx0, y: fy0, z: z0 - 1 }, { x: fx1, y: fy0, z: z0 - 1 },
    { x: fx1, y: fy1, z: z0 - 1 }, { x: fx0, y: fy1, z: z0 - 1 },
  ], col);
  if (f.id === 'sofa') {
    draw.push(frente(x0 + 18, 70, -12, 132, shade(f.color, 1.12)));
    draw.push(frente(12, 70, x1 - 18, 132, shade(f.color, 1.12)));
    draw.push(frente(x0 + 8, 34, x1 - 8, 66, shade(f.color, 0.95)));
  } else if (f.id === 'estanteria') {
    for (let i = 0; i < 3; i++) {
      const yb = 30 + i * 82;
      draw.push(frente(x0 + 10, yb, x1 - 10, yb + 8, shade(f.color, 0.7)));
      for (let b = 0; b < 4; b++) {
        const bx = x0 + 18 + b * 32;
        draw.push(frente(bx, yb + 8, bx + 20, yb + 62,
          [[180, 90, 80, 255], [90, 140, 160, 255], [200, 170, 90, 255], [120, 160, 110, 255]][(b + i) % 4]));
      }
    }
  } else if (f.id === 'lampara') {
    draw.push(frente(f.x - 42, 170, f.x + 42, 240, [245, 215, 150, 255]));
    draw.push(frente(f.x - 5, 0, f.x + 5, 170, [120, 100, 80, 255]));
  } else if (f.id === 'mesa') {
    draw.push(frente(x0 + 12, 0, x0 + 26, 58, shade(f.color, 0.65)));
    draw.push(frente(x1 - 26, 0, x1 - 12, 58, shade(f.color, 0.65)));
    // Bocina sobre la mesa: de ahí sale la música.
    draw.push(frente(-34, 65, 34, 128, [60, 58, 72, 255]));
    draw.push(frente(-22, 76, 22, 118, [90, 88, 105, 255]));
  }
  return draw;
}

// Transforma la lista de dibujo fuente del personaje a la sala:
// fuera fondo, suelo, paneles y textos; escala por profundidad,
// ancla por la suela, espejo opcional y balanceo alrededor de pies.
function personajeEnBaile(camera, pos, fuente, espejo, balanceo) {
  const screen = camera.project({ x: pos.x, y: 0, z: pos.z });
  const k = screen.scale * ALTURA_MUNDO / ALTURA_FUENTE;
  const ax = screen.x, ay = screen.y + Y_OFF;
  const cosB = Math.cos(balanceo), sinB = Math.sin(balanceo);
  const map = ([x, y]) => {
    const lx = (x - ANCLA[0]) * k * espejo;
    const ly = (y - ANCLA[1]) * k;
    return [ax + lx * cosB - ly * sinB, ay + lx * sinB + ly * cosB];
  };
  const draw = [];
  const sombra = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    sombra.push([ax + Math.cos(a) * 95 * screen.scale * 0.55,
      ay + Math.sin(a) * 14 * screen.scale * 0.55]);
  }
  draw.push({ type: 'poly', pts: sombra, fill: [120, 95, 70, 90] });
  for (const d of fuente) {
    if (d.type === 'text') continue;
    const alpha = (d.fill || d.stroke || [0, 0, 0, 255])[3];
    if (alpha < 250) continue;
    if (d.type === 'poly' && d.pts.length === 4
      && d.pts[0][0] === 0 && d.pts[0][1] === 0) continue;
    if (d.fill && d.fill[0] === 238 && d.fill[1] === 204) continue; // suelo chica
    if (d.stroke && d.stroke[0] === 214 && d.stroke[1] === 178) continue;
    if (d.pts) {
      const ys = d.pts.map((p) => p[1]);
      if (Math.min(...ys) > 1680) continue; // etiquetas de demo
      if (Math.max(...ys) < 200 && Math.max(...d.pts.map((p) => p[0])) < 430) continue;
    }
    if (d.type === 'circle') {
      draw.push({ ...d, c: map(d.c), r: d.r * k, width: (d.width || 4) * k });
    } else if (d.pts) {
      draw.push({
        ...d, pts: d.pts.map(map),
        width: d.width ? Math.max(1, d.width * k) : d.width,
      });
    }
  }
  return draw;
}

// Posiciones de baile sobre la alfombra, frente a la mesa: el
// desplazamiento lateral sigue el paso y nunca entra en huellas
// bloqueantes (se verifica con puntoLibre en las pruebas).
export function posicionesBaile(t) {
  const entra = smoothstep(0, 2, t);
  const s = Math.sin(Math.PI * 2 * t);
  const acerca = smoothstep(19.5, 20.5, t) * (1 - smoothstep(23, 24, t));
  const sep = 118 - 38 * acerca;
  return {
    a: { x: -sep + 30 * s * entra, z: 285 },
    b: { x: sep - 30 * s * entra, z: 315 },
    baile: clamp(entra, 0, 1),
  };
}

export function frameBailePareja(t) {
  const { camera, room } = crearSala();
  const { a, b, baile } = posicionesBaile(t);
  const draw = salaDrawList(camera, room, t);
  const alfombra = room.getFurniture('alfombra');
  draw.push(...muebleDrawList(camera, alfombra));
  const balanceo = 0.045 * Math.sin(Math.PI * 2 * t);
  const fuenteA = frameDrawListModelo2(t, {
    forma: false, nodos: false, poseOpts: { baile, fase: 0 },
  });
  const fuenteB = frameChica(t, {
    paneles: false, poseOpts: { baile, fase: Math.PI },
  });
  const items = room.furniture
    .filter((f) => f.id !== 'alfombra')
    .map((f) => ({ z: f.z, draw: muebleDrawList(camera, f) }));
  items.push({ z: a.z, draw: personajeEnBaile(camera, a, fuenteA, 1, balanceo) });
  items.push({ z: b.z, draw: personajeEnBaile(camera, b, fuenteB, 1, -balanceo) });
  items.sort((x, y) => y.z - x.z);
  for (const item of items) draw.push(...item.draw);
  // Notas musicales flotando desde la bocina.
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
  draw.push({ type: 'text', x: W / 2, y: 190, str: 'con MotorSVG · esqueleto, ropa y cabello vivos',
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
    str: 'colisión respetada · orden por profundidad · 120 bpm',
    size: 30, fill: [245, 220, 210, 255], align: 'center' });
  return draw;
}

export function baileSinEmpalmar(t) {
  const { room } = crearSala();
  const { a, b } = posicionesBaile(t);
  return puntoLibre(room, a.x, a.z) && puntoLibre(room, b.x, b.z);
}
