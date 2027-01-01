// Integración del Modelo 2 con la cámara 2.5D y la sala de la
// rama feat/camera-25d-y-sala (PR #8), autorizada por Adolfo para
// copiar y ejecutar en local. El personaje se escala por
// profundidad, se ordena frente/detrás de los muebles según su z,
// apoya los pies en el punto del suelo proyectado y la fase de
// marcha avanza con la distancia recorrida para no deslizarse.
import { Camera25D } from './camera25d.js';
import { Room25D } from './room25d.js';
import { frameDrawListModelo2 } from './personaje-modelo2.js';
import { clamp, smoothstep, easeInOut } from './engine.js';
import { buscarRuta, huellas, sobreCaminable, validarEscena } from './collision25d.js';

export const W = 1080, H = 1920, FPS = 30, DURATION = 15;
const Y_OFF = 120; // baja la sala en el lienzo vertical
const ALTURA_MUNDO = 320; // altura del personaje en unidades de sala
const ALTURA_FUENTE = 1440; // px que ocupa en su lienzo propio
const ANCLA_FUENTE = [540, 1695]; // suela en el lienzo del Modelo 2
const ZANCADA = 85; // px fuente de amplitud de paso en la sala

let _salaCache = null;
export function crearSala() {
  if (_salaCache) return _salaCache;
  const camera = new Camera25D({
    width: W, height: H, position: { x: 0, y: 240, z: -500 },
    pitch: 0.16, focalLength: 1850,
  });
  const room = new Room25D();
  // Destino junto al sofá con la búsqueda de la propia sala.
  const spot = room.findSpot(camera, { near: 'sofa', offset: [255, -170] });
  _salaCache = { camera, room, spot, ruta: null };
  return _salaCache;
}

// Ruta con colisión: entra por la izquierda, cruza la alfombra
// (caminable, no bloquea), rodea la mesa sin empalmar su huella,
// se detiene junto al sofá y luego rodea sofá y lámpara hasta
// quedar detrás del sofá. Ningún tramo atraviesa un bloqueante.
export function rutaSala(spot, room = new Room25D()) {
  if (_salaCache && room === _salaCache.room && _salaCache.ruta) return _salaCache.ruta;
  const inicio = { x: -310, z: 240 };
  const juntoSofa = { x: spot.world.x, z: spot.world.z };
  const trasSofa = { x: 0, z: 880 };
  const leg1 = buscarRuta(room, inicio, juntoSofa) || [inicio, juntoSofa];
  const leg2 = buscarRuta(room, juntoSofa, trasSofa) || [juntoSofa];
  const pts = [...leg1, ...leg2.slice(1)];
  const segs = [];
  let total = 0, distJuntoSofa = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const len = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
    segs.push({ a: pts[i], b: pts[i + 1], len, start: total });
    total += len;
    if (i < leg1.length - 1) distJuntoSofa = total;
  }
  const ruta = { pts, segs, total, distJuntoSofa, leg1, leg2 };
  if (_salaCache && room === _salaCache.room) _salaCache.ruta = ruta;
  return ruta;
}

export function puntoEnRuta(ruta, dist) {
  const d = clamp(dist, 0, ruta.total);
  const seg = ruta.segs.find((s) => d <= s.start + s.len) || ruta.segs.at(-1);
  const f = seg.len ? (d - seg.start) / seg.len : 0;
  return {
    x: seg.a.x + (seg.b.x - seg.a.x) * f,
    z: seg.a.z + (seg.b.z - seg.a.z) * f,
  };
}

// Distancia que recorre el cuerpo en un ciclo completo de marcha
// sin deslizarse: el pie en apoyo retrocede 2*zancada px fuente en
// 0.62 del ciclo de 1.15 s; pasado a unidades de sala da la
// velocidad del cuerpo, y por ciclo, la distancia de zancada.
export const DIST_CICLO = (2 * ZANCADA / (0.62 * 1.15))
  * (ALTURA_MUNDO / ALTURA_FUENTE) * 1.15;

export function estadoEnSala(t) {
  const { room, spot } = crearSala();
  const ruta = rutaSala(spot, room);
  // Dos tramos con pausa junto al sofá: 1-6.5 s y 8-12.5 s.
  const f1 = easeInOut(clamp((t - 1.0) / 5.5, 0, 1));
  const f2 = easeInOut(clamp((t - 8.0) / 4.5, 0, 1));
  const dist = f1 * ruta.distJuntoSofa + f2 * (ruta.total - ruta.distJuntoSofa);
  const pos = puntoEnRuta(ruta, dist);
  const camina = Math.max(
    smoothstep(1.0, 1.4, t) * (1 - smoothstep(6.2, 6.6, t)),
    smoothstep(8.0, 8.4, t) * (1 - smoothstep(12.2, 12.6, t)),
  );
  const saluda = smoothstep(13.0, 13.5, t) * (1 - smoothstep(14.4, 14.9, t));
  return {
    pos, dist, camina, saluda, ruta, spot,
    sobre: sobreCaminable(room, pos.x, pos.z),
    escenaValida: validarEscena(room).ok,
  };
}

const proj = (camera, p) => {
  const s = camera.project(p);
  return [s.x, s.y + Y_OFF];
};
const polyMundo = (camera, pts, fill) => ({
  type: 'poly', pts: pts.map((p) => proj(camera, p)), fill,
});
const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k, c[3]];

function paredesYSuelo(camera, room) {
  const { minX, maxX, minZ, maxZ, height } = room.bounds;
  const draw = [];
  // Pared trasera y laterales (la rama no las dibujaba).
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
  // Ventana y cuadro en la pared trasera para leer la profundidad.
  draw.push(polyMundo(camera, [
    { x: 120, y: 170, z: maxZ }, { x: 430, y: 170, z: maxZ },
    { x: 430, y: 340, z: maxZ }, { x: 120, y: 340, z: maxZ },
  ], [170, 205, 220, 255]));
  draw.push(polyMundo(camera, [
    { x: -430, y: 190, z: maxZ }, { x: -170, y: 190, z: maxZ },
    { x: -170, y: 330, z: maxZ }, { x: -430, y: 330, z: maxZ },
  ], [190, 150, 120, 255]));
  // Suelo y rejilla de la cámara.
  draw.push(polyMundo(camera, [
    { x: minX, y: 0, z: minZ }, { x: maxX, y: 0, z: minZ },
    { x: maxX, y: 0, z: maxZ }, { x: minX, y: 0, z: maxZ },
  ], [214, 188, 158, 255]));
  for (const g of camera.gridDrawList({
    step: 100, halfX: 550, zMin: minZ, zMax: maxZ,
    color: [180, 155, 125, 110], axisColor: [180, 155, 125, 110], width: 1.5,
  })) {
    draw.push({ ...g, pts: g.pts.map(([x, y]) => [x, y + Y_OFF]) });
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
  const draw = [cara([4, 5, 6, 7], 1.0)]; // superior
  if (f.h > 10) {
    draw.push(cara([0, 1, 5, 4], 0.82)); // frontal
    draw.push(cara(f.x < 0 ? [1, 2, 6, 5] : [3, 0, 4, 7], 0.68)); // lateral
  }
  // Detalles en el plano frontal para leer cada mueble.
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
  }
  return draw;
}

// Personaje transformado: se quitan fondo, sombra, guiones,
// paneles y textos de su lienzo; el resto se escala por la
// profundidad y se ancla por la suela al punto del suelo.
export function personajeEnSala(camera, pos, t, estado) {
  const screen = camera.project({ x: pos.x, y: 0, z: pos.z });
  const k = screen.scale * ALTURA_MUNDO / ALTURA_FUENTE;
  const ax = screen.x, ay = screen.y + Y_OFF;
  const ts = 4.3 + (estado.dist / DIST_CICLO) * 1.15;
  const fuente = frameDrawListModelo2(
    estado.camina > 0.01 ? ts : 0.5 + t * 0.05,
    {
      forma: false, nodos: false,
      poseOpts: {
        zancada: ZANCADA,
        caminata: estado.camina,
        saludo: estado.saluda,
      },
    },
  );
  const draw = [];
  // Sombra elíptica en el suelo proyectado.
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
    if (alpha < 250) continue; // paneles y etiquetas de la demo
    if (d.type === 'poly' && d.pts.length === 4
      && d.pts[0][0] === 0 && d.pts[0][1] === 0) continue; // fondo
    if (d.fill && d.fill[0] === 226 && d.fill[1] === 226) continue; // sombra
    if (d.stroke && d.stroke[0] === 205) continue; // guiones del suelo
    if (d.type === 'circle' && d.c[0] < 430 && d.c[1] < 560) continue;
    if (d.pts) {
      const xs = d.pts.map((p) => p[0]), ys = d.pts.map((p) => p[1]);
      // Paneles de acercamiento y etiquetas de la demo del Modelo 2.
      if (Math.max(...xs) < 430 && Math.max(...ys) < 560) continue;
      if (Math.min(...ys) > 1680) continue;
    }
    const map = ([x, y]) => [ax + (x - ANCLA_FUENTE[0]) * k,
      ay + (y - ANCLA_FUENTE[1]) * k];
    if (d.type === 'circle') {
      draw.push({ ...d, c: map(d.c), r: d.r * k, width: (d.width || 4) * k });
    } else {
      draw.push({
        ...d, pts: d.pts.map(map),
        width: d.width ? Math.max(1, d.width * k) : d.width,
      });
    }
  }
  return { draw, screen: { x: ax, y: ay, scale: screen.scale }, k };
}

export function frameSalaModelo2(t) {
  const { camera, room, spot } = crearSala();
  const estado = estadoEnSala(t);
  const draw = [];
  draw.push({ type: 'poly', pts: [[0, 0], [W, 0], [W, H], [0, H]], fill: [247, 243, 234, 255] });
  draw.push(...paredesYSuelo(camera, room));
  // Alfombra sobre el suelo, antes que todo lo demás.
  const alfombra = room.getFurniture('alfombra');
  draw.push(...muebleDrawList(camera, alfombra));
  // Muebles y personaje ordenados por profundidad, de atrás adelante.
  const items = room.furniture
    .filter((f) => f.id !== 'alfombra')
    .map((f) => ({ z: f.z, draw: muebleDrawList(camera, f) }));
  const personaje = personajeEnSala(camera, estado.pos, t, estado);
  items.push({ z: estado.pos.z, draw: personaje.draw });
  items.sort((a, b) => b.z - a.z);
  for (const item of items) draw.push(...item.draw);
  // Huellas de colisión visibles al inicio y al rodear el sofá:
  // rojo bloquea, verde caminable (alfombra).
  if (t < 3.2 || (t > 7.6 && t < 10.5)) {
    for (const h of huellas(room)) {
      const pts = [
        { x: h.minX, y: 2, z: h.minZ }, { x: h.maxX, y: 2, z: h.minZ },
        { x: h.maxX, y: 2, z: h.maxZ }, { x: h.minX, y: 2, z: h.maxZ },
      ].map((p) => proj(camera, p));
      draw.push({
        type: 'poly', pts,
        fill: h.walkable ? [90, 180, 110, 90] : [220, 70, 60, 90],
        stroke: h.walkable ? [60, 150, 85, 255] : [200, 45, 40, 255], width: 3,
      });
    }
    // Ruta calculada sobre el suelo.
    const rutaPts = estado.ruta.pts.map((p) => proj(camera, { x: p.x, y: 3, z: p.z }));
    for (let i = 0; i < rutaPts.length - 1; i++) {
      draw.push({ type: 'line', pts: [rutaPts[i], rutaPts[i + 1]], stroke: [40, 90, 200, 255], width: 5 });
    }
  }

  draw.push({
    type: 'text', x: W / 2, y: 130, str: 'Modelo 2 en la sala 2.5D',
    size: 52, fill: [74, 44, 40, 255], align: 'center', bold: true,
  });
  draw.push({
    type: 'text', x: W / 2, y: 188,
    str: 'colisión: huellas que no se empalman · alfombra caminable',
    size: 32, fill: [130, 100, 90, 255], align: 'center',
  });
  const fase = t < 1 ? 'Rojo bloquea, verde se camina'
    : t < 4 ? 'Cruza la alfombra y rodea la mesa'
      : t < 6.6 ? 'Junto al sofá, sin atravesar'
        : t < 8 ? 'Pausa junto al sofá'
          : t < 12.6 ? 'Rodea sofá y lámpara'
            : t < 13 ? 'Detrás del sofá' : 'Saluda tras rodear los muebles';
  draw.push({
    type: 'poly',
    pts: [[90, 1690], [W - 90, 1690], [W - 90, 1814], [90, 1814]],
    fill: [74, 44, 40, 235],
  });
  draw.push({
    type: 'text', x: W / 2, y: 1752, str: fase, size: 42,
    fill: [255, 248, 240, 255], align: 'center', bold: true,
  });
  draw.push({
    type: 'text', x: W / 2, y: 1798,
    str: `z ${Math.round(estado.pos.z)}${estado.sobre ? ' · sobre la alfombra' : ''} · sin empalmar huellas`,
    size: 30, fill: [245, 220, 210, 255], align: 'center',
  });
  return draw;
}
