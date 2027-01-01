// Demo ajuste fino hombros/cadera/piernas: reposo y saludo con el
// esqueleto de forma superpuesto, guías de la curva de la cadera
// (inicio en rodilla, máximo 15% de H bajo el pivote, bajada
// pronunciada al 8% de H arriba del pivote) y panel de perfil de
// la curva; caminata limpia y cierre.
// Uso: node tools/render-ajuste-fino.mjs [directorio-salida]
import { mkdirSync, writeFileSync } from 'node:fs';
import {
  frameDrawList, poseAt, formaHalf, CURVA_CADERA, FICHA, W, H, FPS, DURATION,
} from '../src/personaje-chica.js';

const outDir = process.argv[2]
  || new URL('../personajes/chica-joven/render-ajuste-fino', import.meta.url).pathname;
mkdirSync(outDir, { recursive: true });
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const S = FICHA.Hpx / 100;
const yPx = (yFicha, bobY) => FICHA.origen[1] + yFicha * S + bobY;

function roundedRect(x, y, w, h, r) {
  const pts = [];
  for (const [cx, cy, a0] of [[x + w - r, y + r, -90], [x + w - r, y + h - r, 0],
    [x + r, y + h - r, 90], [x + r, y + r, 180]]) {
    for (let i = 0; i <= 6; i++) {
      const a = (a0 + i * 15) * Math.PI / 180;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  }
  return pts;
}

// Guías horizontales sobre el cuerpo + panel de perfil de la curva.
function guiasCadera(t, alpha) {
  if (alpha < 0.03) return [];
  const { bobY } = poseAt(t);
  const draw = [];
  const guias = [
    { y: CURVA_CADERA.bajadaY, txt: '8% arriba · bajada', col: [230, 126, 34], dy: -30 },
    { y: CURVA_CADERA.pivoteY, txt: 'pivote cadera', col: [0, 150, 160], dy: -6 },
    { y: CURVA_CADERA.maxY, txt: 'máx 15% abajo', col: [214, 40, 140] },
    { y: CURVA_CADERA.rodillaY, txt: 'rodilla · inicio curva', col: [52, 96, 180] },
  ];
  for (const g of guias) {
    const y = yPx(g.y, bobY);
    const half = formaHalf(g.y);
    draw.push({ type: 'line',
      pts: [[FICHA.origen[0] - half - 46, y], [FICHA.origen[0] + half + 46, y]],
      stroke: [...g.col, 255 * alpha], width: 5 });
    draw.push({ type: 'circle', c: [FICHA.origen[0] + half, y], r: 11,
      fill: [...g.col, 255 * alpha] });
    draw.push({ type: 'text', x: FICHA.origen[0] + half + 58, y: y + 10 + (g.dy || 0),
      str: g.txt, size: 27, fill: [74, 52, 24, 255 * alpha], bold: true });
  }
  // Panel de perfil: semiancho (x) contra altura (y), cintura a rodilla.
  const px = 28, py = 252, pw = 336, ph = 560;
  draw.push({ type: 'poly', pts: roundedRect(px, py, pw, ph, 30),
    fill: [40, 44, 60, 240 * alpha] });
  draw.push({ type: 'text', x: px + pw / 2, y: py + 46, str: 'Curva de la cadera',
    size: 29, fill: [252, 246, 230, 255 * alpha], align: 'center', bold: true });
  const y0 = 204, y1 = 352, h0 = 96, h1 = 176;
  const mapX = (half) => px + 56 + ((half - h0) / (h1 - h0)) * (pw - 104);
  const mapY = (y) => py + 78 + ((y - y0) / (y1 - y0)) * (ph - 150);
  const curva = [];
  for (let y = y0; y <= y1; y += 3) curva.push([mapX(formaHalf(y)), mapY(y)]);
  draw.push({ type: 'line', pts: curva, stroke: [255, 110, 190, 255 * alpha], width: 7 });
  for (const g of guias) {
    const cy = mapY(g.y), cx = mapX(formaHalf(g.y));
    draw.push({ type: 'line', pts: [[px + 44, cy], [px + pw - 36, cy]],
      stroke: [...g.col, 170 * alpha], width: 3 });
    draw.push({ type: 'circle', c: [cx, cy], r: 10, fill: [...g.col, 255 * alpha] });
  }
  draw.push({ type: 'text', x: px + pw / 2, y: py + ph - 58,
    str: 'rodilla → progresiva → máx', size: 24,
    fill: [210, 216, 235, 255 * alpha], align: 'center' });
  draw.push({ type: 'text', x: px + pw / 2, y: py + ph - 24,
    str: 'bajada fuerte a la cintura', size: 24,
    fill: [210, 216, 235, 255 * alpha], align: 'center' });
  return draw;
}

const frames = [];
for (let f = 0; f < FPS * DURATION; f++) {
  const t = f / FPS;
  // Forma + guías en reposo/saludo; se retiran antes del salto y la
  // caminata va limpia para juzgar piernas y muslos.
  const alpha = 0.94 * (1 - clamp((t - 3.4) / 0.5, 0, 1));
  const frame = frameDrawList(t, {
    forma: alpha > 0.02, formaAlpha: alpha, paneles: false,
  });
  frame.push(...guiasCadera(t, alpha));
  frames.push(frame);
}
writeFileSync(`${outDir}/frames.json`, JSON.stringify({ W, H, FPS, frames }));
console.log(`OK ${frames.length} fotogramas en ${outDir}`);
