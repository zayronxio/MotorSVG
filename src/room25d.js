// Escenario de prueba 2.5D: sala con muebles.
// Permite calcular posiciones libres o relativas a los muebles en el plano
// del suelo (y = 0) y proyectarlas con Camera25D.
import { Camera25D } from './camera25d.js';

export const DEFAULT_ROOM_FURNITURE = [
  { id: 'alfombra', label: 'Alfombra', x: 0, y: 0, z: 450, w: 520, h: 4, d: 340, color: [195, 165, 145, 210], walkable: true },
  { id: 'sofa', label: 'Sofá', x: 0, y: 0, z: 720, w: 420, h: 140, d: 150, color: [75, 125, 155, 235], walkable: false },
  { id: 'mesa', label: 'Mesa de centro', x: 0, y: 0, z: 450, w: 200, h: 65, d: 110, color: [165, 120, 80, 240], walkable: false },
  { id: 'estanteria', label: 'Estantería', x: -420, y: 0, z: 780, w: 150, h: 280, d: 80, color: [130, 95, 65, 240], walkable: false },
  { id: 'lampara', label: 'Lámpara', x: 340, y: 0, z: 740, w: 70, h: 240, d: 70, color: [225, 185, 95, 240], walkable: false },
];

export class Room25D {
  constructor(opts = {}) {
    this.bounds = {
      minX: opts.minX ?? -550,
      maxX: opts.maxX ?? 550,
      minZ: opts.minZ ?? 100,
      maxZ: opts.maxZ ?? 950,
      height: opts.height ?? 380,
    };
    this.furniture = (opts.furniture ?? DEFAULT_ROOM_FURNITURE).map((f) => ({ ...f }));
  }

  getFurniture(id) {
    return this.furniture.find((f) => f.id === id) || null;
  }

  // Comprueba si (x, z) está dentro de la sala y fuera de muebles no transitables.
  isPointFree(x, z, margin = 35) {
    if (
      x < this.bounds.minX + margin || x > this.bounds.maxX - margin
      || z < this.bounds.minZ + margin || z > this.bounds.maxZ - margin
    ) {
      return false;
    }
    for (const f of this.furniture) {
      if (f.walkable) continue;
      const hw = f.w * 0.5 + margin;
      const hd = f.d * 0.5 + margin;
      if (Math.abs(x - f.x) < hw && Math.abs(z - f.z) < hd) {
        return false;
      }
    }
    return true;
  }

  // Asigna una posición libre en el plano (y = 0) en función de un mueble
  // ('sofa', 'mesa', etc.) o un punto objetivo, y la proyecta con la cámara.
  findSpot(camera, { near = null, offset = [0, -140], margin = 35 } = {}) {
    let baseX = 0;
    let baseZ = (this.bounds.minZ + this.bounds.maxZ) * 0.5;
    if (near) {
      const f = typeof near === 'string' ? this.getFurniture(near) : near;
      if (!f) throw new Error(`Mueble no encontrado: ${near}`);
      baseX = f.x + offset[0];
      baseZ = f.z + offset[1];
    }

    let chosen = null;
    if (this.isPointFree(baseX, baseZ, margin)) {
      chosen = { x: baseX, y: 0, z: baseZ };
    } else {
      // Búsqueda en espiral simple alrededor del punto deseado.
      for (let r = 40; r <= 400 && !chosen; r += 40) {
        for (let a = 0; a < 8; a++) {
          const ang = (a * Math.PI) / 4;
          const cx = baseX + Math.cos(ang) * r;
          const cz = baseZ + Math.sin(ang) * r;
          if (this.isPointFree(cx, cz, margin)) {
            chosen = { x: cx, y: 0, z: cz };
            break;
          }
        }
      }
    }
    if (!chosen) return null;
    const screen = camera.project(chosen);
    return { world: chosen, screen };
  }

  // Genera la lista de dibujo 2.5D de la sala: rejilla, paredes y muebles.
  drawList(camera = new Camera25D(), opts = {}) {
    const draw = [];
    draw.push(...camera.gridDrawList({
      step: opts.step ?? 100,
      halfX: Math.max(Math.abs(this.bounds.minX), Math.abs(this.bounds.maxX)),
      zMin: this.bounds.minZ,
      zMax: this.bounds.maxZ,
    }));

    // Ordenar muebles de atrás hacia adelante (mayor z primero)
    const sorted = [...this.furniture].sort((a, b) => b.z - a.z);
    for (const f of sorted) {
      const x0 = f.x - f.w * 0.5, x1 = f.x + f.w * 0.5;
      const z0 = f.z - f.d * 0.5, z1 = f.z + f.d * 0.5;
      const y0 = f.y, y1 = f.y + f.h;
      const corners = [
        { x: x0, y: y0, z: z0 }, { x: x1, y: y0, z: z0 },
        { x: x1, y: y0, z: z1 }, { x: x0, y: y0, z: z1 },
        { x: x0, y: y1, z: z0 }, { x: x1, y: y1, z: z0 },
        { x: x1, y: y1, z: z1 }, { x: x0, y: y1, z: z1 },
      ].map((c) => camera.project(c));
      if (corners.some((c) => !c.visible)) continue;

      const pts = (ids) => ids.map((i) => [corners[i].x, corners[i].y]);
      const shade = (k) => [f.color[0] * k, f.color[1] * k, f.color[2] * k, f.color[3]];
      // Cara superior y cara frontal
      draw.push({ type: 'poly', pts: pts([4, 5, 6, 7]), fill: shade(1.0) });
      if (f.h > 10) {
        draw.push({ type: 'poly', pts: pts([0, 1, 5, 4]), fill: shade(0.82) });
      }
    }
    return draw;
  }
}
