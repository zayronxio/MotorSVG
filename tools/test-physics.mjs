// Pruebas Fase 4: física secundaria determinista.
import { SecondaryChain } from '../src/physics.js';
import { frameDrawList } from '../src/demo.js';
import { createHash } from 'node:crypto';

let fail = 0;
const check = (name, cond) => { console.log(cond ? 'OK  ' : 'FAIL', name); if (!cond) fail++; };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

const rest = [[0, 0], [0, 60], [0, 120], [0, 180], [0, 240]];
const still = new SecondaryChain({
  restOffsets: rest, anchorAt: () => ({ pos: [0, 0], angle: 0 }),
});

// Determinismo: misma entrada, mismo resultado, en cualquier orden
const a = JSON.stringify(still.simulate(2.5));
still.simulate(0.7);
check('determinista (orden no importa)', JSON.stringify(still.simulate(2.5)) === a);

// Reposo: sin impulso la cadena se queda en su forma (gravedad ya
// está en la dirección de reposo y las restricciones la mantienen)
const settled = still.simulate(3);
check('reposo estable', settled.every((p, i) => dist(p, rest[i]) < 2));

// Respuesta a impulso: el ancla se mueve de golpe y la punta se retrasa
const jump = new SecondaryChain({
  restOffsets: rest,
  anchorAt: (t) => ({ pos: [t < 1 ? 0 : 160, t < 1 ? 0 : -120], angle: 0 }),
});
const during = jump.simulate(1.08);
check('la punta se retrasa tras el impulso',
  dist(during[4], [160, 120]) > 60);
// Y se asienta sin oscilación infinita
const late1 = jump.simulate(5), late2 = jump.simulate(5.5);
check('se asienta tras el impulso',
  dist(late1[4], [160, 120]) < 6 && dist(late1[4], late2[4]) < 2);

// Segmentos inextensibles durante el movimiento
let maxErr = 0;
for (let i = 1; i < during.length; i++) {
  maxErr = Math.max(maxErr, Math.abs(dist(during[i], during[i - 1]) - 60));
}
check('segmentos conservan longitud', maxErr < 3);

// Colisión básica: la cadena no entra en el círculo del cuerpo
const collide = new SecondaryChain({
  restOffsets: rest,
  anchorAt: (t) => ({ pos: [Math.sin(t * 3) * 120, 0], angle: 0 }),
  colliders: [{ c: [0, 150], r: 80 }],
});
let minD = 1e9;
for (const t of [0.5, 1, 1.5, 2, 2.5, 3]) {
  for (const p of collide.simulate(t).slice(1)) minD = Math.min(minD, dist(p, [0, 150]));
}
check('no atraviesa el colisor', minD >= 79);

// Parámetros configurables: más amortiguación (damping menor) asienta antes
const mk = (damping) => new SecondaryChain({
  restOffsets: rest, damping,
  anchorAt: (t) => ({ pos: [t < 1 ? 0 : 160, 0], angle: 0 }),
});
const swing = (chain, t) => dist(chain.simulate(t)[4], [160, 240]);
check('damping configurable afecta el asentamiento',
  swing(mk(0.90), 2.2) < swing(mk(0.995), 2.2));

// frame(t) de la demo sigue pura con física incluida
const hash = (t) => createHash('sha256')
  .update(JSON.stringify(frameDrawList(t))).digest('hex');
check('frame(t) determinista t=4.2 (salto)', hash(4.2) === hash(4.2));
check('frame(t) determinista t=7.0 (caminata)', hash(7.0) === hash(7.0));

process.exit(fail ? 1 : 0);
