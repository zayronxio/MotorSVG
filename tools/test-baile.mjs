// Pruebas de las escenas de baile: con motor y tradicional.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { frameBailePareja, posicionesBaile, baileSinEmpalmar }
  from '../src/baile-pareja.js';
import { frameBaileTradicional } from '../src/baile-tradicional.js';

let fallos = 0;
const check = (nombre, ok) => {
  console.log(`${ok ? 'OK  ' : 'FALLO'} ${nombre}`);
  if (!ok) fallos++;
};
const hash = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex');

check('motor: fotograma completo', frameBailePareja(5.25).length > 800);
check('tradicional: fotograma completo', frameBaileTradicional(5.25).length > 80);
check('motor determinista', hash(frameBailePareja(7.5)) === hash(frameBailePareja(7.5)));
check('tradicional determinista',
  hash(frameBaileTradicional(7.5)) === hash(frameBaileTradicional(7.5)));
let libres = true;
for (let t = 0; t < 24; t += 0.25) libres = libres && baileSinEmpalmar(t);
check('baile sin empalmar huellas bloqueantes', libres);
const p1 = posicionesBaile(5.25), p2 = posicionesBaile(5.75);
check('desplazamiento lateral con el paso', Math.abs(p1.a.x - p2.a.x) > 20);
const srcTrad = readFileSync(new URL('../src/baile-tradicional.js', import.meta.url), 'utf8');
check('tradicional no importa el motor', !/^\s*import\s/m.test(srcTrad));
check('poses cambian dentro del ciclo',
  hash(frameBailePareja(15.0)) !== hash(frameBailePareja(15.25))
  && hash(frameBaileTradicional(15.0)) !== hash(frameBaileTradicional(15.25)));
if (fallos) process.exit(1);
console.log('Todas las pruebas de baile pasan');
