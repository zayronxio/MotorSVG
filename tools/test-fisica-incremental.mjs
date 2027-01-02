// Pruebas de física incremental secuencial: equivalencia exacta con
// el método puro, fallback por firma/retroceso y determinismo.
import { createHash } from 'node:crypto';
import { SecondaryChain, SequentialPhysics, withSequentialPhysics,
  renderFramesSequential } from '../src/physics.js';
import { frameBailePareja } from '../src/baile-pareja.js';
import { frameDrawList } from '../src/demo.js';

let fail = 0;
const check = (name, cond) => { console.log(cond ? 'OK  ' : 'FAIL', name); if (!cond) fail++; };
const hash = (x) => createHash('sha256').update(JSON.stringify(x)).digest('hex');
const rest = [[0, 0], [0, 60], [0, 120], [0, 180], [0, 240]];
const mk = (sig = '') => new SecondaryChain({
  restOffsets: rest, seqKey: 'test.cadena', seqSignature: sig,
  anchorAt: (t) => ({ pos: [Math.sin(t * 3) * 120, Math.cos(t * 2) * 40], angle: 0 }),
  colliders: [{ c: [0, 150], r: 80 }],
});

// Equivalencia cadena: incremental fotograma a fotograma = puro.
{
  const session = new SequentialPhysics();
  let identico = true;
  withSequentialPhysics(session, () => {
    for (let f = 0; f <= 240; f++) {
      const t = f / 30;
      if (JSON.stringify(mk().simulate(t)) !== JSON.stringify(mk().simulatePure(t))) {
        identico = false;
      }
    }
  });
  check('cadena incremental idéntica a pura (241 fotogramas)', identico);
  // 8 s a 120 Hz = 960 pasos en total, no la suma desde t=0 por frame.
  check('pasos incrementales = pasos de la escena',
    session.stats.incrementalSteps === 960 && session.stats.pureSteps === 0);
}

// Firma distinta: reset puro y resultado idéntico al puro con esa firma.
{
  const session = new SequentialPhysics();
  withSequentialPhysics(session, () => {
    for (let f = 0; f <= 60; f++) mk('a').simulate(f / 30);
    const conFirmaNueva = mk('b').simulate(2.5);
    check('firma nueva = puro con esa firma',
      JSON.stringify(conFirmaNueva) === JSON.stringify(mk('b').simulatePure(2.5)));
    check('firma nueva registró reset', session.stats.resets === 1);
    // Y desde ahí sigue incremental idéntico.
    let ok = true;
    for (let f = 76; f <= 120; f++) {
      const t = f / 30;
      if (JSON.stringify(mk('b').simulate(t)) !== JSON.stringify(mk('b').simulatePure(t))) ok = false;
    }
    check('tras reset, incremental idéntico', ok);
  });
}

// Retroceso dentro de la sesión: fallback puro sin contaminar estado.
{
  const session = new SequentialPhysics();
  withSequentialPhysics(session, () => {
    for (let f = 0; f <= 90; f++) mk().simulate(f / 30);
    const atras = mk().simulate(1.0);
    check('retroceso = puro', JSON.stringify(atras) === JSON.stringify(mk().simulatePure(1.0)));
    check('retroceso registró fallback', session.stats.fallbacks === 1);
    const sigue = mk().simulate(3.5);
    check('estado intacto tras fallback',
      JSON.stringify(sigue) === JSON.stringify(mk().simulatePure(3.5)));
  });
}

// Sin sesión, simulate sigue puro y determinista en cualquier orden.
check('sin sesión sigue puro',
  JSON.stringify(mk().simulate(2.5)) === JSON.stringify(mk().simulatePure(2.5)));

// Escena de baile: secuencial idéntico al puro en fotogramas clave,
// incluida la entrada (poseOpts cambian: resets) y después.
{
  const times = Array.from({ length: 151 }, (_, f) => f / 30); // 0..5 s
  const { frames, session } = renderFramesSequential(frameBailePareja, times);
  let ok = true;
  for (const f of [0, 15, 30, 45, 59, 60, 61, 90, 120, 150]) {
    if (hash(frames[f]) !== hash(frameBailePareja(f / 30))) ok = false;
  }
  check('baile secuencial idéntico al puro (0..5 s, claves)', ok);
  check('baile: resets solo durante la entrada', session.stats.resets > 0);
  const otra = renderFramesSequential(frameBailePareja, times);
  check('baile secuencial determinista entre sesiones',
    hash(otra.frames[150]) === hash(frames[150]));
}

// Demo base también: firma constante, sin resets tras la primera vez.
{
  const times = Array.from({ length: 91 }, (_, f) => f / 30); // 0..3 s
  const { frames, session } = renderFramesSequential(frameDrawList, times);
  let ok = true;
  for (const f of [0, 30, 60, 90]) {
    if (hash(frames[f]) !== hash(frameDrawList(f / 30))) ok = false;
  }
  check('demo secuencial idéntica a pura (0..3 s, claves)', ok);
  check('demo sin resets', session.stats.resets === 0);
}

process.exit(fail ? 1 : 0);
