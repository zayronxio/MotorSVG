// Pruebas Fase 5: estados del calzado y contacto sin deslizamiento.
import { gaitState, shoeGeometry, STANCE_END } from '../src/footwear.js';
import { frameDrawList, poseAt, PUNTOS, FICHA } from '../src/personaje-chica.js';
import { createHash } from 'node:crypto';

let fail = 0;
const ok = (name, cond) => {
  console.log(`${cond ? 'OK  ' : 'FALLA'} ${name}`);
  if (!cond) fail++;
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

// Los tres estados aparecen en orden dentro del apoyo.
const seq = [];
for (let i = 0; i < 200; i++) {
  const st = gaitState(i / 200).state;
  if (seq[seq.length - 1] !== st) seq.push(st);
}
ok('orden de estados apoyo->talón->punta->vuelo',
  JSON.stringify(seq) === JSON.stringify(
    ['apoyo-completo', 'elevacion-talon', 'flexion-punta', 'vuelo']));

// El talón se eleva antes de que la punta flexione al máximo.
let tHeel = null, tToe = null;
for (let i = 0; i <= 1000; i++) {
  const g = gaitState(i / 1000);
  if (tHeel === null && g.heelLift > 0.5) tHeel = i / 1000;
  if (tToe === null && g.toeFlex > 0.5) tToe = i / 1000;
}
ok('talón se eleva antes que la flexión de punta', tHeel < tToe);

// Sin deslizamiento: en apoyo xNorm retrocede a velocidad constante.
const v = [];
for (let i = 1; i < 60; i++) {
  const a = gaitState((i - 1) / 100), b = gaitState(i / 100);
  if (b.phase < STANCE_END) v.push(b.xNorm - a.xNorm);
}
ok('apoyo a velocidad constante (sin deslizamiento)',
  v.every((x) => near(x, v[0], 1e-9)) && v[0] < 0);

// Contacto: lift 0 en todo el apoyo, >0 en balanceo.
ok('contacto durante todo el apoyo',
  Array.from({ length: 62 }, (_, i) => gaitState(i / 100))
    .every((g) => g.contact && g.liftNorm === 0));
ok('sin contacto en balanceo',
  gaitState(0.8).contact === false && gaitState(0.8).liftNorm > 0.5);

// Geometría: en apoyo completo la suela es plana (talón y punta a la
// misma altura = suelo); al elevar el talón, el talón sube y la punta
// sigue en el suelo; la suela se dobla en la articulación.
const ankle = [500, 1000], Hpx = 270, ground = ankle[1] + 0.20 * Hpx;
const flat = shoeGeometry({ ankle, Hpx, gait: gaitState(0.25) });
ok('apoyo completo: suela plana en el suelo',
  near(flat.heelBottom[1], ground, 0.01) && near(flat.toeBottom[1], ground, 0.01));
const push = shoeGeometry({ ankle, Hpx, gait: gaitState(0.58) });
ok('despegue: talón elevado, punta aún en el suelo',
  push.heelBottom[1] < ground - 30 && near(push.toeBottom[1], ground, 1));
const heel = shoeGeometry({ ankle, Hpx, gait: gaitState(0.5) });
ok('elevación de talón intermedia',
  heel.heelBottom[1] < ground - 8 && heel.heelBottom[1] > push.heelBottom[1]);

// En la escena: durante la caminata plena, el tobillo en apoyo queda
// a la altura de reposo tras el balanceo del cuerpo (suela en suelo).
let contactOk = true, sawStates = new Set();
for (let t = 6.0; t < 9.4; t += 0.05) {
  const pose = poseAt(t);
  sawStates.add(pose.gaitN.state); sawStates.add(pose.gaitF.state);
  for (const [gait, ankBind, kneeId] of [
    [pose.gaitN, PUNTOS.ankN, 'kneeN'], [pose.gaitF, PUNTOS.ankF, 'kneeF']]) {
    if (!gait.contact) continue;
    const ank = pose.sk.get(kneeId).worldTransform().apply(ankBind);
    const soleY = ank[1] + pose.bobY + 0.20 * FICHA.Hpx;
    const groundY = PUNTOS.ankN[1] + 0.20 * FICHA.Hpx; // sin compensación de tobillo
    if (Math.abs(soleY - groundY) > 2.5) contactOk = false;
  }
}
ok('escena: suela en el suelo durante el apoyo', contactOk);
ok('escena: se ven los tres estados en la caminata',
  ['apoyo-completo', 'elevacion-talon', 'flexion-punta']
    .every((s) => sawStates.has(s)));

// Determinismo.
const hash = (t) => createHash('sha256')
  .update(JSON.stringify(frameDrawList(t))).digest('hex');
ok('frame(t) determinista t=7.3', hash(7.3) === hash(7.3));
ok('gaitState determinista', JSON.stringify(gaitState(0.57))
  === JSON.stringify(gaitState(0.57)));

process.exit(fail ? 1 : 0);
