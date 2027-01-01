// Pruebas Fase 3: zonas, recuperación de forma, arrugas y determinismo.
import { Skeleton, buildStripMesh, V } from '../src/engine.js';
import { Garment, deformGarmentPart, garmentDrawList, zoneAt } from '../src/clothing.js';
import { frameDrawList } from '../src/demo.js';
import { createHash } from 'node:crypto';

let fail = 0;
const check = (name, cond) => { console.log(cond ? 'OK  ' : 'FAIL', name); if (!cond) fail++; };

const zones = [
  { name: 'pecho', from: 0, to: 0.6, stiffness: 0.85, wrinkle: 0.25 },
  { name: 'axila', from: 0.6, to: 1, stiffness: 0.1, wrinkle: 1 },
];
check('zona por s', zoneAt(zones, 0.3).name === 'pecho' && zoneAt(zones, 0.9).name === 'axila');

function buildPart() {
  const sk = new Skeleton();
  const sh = sk.add('sh', null, [0, 0], 100, { bindAngle: Math.PI / 2 });
  const el = sk.add('el', 'sh', [0, 100], 100, { bindAngle: Math.PI / 2 });
  const mesh = buildStripMesh({
    chain: [
      { bone: sh, from: [0, 0], to: [0, 100] },
      { bone: el, from: [0, 100], to: [0, 200] },
    ],
    widthAt: () => 30,
    colorAt: () => [200, 100, 100, 255],
    ringsPerBone: 12,
  });
  return { sk, el, part: { id: 'manga', mesh, zones, foldColor: [0, 0, 0] } };
}

// Recuperación: flexión cero y pose de reposo => vértices = bind exactos.
{
  const { part } = buildPart();
  const { deformed } = deformGarmentPart(part, [{ sJoint: 0.5, flex: 0, innerSign: -1 }]);
  const maxErr = Math.max(...deformed.map((p, i) => V.len(V.sub(p, part.mesh.vertices[i].bind))));
  check('recuperación de forma (flex 0)', maxErr < 1e-9);
}

// Arrugas: con flexión, la malla se desplaza respecto al skinning liso y
// aparecen líneas de pliegue con alfa > 0; sin flexión no hay pliegues.
{
  const { el, part } = buildPart();
  el.setAngle(-1.4);
  const flexed = deformGarmentPart(part, [{ sJoint: 0.5, flex: -1.4, innerSign: -1 }]);
  const folds = flexed.draw.filter((d) => d.type === 'line' && d.stroke[3] > 20);
  check('pliegues visibles al flexionar', folds.length >= 3);
  const still = deformGarmentPart(part, [{ sJoint: 0.5, flex: 0, innerSign: -1 }]);
  check('sin pliegues sin flexión', still.draw.every((d) => d.type !== 'line'));
  // La arruga mueve vértices cerca de la articulación más que lejos.
  const near = part.mesh.vertices.map((v, i) => [Math.abs(v.sGlobal - 0.5), V.len(V.sub(flexed.deformed[i], still.deformed[i]))]);
  const nearMax = Math.max(...near.filter(([d]) => d < 0.12).map(([, e]) => e));
  const farMax = Math.max(...near.filter(([d]) => d > 0.35).map(([, e]) => e));
  check('arruga localizada en articulación', nearMax > 2 && nearMax > farMax * 2);
}

// Zona rígida cede menos que zona flexible ante la misma compresión.
{
  const mk = (stiffness) => {
    const { el, part } = buildPart();
    part.zones = [{ name: 'z', from: 0, to: 1, stiffness, wrinkle: 0 }];
    el.setAngle(-1.4);
    return deformGarmentPart(part, [{ sJoint: 0.5, flex: -1.4, innerSign: -1 }]).deformed;
  };
  const rigid = mk(0.9), flexy = mk(0.05);
  const { part } = buildPart();
  const idx = part.mesh.vertices.findIndex((v) => Math.abs(v.sGlobal - 0.5) < 0.03 && v.side === -1);
  check('zona rígida se comprime menos', V.len(V.sub(rigid[idx], flexy[idx])) > 0.5);
}

// Determinismo de la demo completa (aceptación 10 se mantiene en Fase 3).
{
  const h = (t) => createHash('sha256').update(JSON.stringify(frameDrawList(t))).digest('hex');
  check('frame(t) determinista t=2.4', h(2.4) === h(2.4));
  check('frame(t) determinista t=5.8', h(5.8) === h(5.8));
  check('frame(t) cambia con t', h(2.4) !== h(5.8));
}

// GarmentDrawList compone partes.
{
  const { part } = buildPart();
  const g = new Garment('camiseta', [part]);
  check('garmentDrawList', garmentDrawList(g, { manga: [] }).length > 0);
}
process.exit(fail ? 1 : 0);
