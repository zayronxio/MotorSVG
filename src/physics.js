// Physics Engine — Fase 4: física secundaria determinista.
// Cadenas de masas con integración de Verlet y restricciones de
// distancia (tipo huesos secundarios), paso temporal fijo. La
// simulación siempre arranca en t=0 y avanza con dt constante, así
// frame(t) sigue siendo función pura: misma entrada, mismo fotograma,
// sin depender del reloj de pantalla ni del orden de llamada.
//
// Cada cadena tiene parámetros configurables por elemento:
//   gravity    px/s² hacia abajo (peso aparente)
//   damping    0..1 fracción de velocidad que se conserva por paso
//              (amortiguación: menor = se asienta antes)
//   stiffness  0..1 memoria de forma: resorte suave hacia la pose de
//              reposo transformada por el ancla (elasticidad/rigidez)
//   iterations pasadas de restricción de distancia por paso
//   colliders  círculos {c:[x,y], r} o segmentos {a,b,r} en el mundo,
//              o función (t)=>lista, para colisión básica con el cuerpo
import { V, clamp } from './engine.js';

export const PHYSICS_DT = 1 / 120; // paso fijo de simulación

export class SecondaryChain {
  // restOffsets: posiciones de reposo de cada partícula relativas al
  // ancla (la primera suele ser [0,0], pegada al ancla).
  // anchorAt(t) => { pos:[x,y], angle } marco del ancla en el mundo.
  constructor({ restOffsets, anchorAt, gravity = 2600, damping = 0.985,
    stiffness = 0.06, iterations = 3, colliders = null, pinned = 1 }) {
    this.rest = restOffsets;
    this.anchorAt = anchorAt;
    this.gravity = gravity;
    this.damping = damping;
    this.stiffness = stiffness;
    this.iterations = iterations;
    this.colliders = colliders;
    this.pinned = pinned; // nº de partículas iniciales pegadas al marco
    this.segLen = [];
    for (let i = 1; i < restOffsets.length; i++) {
      this.segLen.push(V.len(V.sub(restOffsets[i], restOffsets[i - 1])));
    }
  }

  restWorld(t) {
    const a = this.anchorAt(t);
    return this.rest.map((o) => V.add(a.pos, V.rot(o, a.angle || 0)));
  }

  // Simula desde t=0 hasta t con paso fijo. Devuelve posiciones mundo.
  simulate(t, dt = PHYSICS_DT) {
    // Substepping fijo (issue #7): ningún paso interno supera
    // PHYSICS_DT; un dt grande se divide en sub-pasos iguales.
    const sub = Math.max(1, Math.ceil(dt / PHYSICS_DT - 1e-9));
    dt = dt / sub;
    const steps = Math.max(0, Math.round(t / dt));
    let pos = this.restWorld(0);
    let prev = pos.map((p) => [...p]);
    for (let s = 1; s <= steps; s++) {
      const tau = s * dt;
      const rest = this.restWorld(tau);
      const next = pos.map((p, i) => {
        if (i < this.pinned) return rest[i];
        // Verlet: inercia (pos-prev) amortiguada + gravedad + memoria
        // de forma (resorte hacia reposo, más débil hacia la punta).
        const vel = V.mul(V.sub(p, prev[i]), this.damping);
        const shapeK = this.stiffness * (1 - 0.55 * (i / (pos.length - 1)));
        const spring = V.mul(V.sub(rest[i], p), shapeK);
        return V.add(V.add(p, vel), V.add(spring, [0, this.gravity * dt * dt]));
      });
      prev = pos;
      pos = next;
      // Restricciones de distancia (huesos secundarios inextensibles)
      for (let k = 0; k < this.iterations; k++) {
        for (let i = 1; i < pos.length; i++) {
          const d = V.sub(pos[i], pos[i - 1]);
          const dist = V.len(d) || 1e-6;
          const diff = (dist - this.segLen[i - 1]) / dist;
          if (i - 1 < this.pinned) {
            pos[i] = V.sub(pos[i], V.mul(d, diff));
          } else {
            pos[i - 1] = V.add(pos[i - 1], V.mul(d, diff * 0.5));
            pos[i] = V.sub(pos[i], V.mul(d, diff * 0.5));
          }
        }
        for (let i = 0; i < this.pinned; i++) pos[i] = rest[i];
        this.collide(pos, tau);
      }
    }
    return pos;
  }

  collide(pos, t) {
    if (!this.colliders) return;
    const cols = typeof this.colliders === 'function'
      ? this.colliders(t) : this.colliders;
    for (let i = this.pinned; i < pos.length; i++) {
      for (const c of cols) {
        if (c.c) { // círculo
          const d = V.sub(pos[i], c.c);
          const dist = V.len(d);
          if (dist < c.r && dist > 1e-6) {
            pos[i] = V.add(c.c, V.mul(d, c.r / dist));
          } else if (dist <= 1e-6) {
            pos[i] = [c.c[0] + c.r, c.c[1]];
          }
        } else { // segmento grueso a-b con radio r
          const ab = V.sub(c.b, c.a);
          const f = clamp(V.dot(V.sub(pos[i], c.a), ab) / (V.dot(ab, ab) || 1), 0, 1);
          const closest = V.add(c.a, V.mul(ab, f));
          const d = V.sub(pos[i], closest);
          const dist = V.len(d);
          if (dist < c.r && dist > 1e-6) {
            pos[i] = V.add(closest, V.mul(d, c.r / dist));
          }
        }
      }
    }
  }
}

// Cinta con ancho decreciente a lo largo de una cadena (cabello,
// bufanda, faldón): polígono izquierdo + derecho invertido.
export function ribbonPolygon(points, widthAt) {
  const left = [], right = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const dir = V.norm(V.sub(b, a));
    const n = V.perp(dir);
    const w = widthAt(i / (points.length - 1)) / 2;
    left.push(V.add(points[i], V.mul(n, w)));
    right.push(V.add(points[i], V.mul(n, -w)));
  }
  return [...left, ...right.reverse()];
}
