// Exporta la chica joven: frames.json + SVG de fotogramas clave.
// Uso: node tools/render-chica.mjs [directorio-salida]
import { mkdirSync, writeFileSync } from 'node:fs';
import { frameDrawList, W, H, FPS, DURATION } from '../src/personaje-chica.js';

const outDir = process.argv[2]
  || new URL('../personajes/chica-joven/render', import.meta.url).pathname;
mkdirSync(outDir, { recursive: true });

const frames = [];
const total = Math.round(FPS * DURATION);
for (let f = 0; f < total; f++) frames.push(frameDrawList(f / FPS));
writeFileSync(`${outDir}/frames.json`, JSON.stringify({ W, H, FPS, frames }));

const rgba = (c) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${(c[3] / 255).toFixed(3)})`;
function drawListToSvg(draw) {
  const parts = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`];
  for (const d of draw) {
    if (d.type === 'poly') {
      parts.push(`<polygon points="${d.pts.map((p) => p.map((x) => x.toFixed(1)).join(',')).join(' ')}" fill="${rgba(d.fill)}"/>`);
    } else if (d.type === 'line') {
      parts.push(`<polyline points="${d.pts.map((p) => p.map((x) => x.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="${rgba(d.stroke)}" stroke-width="${d.width}" stroke-linecap="round" stroke-linejoin="round"/>`);
    } else if (d.type === 'circle') {
      parts.push(`<circle cx="${d.c[0].toFixed(1)}" cy="${d.c[1].toFixed(1)}" r="${d.r}" fill="${rgba(d.fill)}"${d.stroke ? ` stroke="${rgba(d.stroke)}" stroke-width="${d.width || 4}"` : ''}/>`);
    } else if (d.type === 'text') {
      parts.push(`<text x="${d.x}" y="${d.y}" font-family="DejaVu Sans, sans-serif" font-size="${d.size}" ${d.bold ? 'font-weight="bold"' : ''} fill="${rgba(d.fill)}" text-anchor="${d.align === 'center' ? 'middle' : 'start'}">${d.str}</text>`);
    }
  }
  parts.push('</svg>');
  return parts.join('\n');
}
for (const t of [0.3, 2.0, 4.4, 7.0, 10.2]) {
  writeFileSync(`${outDir}/frame-${t.toFixed(1)}s.svg`, drawListToSvg(frameDrawList(t)));
}
console.log(`OK ${total} fotogramas JSON + SVG en ${outDir}`);
