// Pruebas del esqueleto de forma (sobreposición anatómica no
// articulable) y de su aparejamiento con los pivotes de movimiento.
import { smoothProfile, pairingErrors, limbContour } from '../src/body-shape.js';
import {
  FICHA, FORMA, CURVA_CADERA, formaHalf, poseAt, articulacionesEnPose,
  formaEnPose, frameDrawList, medidasReposo,
} from '../src/personaje-chica.js';

let fallos = 0;
const ok = (nombre, cond, detalle = '') => {
  console.log(`${cond ? 'OK  ' : 'FALLO'} ${nombre}${detalle ? ': ' + detalle : ''}`);
  if (!cond) fallos++;
};

// 1. Perfil suave sin sobrepasar las estaciones (sin bultos inventados).
const prof = smoothProfile([[0, 10], [1, 4], [2, 12]]);
let dentro = true;
for (let x = 0; x <= 2; x += 0.05) {
  const y = prof(x);
  if (y < 3.99 || y > 12.01) dentro = false;
}
ok('smoothProfile acotado entre estaciones', dentro);
ok('smoothProfile pasa por las estaciones',
  Math.abs(prof(1) - 4) < 1e-9 && Math.abs(prof(0) - 10) < 1e-9);

// 2. Caderas más juntas: pivote a pivote 0.60 H (antes 0.76 H).
const m = medidasReposo();
ok('caderas pivote a pivote 0.60 H', Math.abs(m.caderasPivotesH - 0.60) < 0.01,
  `${m.caderasPivotesH.toFixed(3)} H`);
ok('pivote de cadera dentro de la silueta redondeada',
  m.caderasPivotesH < FICHA.anchosH.caderas - 0.3,
  `${m.caderasPivotesH.toFixed(2)} < ${FICHA.anchosH.caderas} H`);

// 3. Curva de la cadera (ajuste fino de Adolfo): empieza en las
// rodillas, ensancha progresivamente, máximo 15% de H (0.15 H)
// ABAJO del pivote de cadera y bajada más pronunciada hacia el
// punto 8% de H (0.08 H) ARRIBA del pivote, hasta la cintura.
const cintura = FORMA.extremeIn(188, 232);
const cadera = FORMA.extremeIn(208, 345);
ok('cintura contorneada es el mínimo (0.72 H en y=208)',
  Math.abs(cintura.min.y - 208) <= 4 && Math.abs(cintura.min.half * 2 / FICHA.Hpx - 0.72) < 0.02,
  `y=${cintura.min.y.toFixed(0)} ancho=${(cintura.min.half * 2 / FICHA.Hpx).toFixed(2)} H`);
ok('máximo de cadera 15% de H bajo el pivote (y=255, 1.10 H)',
  Math.abs(cadera.max.y - CURVA_CADERA.maxY) <= 3
  && CURVA_CADERA.maxY - CURVA_CADERA.pivoteY === 15
  && Math.abs(cadera.max.half * 2 / FICHA.Hpx - 1.10) < 0.02,
  `y=${cadera.max.y.toFixed(0)} pivote=${CURVA_CADERA.pivoteY} ancho=${(cadera.max.half * 2 / FICHA.Hpx).toFixed(2)} H`);
ok('en el pivote aún no es el máximo (curva sigue subiendo)',
  formaHalf(CURVA_CADERA.pivoteY) < formaHalf(CURVA_CADERA.maxY) - 10,
  `${formaHalf(CURVA_CADERA.pivoteY).toFixed(0)} < ${formaHalf(CURVA_CADERA.maxY).toFixed(0)} px`);
ok('bajada pronunciada al 8% de H arriba del pivote (y=232)',
  CURVA_CADERA.pivoteY - CURVA_CADERA.bajadaY === 8
  && formaHalf(CURVA_CADERA.maxY) - formaHalf(CURVA_CADERA.bajadaY) >= 30,
  `cae ${(formaHalf(CURVA_CADERA.maxY) - formaHalf(CURVA_CADERA.bajadaY)).toFixed(0)} px en 23 unidades`);
const pendienteArriba = (formaHalf(255) - formaHalf(232)) / 23;
const pendienteAbajo = (formaHalf(255) - formaHalf(292)) / 37;
ok('la bajada hacia arriba es más pronunciada que hacia el muslo',
  pendienteArriba > pendienteAbajo * 1.4,
  `${pendienteArriba.toFixed(2)} vs ${pendienteAbajo.toFixed(2)} px/unidad`);
let progresiva = true, anterior = -Infinity;
for (let y = CURVA_CADERA.rodillaY; y >= CURVA_CADERA.maxY; y -= 5) {
  if (formaHalf(y) < anterior - 0.5) progresiva = false;
  anterior = formaHalf(y);
}
ok('curva progresiva desde la rodilla hasta el máximo', progresiva
  && formaHalf(CURVA_CADERA.rodillaY) < formaHalf(292)
  && formaHalf(292) < formaHalf(272)
  && formaHalf(272) < formaHalf(CURVA_CADERA.maxY),
  `rodilla ${formaHalf(345).toFixed(0)} -> 292:${formaHalf(292).toFixed(0)} -> 272:${formaHalf(272).toFixed(0)} -> max ${formaHalf(255).toFixed(0)} px`);
ok('cintura < pecho y cintura < cadera (contorno)',
  formaHalf(208) < formaHalf(164) && formaHalf(208) < formaHalf(255),
  `${formaHalf(208)} < ${formaHalf(164)} y < ${formaHalf(255)} px`);
let pasoMax = 0;
for (let y = 208; y < 345; y += 2) {
  pasoMax = Math.max(pasoMax, Math.abs(formaHalf(y + 2) - formaHalf(y)));
}
ok('contorno de cadera sin esquinas (paso suave)', pasoMax < 8,
  `paso max ${pasoMax.toFixed(1)} px / 2 unidades`);

// 3b. Hombros compactos (ajuste fino): ancho VISIBLE hombro+manga
// en reposo igual al ancho visible de la cadera (1.10 H), pivotes
// de hombro más juntos y brazos sin cruzar el torso.
ok('hombro visible con manga = cadera visible (1.10 H)',
  Math.abs(m.hombroVisibleH - m.caderaVisibleH) < 0.01
  && Math.abs(m.hombroVisibleH - 1.10) < 0.01,
  `hombro+manga ${m.hombroVisibleH.toFixed(2)} H, cadera ${m.caderaVisibleH.toFixed(2)} H`);
ok('pivotes de hombro compactos dentro de la silueta (0.80 < 1.10 H)',
  m.hombrosH < FICHA.anchosH.hombros - 0.2,
  `${m.hombrosH.toFixed(2)} < ${FICHA.anchosH.hombros} H`);
ok('pierna +20% (2.10 H), torso compacto (1.22 H), total 4.70 H',
  Math.abs(m.piernaH - 1.75 * 1.20) < 0.02 && Math.abs(m.torsoH - 1.22) < 0.01
  && Math.abs(m.alturaConCalzadoH - 4.70) < 0.01,
  `pierna ${m.piernaH.toFixed(2)}, torso ${m.torsoH.toFixed(2)}, total ${m.alturaConCalzadoH.toFixed(2)} H`);

// 4. Aparejamiento exacto pivote <-> punto anatómico en varias poses
// (reposo, saludo, caminata): la forma se construye desde los pivotes.
for (const t of [0.3, 2.0, 7.0, 8.3]) {
  const pose = poseAt(t);
  const J = articulacionesEnPose(pose);
  // Los anillos turquesa de formaEnPose están en los landmarks = pivotes.
  const rings = formaEnPose(pose).filter((d) => d.type === 'circle');
  const { cabeza, ...sinCabeza } = J;
  const pivots = Object.values(sinCabeza);
  const maxErr = Math.max(...pivots.map((p) => Math.min(
    ...rings.map((r) => Math.hypot(r.c[0] - p[0], r.c[1] - p[1])))));
  ok(`aparejamiento exacto en t=${t}`, maxErr < 1e-6,
    `error max ${maxErr.toExponential(1)} px, ${rings.length} anillos`);
  const errs = pairingErrors(J, J);
  ok(`pairingErrors cero en t=${t}`,
    Object.values(errs).every((e) => e === 0));
}

// 5. Muslos sin cruzarse al caminar: los centros de muslo cercano y
// lejano mantienen separación lateral y el borde interno no pasa el
// eje del cuerpo en el apoyo.
let sepMin = Infinity, bordeMin = Infinity;
for (let t = 5.4; t <= 9.8; t += 0.1) {
  const J = articulacionesEnPose(poseAt(t));
  const centroN = [(J.caderaDer[0] + J.rodillaDer[0]) / 2, (J.caderaDer[1] + J.rodillaDer[1]) / 2];
  const centroF = [(J.caderaIzq[0] + J.rodillaIzq[0]) / 2, (J.caderaIzq[1] + J.rodillaIzq[1]) / 2];
  sepMin = Math.min(sepMin, centroN[0] - centroF[0]);
  bordeMin = Math.min(bordeMin, centroN[0] - 76 - FICHA.origen[0]);
}
ok('centros de muslo no se cruzan al caminar', sepMin > 60,
  `separacion lateral minima ${sepMin.toFixed(0)} px`);
ok('borde interno del muslo cercano no cruza el eje en reposo/apoyo', bordeMin > 0,
  `margen ${bordeMin.toFixed(0)} px`);
// Zancada sin estirar: la distancia cadera-tobillo nunca pasa el
// largo de la pierna (2.10 H) y la suela en apoyo queda en el suelo.
let distMax = 0;
for (let t = 5.4; t <= 9.8; t += 0.05) {
  const J = articulacionesEnPose(poseAt(t));
  for (const [h, a] of [[J.caderaDer, J.tobilloDer], [J.caderaIzq, J.tobilloIzq]]) {
    distMax = Math.max(distMax, Math.hypot(h[0] - a[0], h[1] - a[1]));
  }
}
ok('zancada sin estirar la pierna ni compensar el tobillo',
  distMax <= m.piernaH * FICHA.Hpx + 1,
  `dist max ${distMax.toFixed(0)} <= ${(m.piernaH * FICHA.Hpx).toFixed(0)} px`);

// 6. Contorno de extremidad cerrado y determinista.
const c1 = limbContour([0, 0], [0, 200], FORMA.limbStations.muslo);
const c2 = limbContour([0, 0], [0, 200], FORMA.limbStations.muslo);
ok('limbContour determinista', JSON.stringify(c1) === JSON.stringify(c2));
const anchoMuslo = Math.max(...c1.map((p) => Math.abs(p[0]))) * 2;
ok('muslo de forma sigue la curva (max ~0.50 H)', anchoMuslo > 135 && anchoMuslo < 160,
  `${anchoMuslo.toFixed(0)} px`);

// 7. frame con forma determinista y distinto del frame sin forma.
const h = (t, opts) => JSON.stringify(frameDrawList(t, opts)).length;
ok('frame(t, forma) determinista', h(7.0, { forma: true }) === h(7.0, { forma: true }));
ok('frame con forma añade la sobreposición', h(7.0, { forma: true }) > h(7.0, {}));

console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo OK');
process.exit(fallos ? 1 : 0);
