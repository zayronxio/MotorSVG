// Sistema 2.5D independiente del dibujo del personaje.
// Determina puntos en el plano (proyección/desproyección), escala por
// profundidad y genera una rejilla de suelo que cambia en función de la
// cámara y su distancia focal.

const DEG2RAD = Math.PI / 180;

export class Camera25D {
  constructor(opts = {}) {
    this.width = opts.width ?? 1080;
    this.height = opts.height ?? 1920;
    // Altura de la cámara sobre el plano del suelo (y = 0).
    this.position = {
      x: opts.position?.x ?? 0,
      y: opts.position?.y ?? 220,
      z: opts.position?.z ?? -600,
    };
    // pitch > 0 inclina la cámara hacia abajo (mirando al suelo).
    this.pitch = opts.pitch ?? 0.22;
    this.yaw = opts.yaw ?? 0;

    if (opts.focalLength != null) {
      this.focalLength = opts.focalLength;
    } else {
      const fovDeg = opts.fovDeg ?? 50;
      this.focalLength = (this.height * 0.5) / Math.tan((fovDeg * 0.5) * DEG2RAD);
    }
  }

  getFocalLength() {
    return this.focalLength;
  }

  setFocalLength(f) {
    if (!(f > 0)) throw new Error('focalLength debe ser > 0');
    this.focalLength = f;
    return this;
  }

  getFovDeg() {
    return (2 * Math.atan((this.height * 0.5) / this.focalLength)) / DEG2RAD;
  }

  setFovDeg(deg) {
    if (!(deg > 1 && deg < 179)) throw new Error('fovDeg debe estar en (1, 179)');
    this.focalLength = (this.height * 0.5) / Math.tan((deg * 0.5) * DEG2RAD);
    return this;
  }

  // Transforma un punto del mundo {x, y, z} al espacio de cámara.
  worldToCamera(p) {
    const dx = p.x - this.position.x;
    const dy = (p.y ?? 0) - this.position.y;
    const dz = p.z - this.position.z;

    const cy = Math.cos(-this.yaw);
    const sy = Math.sin(-this.yaw);
    const x1 = dx * cy - dz * sy;
    const z1 = dx * sy + dz * cy;

    const cp = Math.cos(this.pitch);
    const sp = Math.sin(this.pitch);
    // Con pitch > 0 mirando hacia abajo, un punto en y=0 (dy < 0) sube en cámara.
    const y2 = dy * cp + z1 * sp;
    const z2 = -dy * sp + z1 * cp;

    return { x: x1, y: y2, z: z2 };
  }

  // Proyecta un punto del mundo {x, y, z} al plano de pantalla.
  // Devuelve { x, y, scale, depth, visible }.
  project(p, near = 10) {
    const c = this.worldToCamera(p);
    if (c.z <= near) {
      return { x: NaN, y: NaN, scale: 0, depth: c.z, visible: false };
    }
    const scale = this.focalLength / c.z;
    const sx = this.width * 0.5 + c.x * scale;
    // En pantalla Y crece hacia abajo; en mundo Y crece hacia arriba.
    const sy = this.height * 0.5 - c.y * scale;
    return { x: sx, y: sy, scale, depth: c.z, visible: true };
  }

  // Desproyecta un punto de pantalla (sx, sy) al plano horizontal y = planeY.
  // Devuelve { x, y: planeY, z, depth, scale } o null si apunta sobre el horizonte.
  unprojectToPlane(sx, sy, planeY = 0) {
    const nx = (sx - this.width * 0.5) / this.focalLength;
    const ny = -(sy - this.height * 0.5) / this.focalLength;

    // Rayo en espacio de cámara: d_cam = (nx, ny, 1)
    // Inversa de rotación pitch:
    const cp = Math.cos(this.pitch);
    const sp = Math.sin(this.pitch);
    const dy = ny * cp - 1 * sp;
    const dz1 = ny * sp + 1 * cp;

    // Inversa de rotación yaw:
    const cy = Math.cos(this.yaw);
    const syaw = Math.sin(this.yaw);
    const dx = nx * cy - dz1 * syaw;
    const dz = nx * syaw + dz1 * cy;

    // Intersección con y = planeY: position.y + t * dy = planeY
    if (Math.abs(dy) < 1e-7) return null;
    const t = (planeY - this.position.y) / dy;
    if (t <= 0) return null;

    const world = {
      x: this.position.x + t * dx,
      y: planeY,
      z: this.position.z + t * dz,
    };
    const c = this.worldToCamera(world);
    if (c.z <= 0) return null;
    return {
      ...world,
      depth: c.z,
      scale: this.focalLength / c.z,
    };
  }

  // Genera primitivas de línea para la rejilla del suelo (y = planeY)
  // adaptadas a la posición, orientación y distancia focal de la cámara.
  gridDrawList(opts = {}) {
    const step = opts.step ?? 100;
    const halfX = opts.halfX ?? 800;
    const zMin = opts.zMin ?? -200;
    const zMax = opts.zMax ?? 2400;
    const planeY = opts.planeY ?? 0;
    const color = opts.color ?? [120, 140, 170, 90];
    const axisColor = opts.axisColor ?? [210, 90, 90, 150];
    const width = opts.width ?? 1.5;

    const draw = [];
    const pushSegment = (a, b, stroke, w) => {
      const pa = this.project(a);
      const pb = this.project(b);
      if (!pa.visible || !pb.visible) return;
      draw.push({
        type: 'line',
        pts: [[pa.x, pa.y], [pb.x, pb.y]],
        stroke,
        width: w,
      });
    };

    // Líneas paralelas al eje Z (profundidad)
    for (let x = -halfX; x <= halfX; x += step) {
      const isAxis = x === 0;
      for (let z = zMin; z < zMax; z += step) {
        pushSegment(
          { x, y: planeY, z },
          { x, y: planeY, z: z + step },
          isAxis ? axisColor : color,
          isAxis ? width * 1.5 : width,
        );
      }
    }

    // Líneas paralelas al eje X (horizontales)
    for (let z = zMin; z <= zMax; z += step) {
      const isAxis = z === 0;
      for (let x = -halfX; x < halfX; x += step) {
        pushSegment(
          { x, y: planeY, z },
          { x: x + step, y: planeY, z },
          isAxis ? axisColor : color,
          isAxis ? width * 1.5 : width,
        );
      }
    }

    return draw;
  }
}
