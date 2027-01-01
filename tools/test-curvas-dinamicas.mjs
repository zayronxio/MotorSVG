// Pruebas de curvas dinámicas de ropa y del nuevo enfoque del
// Modelo 2: piel solo en brazos/tobillos/pies, laterales de
// pantalón de 2 nodos con nodo de rodilla al colisionar, acortamiento
// por distancia entre nodos y zapatilla mejorada.
// Uso: node tools/test-curvas-dinamicas.mjs
import { createHash } from 'node:crypto';
import { dynamicSegment, pantLateral } from '../src/dynamic-curves.js';
import {
  frameDrawListModelo2, ropaCurvasModelo2, PIEL_PARTES,
  heelShoeGeometry,
} from '../src/personaje-modelo2.js';
import { gaitState } from '../src/footwear.js';

let ok = 0, fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) { ok++; console.log(`  ok ${name}`); }
  else { fail++; console.log(`  FALLO ${name} ${extra}`); }
};
const near = (a, b, tol) => Math.abs(a - b) <= tol;

// --- Acortamiento cuando los nodos se acercan ---
const seg = (d) => dynamicSegment([0, 0], [0, d], {
  restLength: 420, restChord: 400, bulgeDir: [1, 0], bulge: 14,
});
const lejos = seg(400), cerca = seg(260), muyCerca = seg(140);
check('en reposo la longitud efectiva es la de la tela',
  near(lejos.effectiveLength, 420, 1), String(lejos.effectiveLength));
check('al acercarse los nodos la curva se acorta',
  cerca.effectiveLength < lejos.effectiveLength
  && muyCerca.effectiveLength < cerca.effectiveLength,
  `${lejos.effectiveLength.toFixed(0)} > ${cerca.effectiveLength.toFixed(0)} > ${muyCerca.effectiveLength.toFixed(0)}`);
check('el acortamiento es progresivo, sin salto',
  Math.abs(seg(300).effectiveLength - seg(290).effectiveLength) < 12);
check('la curva acortada no hace bucle: arco acotado',
  muyCerca.arcLength < 420 * 0.75 && muyCerca.arcLength >= muyCerca.chord,
  `arco ${muyCerca.arcLength.toFixed(0)}`);
check('recogido crece al acercarse', muyCerca.gather > cerca.gather
  && cerca.gather > lejos.gather);
const estirado = seg(460);
check('al alejarse se estira y se aplana',
  estirado.stretch > 0 && Math.abs(estirado.bulge) < Math.abs(lejos.bulge) + 2,
  `bulge ${estirado.bulge.toFixed(1)} vs ${lejos.bulge.toFixed(1)}`);

// --- Lateral de pantalón: 2 nodos y nodo de rodilla ---
const lat = (kneeX, push = 0) => pantLateral({
  top: [720, 850], bottom: [700, 1610], knee: [kneeX, 1263],
  kneeRadius: 58, kneePush: push, sideSign: 1,
  restTop: [720, 850], restBottom: [700, 1610],
});
const sinColision = lat(645);
check('sin colisión el lateral tiene 2 nodos',
  sinColision.nodes.length === 2 && !sinColision.hasKneeNode
  && sinColision.amount === 0);
const colision = lat(700, 30);
check('al colisionar la rodilla aparece un nodo nuevo',
  colision.nodes.length === 3 && colision.hasKneeNode
  && colision.amount > 0.9, `amount ${colision.amount}`);
check('el nodo nuevo empuja el lateral hacia afuera',
  colision.pushPt[0] > 720, String(colision.pushPt[0]));
check('el empuje es una curva pequeña acotada',
  colision.pushPt[0] - 712 <= 60, String(colision.pushPt[0]));
// Aparición/desaparición suave: amount continuo con la penetración.
let maxJump = 0, prev = lat(630).amount;
for (let x = 632; x <= 720; x += 2) {
  const a = lat(x, 20).amount;
  maxJump = Math.max(maxJump, Math.abs(a - prev)); prev = a;
}
check('el nodo aparece y desaparece sin saltos', maxJump < 0.12,
  `salto máx ${maxJump.toFixed(3)}`);
check('con amount 0 la curva es la de 2 nodos',
  near(sinColision.pts[9][0], 710, 26), String(sinColision.pts[9][0]));

// --- Modelo 2 con el nuevo enfoque ---
check('piel solo en brazos, tobillos y pies (+ manos/rostro)',
  PIEL_PARTES.every((p) => !/torso|pierna|muslo|pantorrilla/i.test(p))
  && PIEL_PARTES.includes('brazoDer') && PIEL_PARTES.includes('tobilloDer')
  && PIEL_PARTES.includes('pieDer'));
const reposo = ropaCurvasModelo2(0.6);
check('reposo: laterales de 2 nodos',
  reposo.piernaN.outer.nodes.length === 2
  && reposo.piernaN.inner.nodes.length === 2
  && reposo.piernaF.outer.nodes.length === 2);
const flexion = ropaCurvasModelo2(9.8);
check('flexión: nodo de rodilla en el lateral externo cercano',
  flexion.piernaN.outer.hasKneeNode && flexion.piernaN.outer.amount > 0.9,
  `amount ${flexion.piernaN.outer.amount}`);
const cierre = ropaCurvasModelo2(12.8);
check('cierre: el nodo de rodilla desapareció',
  !cierre.piernaN.outer.hasKneeNode && cierre.piernaN.outer.amount === 0);
const caminata = ropaCurvasModelo2(6.8);
check('caminata: la rodilla empuja el lateral',
  caminata.piernaN.outer.amount > 0.5,
  `amount ${caminata.piernaN.outer.amount}`);
// La ropa da la forma: el contorno del pantalón cubre la cadera.
const xs = reposo.piernaN.pts.map((p) => p[0]);
check('pantalón ancho cubre hasta la cadera visible',
  Math.max(...xs) > 700, String(Math.max(...xs)));
check('top con nodos y curvas', reposo.top.nodes.length === 8
  && reposo.top.pts.length > 60);

// --- Zapatilla mejorada ---
const ankle = [621, 1635];
const apoyo = heelShoeGeometry({ ankle, gait: gaitState(0.25) });
check('apoyo completo: talón y punta en el suelo',
  near(apoyo.heelBottom[1], apoyo.soleY, 1.5)
  && near(apoyo.toeBottom[1], apoyo.soleY, 1.5),
  `${apoyo.heelBottom[1].toFixed(1)} / ${apoyo.toeBottom[1].toFixed(1)} vs ${apoyo.soleY}`);
const talon = heelShoeGeometry({ ankle, gait: gaitState(0.52) });
check('elevación de talón: el talón sube, la punta queda',
  talon.heelBottom[1] < apoyo.soleY - 18
  && near(talon.toeBottom[1], apoyo.soleY, 2),
  `talón ${talon.heelBottom[1].toFixed(1)} punta ${talon.toeBottom[1].toFixed(1)}`);
const punta = heelShoeGeometry({ ankle, gait: gaitState(0.60) });
check('flexión de punta: segmento delantero plano en el suelo',
  near(punta.toeBottom[1], apoyo.soleY, 2)
  && punta.heelBottom[1] < talon.heelBottom[1] + 6);
check('zapatilla con pie visible, talón y brillo',
  apoyo.footSkin.length > 20 && apoyo.heel.length === 4
  && apoyo.highlight.length > 10);

// Determinismo del fotograma completo con el nuevo enfoque.
const hash = (t) => createHash('sha256')
  .update(JSON.stringify(frameDrawListModelo2(t))).digest('hex');
check('determinismo frame(t)', hash(9.8) === hash(9.8));
check('fotograma con nodos visibles en flexión',
  frameDrawListModelo2(9.8).some((d) => d.type === 'circle' && d.r === 17));

console.log(`\ntest-curvas-dinamicas: ${ok}/${ok + fail}`);
process.exit(fail ? 1 : 0);
