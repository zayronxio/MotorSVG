// Prueba de proporciones de la chica joven contra la ficha.
import { FICHA, medidasReposo, frameDrawList } from '../src/personaje-chica.js';

let fallos = 0;
const cerca = (nombre, valor, esperado, tol) => {
  const ok = Math.abs(valor - esperado) <= tol;
  console.log(`${ok ? 'OK  ' : 'FALLO'} ${nombre}: ${valor.toFixed(3)} H (ficha ${esperado} ±${tol})`);
  if (!ok) fallos++;
};
const m = medidasReposo();
cerca('hombros (pivote a pivote)', m.hombrosH, FICHA.anchosH.hombros, 0.01);
cerca('brazo superior', m.brazoSuperiorH, 0.72, 0.04);
cerca('antebrazo', m.antebrazoH, 0.68, 0.04);
cerca('muslo', m.musloH, 0.95, 0.04);
cerca('pantorrilla', m.pantorrillaH, 0.85, 0.04);
cerca('tobillo Y', m.tobilloYH, 4.65, 0.01);
// Determinismo: mismo t, misma lista (hash simple)
const hash = (t) => JSON.stringify(frameDrawList(t)).length
  + frameDrawList(t).reduce((a, d) => a + (d.pts ? d.pts[0][0] : d.x || 0), 0);
const h1 = hash(2.0), h2 = hash(7.0);
console.log(`${h1 === hash(2.0) ? 'OK  ' : 'FALLO'} frame(t) determinista t=2.0`);
if (h1 !== hash(2.0)) fallos++;
console.log(`${h1 !== h2 ? 'OK  ' : 'FALLO'} frame(t) cambia con t`);
if (h1 === h2) fallos++;
// Corrección MotorSVG 2.0: altura total geométrica 4.95 H
// (tobillo 4.65 H + calzado 0.30 H); la ficha declaraba 4.45 H.
cerca('altura total corregida', m.alturaConCalzadoH, 4.95, 0.01);
cerca('altura total en FICHA', FICHA.alturaTotalH, 4.95, 0.001);
console.log(`altura total: ${m.alturaConCalzadoH.toFixed(2)} H `
  + `(corregida; la ficha declaraba ${FICHA.alturaTotalDeclaradaOriginalH} H)`);
process.exit(fallos ? 1 : 0);
