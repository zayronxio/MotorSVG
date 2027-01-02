// Physics Engine — Fase 4: física secundaria determinista.
// Cadenas de masas con integración de Verlet y restricciones de
// distancia (tipo huesos secundarios), paso temporal fijo. La
// simulación siempre arranca en t=0 y avanza con dt constante, así
// frame(t) sigue siendo función pura: misma entrada, mismo fotograma,
// sin depender del reloj de pantalla ni del orden de llamada.
//
// Render secuencial por lotes: una sesión SequentialPhysics reutiliza
// el estado de cada cadena entre fotogramas consecutivos y avanza
// solo los sub-pasos nuevos, en vez de resimular desde t=0. El
// resultado es idéntico al puro si la firma de la cadena (parámetros
// y poseOpts que capturan sus anclas) no cambia y el tiempo avanza;
// si algo no encaja, se cae al método puro para ese fotograma.
// frame(t) sin sesión sigue siendo función pura (acceso aleatorio).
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
import { V, clamp, smoothstep } from './engine.js';

export const PHYSICS_DT = 1 / 120; // paso fijo de simulación

export class SecondaryChain {
  // restOffsets: posiciones de reposo de cada partícula relativas al
  // ancla (la primera suele ser [0,0], pegada al ancla).
  // anchorAt(t) => { pos:[x,y], angle } marco del ancla en el mundo.
  constructor({ restOffsets, anchorAt, gravity = 2600, damping = 0.985,
    stiffness = 0.06, iterations = 3, colliders = null, pinned = 1,
    seqKey = null, seqSignature = '' }) {
    this.seqKey = seqKey; // identidad estable entre fotogramas
    this.seqSignature = seqSignature; // poseOpts capturados por anclas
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

  // Estado inicial de la simulación (t=0, sin velocidad).
  initialState() {
    const pos = this.restWorld(0);
    return { step: 0, pos, prev: pos.map((p) => [...p]) };
  }

  // Un paso fijo de Verlet + restricciones, en sitio sobre el estado.
  stepOnce(state, tau, dt) {
    const rest = this.restWorld(tau);
    let { pos, prev } = state;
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
    state.pos = pos; state.prev = prev; state.step++;
    return pos;
  }

  // Avanza un estado existente hasta t con paso fijo PHYSICS_DT.
  // Solo hacia adelante; devuelve copia de las posiciones.
  advanceState(state, t, dt = PHYSICS_DT) {
    const steps = Math.max(0, Math.round(t / dt));
    while (state.step < steps) {
      this.stepOnce(state, (state.step + 1) * dt, dt);
    }
    return state.pos.map((p) => [...p]);
  }

  // Simula desde t=0 hasta t con paso fijo. Devuelve posiciones mundo.
  // Con una sesión secuencial activa y seqKey, reutiliza el estado.
  simulate(t, dt = PHYSICS_DT) {
    if (activeSequential && this.seqKey && dt === PHYSICS_DT) {
      return activeSequential.simulate(this, t);
    }
    return this.simulatePure(t, dt);
  }

  simulatePure(t, dt = PHYSICS_DT) {
    // Substepping fijo (issue #7): ningún paso interno supera
    // PHYSICS_DT; un dt grande se divide en sub-pasos iguales.
    const sub = Math.max(1, Math.ceil(dt / PHYSICS_DT - 1e-9));
    dt = dt / sub;
    const state = this.initialState();
    return this.advanceState(state, t, dt);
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

// Sesión de física incremental para render secuencial por lotes.
// Cada cadena con seqKey guarda su estado; al pedir el fotograma
// siguiente solo se avanzan los sub-pasos nuevos. Firma distinta
// (p. ej. poseOpts que cambian entre fotogramas) o tiempo que
// retrocede: fallback al método puro, sin contaminar el estado.
export class SequentialPhysics {
  constructor() {
    this.entries = new Map();
    this.stats = { incrementalSteps: 0, pureSteps: 0, resets: 0, fallbacks: 0 };
  }
  signatureOf(chain) {
    return [chain.seqSignature, chain.gravity, chain.damping,
      chain.stiffness, chain.iterations, chain.pinned,
      JSON.stringify(chain.rest)].join('|');
  }
  simulate(chain, t) {
    const steps = Math.max(0, Math.round(t / PHYSICS_DT));
    const signature = this.signatureOf(chain);
    let entry = this.entries.get(chain.seqKey);
    if (!entry || entry.signature !== signature) {
      // Primera vez o firma nueva: simular desde t=0 (puro) y
      // quedarse con el estado para los fotogramas siguientes.
      if (entry) this.stats.resets++;
      const state = chain.initialState();
      const pos = chain.advanceState(state, t);
      this.stats.pureSteps += steps;
      this.entries.set(chain.seqKey, { signature, state });
      return pos;
    }
    if (steps < entry.state.step) {
      // Acceso hacia atrás dentro de la sesión: puro, sin tocar estado.
      this.stats.fallbacks++;
      this.stats.pureSteps += steps;
      return chain.simulatePure(t);
    }
    this.stats.incrementalSteps += steps - entry.state.step;
    return chain.advanceState(entry.state, t);
  }
}

let activeSequential = null;
// Ejecuta fn con la sesión activa: las cadenas con seqKey creadas
// dentro reutilizan estado entre llamadas consecutivas.
export function withSequentialPhysics(session, fn) {
  const prev = activeSequential;
  activeSequential = session;
  try { return fn(); } finally { activeSequential = prev; }
}
// Render por lotes: fotogramas en orden con física incremental.
// frameAt(t) es la misma función pura de siempre; sin sesión o con
// tiempos desordenados el resultado sigue siendo el puro.
export function renderFramesSequential(frameAt, times,
  session = new SequentialPhysics()) {
  const frames = withSequentialPhysics(session,
    () => times.map((t) => frameAt(t)));
  return { frames, session };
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

// Inercia en bordes libres (issue #10.4): generaliza el faldón de la
// demo a cualquier borde suelto de prenda (manga corta, faldón de
// chaqueta, bajo de camiseta). Varias SecondaryChain repartidas a lo
// ancho del borde; su retraso (punta simulada − punta en reposo)
// desplaza los vértices cercanos al borde con caída suave hacia el
// interior de la prenda. Determinista: las cadenas simulan desde t=0
// con paso fijo, igual que el cabello.
export class FreeEdge {
  // edge: 'start' (s≈0) o 'end' (s≈1); depth: fracción de s que
  // recibe inercia; maxOffset: [x,y] tope del desplazamiento en px.
  constructor({ chains, edge = 'end', depth = 0.28, maxOffset = [18, 10] }) {
    this.chains = chains; this.edge = edge;
    this.depth = depth; this.maxOffset = maxOffset;
  }
  offsetsAt(t) {
    return this.chains.map((c) => {
      const tip = c.simulate(t).at(-1);
      const rest = c.restWorld(t).at(-1);
      return [clamp(tip[0] - rest[0], -this.maxOffset[0], this.maxOffset[0]),
        clamp(tip[1] - rest[1], -this.maxOffset[1], this.maxOffset[1])];
    });
  }
  // Desplaza in situ los puntos deformados de la malla (draw comparte
  // esos puntos). Devuelve el desplazamiento máximo aplicado.
  apply(mesh, deformed, t) {
    const offsets = this.offsetsAt(t);
    const C = mesh.cols.length;
    let maxApplied = 0;
    deformed.forEach((p, i) => {
      const v = mesh.vertices[i];
      const k = this.edge === 'start'
        ? 1 - smoothstep(0, this.depth, v.sGlobal)
        : smoothstep(1 - this.depth, 1, v.sGlobal);
      if (k === 0) return;
      const u = (C === 1 ? 0 : (i % C) / (C - 1)) * (offsets.length - 1);
      const j = Math.min(Math.floor(u), offsets.length - 2);
      const o = offsets.length === 1 ? offsets[0] : V.lerp(offsets[j], offsets[j + 1], u - j);
      p[0] += o[0] * k; p[1] += o[1] * k;
      maxApplied = Math.max(maxApplied, Math.hypot(o[0] * k, o[1] * k));
    });
    return maxApplied;
  }
}
// Cadenas para un borde libre: anchors = [{anchorAt, restOffsets}]
export function freeEdgeChains(anchors, opts = {}) {
  return anchors.map((a, i) => new SecondaryChain({
    restOffsets: a.restOffsets || [[0, 0], [0, 44], [0, 88]],
    anchorAt: a.anchorAt,
    gravity: opts.gravity ?? 2800, damping: opts.damping ?? 0.972,
    stiffness: opts.stiffness ?? 0.11, colliders: opts.colliders ?? null,
    seqKey: a.seqKey ?? (opts.seqKeyPrefix ? `${opts.seqKeyPrefix}.${i}` : null),
    seqSignature: a.seqSignature ?? opts.seqSignature ?? '',
  }));
}
