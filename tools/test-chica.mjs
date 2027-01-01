// Prueba de proporciones de la chica joven contra la ficha.
import { FICHA, medidasReposo, frameDrawList } from '../src/personaje-chica.js';

let fallos = 0;
const cerca = (nombre, valor, esperado, tol) => {
  const ok = Math.abs(valor - esperado) <= tol;
  console.log(`${ok ? 'OK  ' : 'FALLO'} ${nombre}: ${valor.toFixed(3)} H (ficha ${esperado} ±${tol})`);
  if (!ok) fallos++;
};
const m = medidasReposo();
cerca('hombros (pivote a pivote, compactos)', m.hombrosH, 0.80, 0.01);
cerca('caderas (pivote a pivote, mas juntas)', m.caderasPivotesH, 0.60, 0.01);
cerca('brazo superior', m.brazoSuperiorH, 0.67, 0.02);
cerca('antebrazo', m.antebrazoH, 0.62, 0.02);
cerca('muslo (pierna +20%)', m.musloH, 1.05, 0.02);
cerca('pantorrilla (pierna +20%)', m.pantorrillaH, 1.05, 0.02);
cerca('tobillo Y', m.tobilloYH, 4.50, 0.01);
// Determinismo: mismo t, misma lista (hash simple)
const hash = (t) => JSON.stringify(frameDrawList(t)).length
  + frameDrawList(t).reduce((a, d) => a + (d.pts ? d.pts[0][0] : d.x || 0), 0);
const h1 = hash(2.0), h2 = hash(7.0);
console.log(`${h1 === hash(2.0) ? 'OK  ' : 'FALLO'} frame(t) determinista t=2.0`);
if (h1 !== hash(2.0)) fallos++;
console.log(`${h1 !== h2 ? 'OK  ' : 'FALLO'} frame(t) cambia con t`);
if (h1 === h2) fallos++;
// Ajuste fino: piernas +20% (2.10 H) y torso 1.22 H ya no cierran
// en 4.45 H; altura total declarada 4.70 H (tobillo 4.50 + suela).
cerca('altura total ajuste fino', m.alturaConCalzadoH, 4.70, 0.01);
cerca('altura total en FICHA', FICHA.alturaTotalH, 4.70, 0.001);
cerca('torso hombro-pelvis (compacto)', m.torsoH, 1.22, 0.01);
cerca('pierna cadera-tobillo (+20%)', m.piernaH, 2.10, 0.02);
cerca('brazo hombro-muñeca', m.brazoH, 1.29, 0.02);
// Pivotes dentro de la silueta: hombro y cadera no en el borde.
const dentro = (nombre, pivoteH, siluetaH) => {
  const ok = pivoteH < siluetaH - 0.1;
  console.log(`${ok ? 'OK  ' : 'FALLO'} ${nombre} dentro de silueta: ${pivoteH.toFixed(2)} < ${siluetaH} H`);
  if (!ok) fallos++;
};
dentro('hombros', m.hombrosH, FICHA.anchosH.hombros);
dentro('caderas', m.caderasPivotesH, FICHA.anchosH.caderas);
// Ajuste fino 2027-01-01: ancho VISIBLE hombro+manga igual al de
// la cadera, piernas 20% más largas que 1.75 H, torso más compacto.
cerca('hombro visible (con manga) = cadera visible', m.hombroVisibleH,
  m.caderaVisibleH, 0.01);
cerca('pierna = 1.75 H × 1.20', m.piernaH, 1.75 * 1.20, 0.02);
const largoOk = m.piernaH > 1.75 && m.torsoH < 1.32;
console.log(`${largoOk ? 'OK  ' : 'FALLO'} pierna +20% y torso más compacto que antes: pierna ${m.piernaH.toFixed(2)} > 1.75, torso ${m.torsoH.toFixed(2)} < 1.32`);
if (!largoOk) fallos++;
console.log(`altura total: ${m.alturaConCalzadoH.toFixed(2)} H (ajuste fino)`);
process.exit(fallos ? 1 : 0);
