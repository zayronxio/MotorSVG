// Pruebas del Modelo 2 femenino rescatado/mejorado y del
// compilador híbrido SVG. Uso: node tools/test-modelo2.mjs
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { compileSvgTemplate } from '../src/svg-compiler.js';
import {
  frameDrawListModelo2, hemChains, medidasModelo2, poseModelo2,
} from '../src/personaje-modelo2.js';
import { FICHA } from '../src/personaje-chica.js';
import { articulacionesModelo2 } from '../src/personaje-modelo2.js';
import { V } from '../src/engine.js';

let ok = 0, fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) { ok++; console.log(`  ok ${name}`); }
  else { fail++; console.log(`  FALLO ${name} ${extra}`); }
};
const near = (a, b, tol) => Math.abs(a - b) <= tol;

const svg = readFileSync(new URL(
  '../personajes/modelo-2-femenino/base.svg', import.meta.url), 'utf8');
const compiled = compileSvgTemplate(svg);

check('plantilla con capas semánticas', ['piel', 'ropa-top', 'ropa-pantalon',
  'cabello-trasero', 'rostro', 'calzado'].every((l) => compiled.layers.includes(l)),
  compiled.layers.join(','));
check('pivotes con nombres del motor', compiled.motorPivots.shN === 'hombroDer'
  && compiled.motorPivots.hipF === 'caderaIzq');
check('pivote hombroDer = ficha', near(compiled.pivots.hombroDer[0], 44, 0.01)
  && near(compiled.pivots.hombroDer[1], 118, 0.01));
check('pivote tobillo = 4.50 H', near(compiled.pivots.tobilloDer[1] / 100, 4.50, 0.01));
const shJoint = compiled.skeleton.get('shN').jointPos();
check('esqueleto compilado: hombro en su pivote',
  near(shJoint[0], 540 + 44 * 3, 0.01) && near(shJoint[1], 285 + 118 * 3, 0.01));
check('longitud muslo compilada = 1.23 H',
  near(compiled.skeleton.get('hipN').length / FICHA.Hpx, 1.23, 0.02),
  String(compiled.skeleton.get('hipN').length / FICHA.Hpx));
const waist = compiled.shape.halfWidthAt(185);
const hipMax = compiled.shape.halfWidthAt(218);
check('forma compilada: cintura contorneada < cadera', waist < hipMax,
  `${waist} vs ${hipMax}`);
check('forma compilada: máximo cadera amplia 1.23 H', near(hipMax * 2 / FICHA.Hpx, 1.23, 0.01));
let threw = false;
try { compileSvgTemplate('<svg></svg>'); } catch { threw = true; }
check('compilador rechaza plantilla sin pivotes', threw);

const m = medidasModelo2();
check('altura total 4.70 H', near(m.alturaTotalH, 4.70, 0.001));
check('hombro visible = cadera visible', near(m.hombroVisibleH, m.caderaVisibleH, 0.02),
  `${m.hombroVisibleH} vs ${m.caderaVisibleH}`);
check('torso 30% más compacto: 0.85 H', near(m.torsoH, 0.85, 0.01), String(m.torsoH));
check('pierna larga 2.47 H', near(m.piernaH, 2.47, 0.02), String(m.piernaH));
check('cadera amplia 1.23 H y cintura 0.68 H',
  near(m.caderaVisibleH, 1.23, 0.01) && near(m.cinturaH, 0.68, 0.01),
  `${m.caderaVisibleH} / ${m.cinturaH}`);

// Bajo del pantalón: en caminata se desplaza más que en reposo y
// respeta la colisión por cápsulas de pierna.
const hemAt = (t) => hemChains().extN.simulate(t);
const rest = hemAt(0.6);
const walk = hemAt(6.8);
const rel = (pts) => V.sub(pts[pts.length - 1], pts[0]);
const tipMove = V.len(V.sub(rel(walk), rel(rest)));
check('bajo ancho reacciona al caminar', tipMove > 14, `desviación ${tipMove.toFixed(1)} px`);
{
  const pose = poseModelo2(6.8);
  const J = articulacionesModelo2(pose);
  const segDist = (p, a, b) => {
    const ab = V.sub(b, a);
    const f = Math.max(0, Math.min(1, V.dot(V.sub(p, a), ab) / V.dot(ab, ab)));
    return V.len(V.sub(p, V.add(a, V.mul(ab, f))));
  };
  let minClear = Infinity;
  for (const p of walk.slice(1)) {
    minClear = Math.min(minClear,
      segDist(p, J.caderaDer, J.rodillaDer) - 60,
      segDist(p, J.rodillaDer, J.tobilloDer) - 56);
  }
  check('bajo no atraviesa la cápsula de la pierna', minClear >= -1.5,
    `holgura mínima ${minClear.toFixed(1)} px`);
}
// Determinismo del fotograma completo.
const hash = (t) => createHash('sha256')
  .update(JSON.stringify(frameDrawListModelo2(t))).digest('hex');
check('determinismo frame(t)', hash(6.4) === hash(6.4));
check('fotograma con dibujo completo', frameDrawListModelo2(0.6).length > 120);
check('pose referencia flexiona pierna lejana',
  (poseModelo2(9.7).refPose || 0) > 0.9);

console.log(`\ntest-modelo2: ${ok}/${ok + fail}`);
process.exit(fail ? 1 : 0);
