// Issue #10: mejoras visuales y anatómicas en piel y ropa, por partes.
import { Skeleton, buildStripMesh, V } from '../src/engine.js';
import { deformGarmentPart, garmentMarginFloor } from '../src/clothing.js';
let fail = 0;
const check = (name, cond) => { console.log(cond ? 'OK  ' : 'FAIL', name); if (!cond) fail++; };

// 1. Margen mínimo piel–ropa en flexión máxima.
function sleevePart(withMargin) {
  const sk = new Skeleton();
  const sh = sk.add('sh', null, [0, 0], 100, { bindAngle: Math.PI / 2 });
  const el = sk.add('el', 'sh', [0, 100], 100, { bindAngle: Math.PI / 2 });
  el.setAngle(-2.4); // flexión cerrada, más allá del rango de demo
  const mesh = buildStripMesh({
    chain: [{ bone: sh, from: [0, 0], to: [0, 100] }, { bone: el, from: [0, 100], to: [0, 200] }],
    widthAt: () => 30, colorAt: () => [80, 160, 200, 255], ringsPerBone: 20,
  });
  const part = { id: 'manga', mesh, zones: [{ name: 'manga', from: 0, to: 1, stiffness: 0.1, wrinkle: 1 }] };
  if (withMargin) { part.innerHalfAt = () => 28; part.minMargin = 4; }
  return part;
}
function minInnerHalf(part) {
  const { deformed } = deformGarmentPart(part, [{ sJoint: 0.5, flex: -2.4, innerSign: -1 }]);
  const C = part.mesh.cols.length; let min = Infinity;
  part.mesh.rings.forEach((r, ri) => {
    if (Math.abs(r.sGlobal - 0.5) < 0.12) {
      min = Math.min(min, V.len(V.sub(deformed[ri * C], deformed[ri * C + 2])));
    }
  });
  return min;
}
check('issue10.1 sin margen la prenda se mete en la piel (defecto)', minInnerHalf(sleevePart(false)) < 28);
check('issue10.1 con margen el borde queda fuera de piel+4', minInnerHalf(sleevePart(true)) >= 31.5);
check('issue10.1 piso de ancho calculado', Math.abs(garmentMarginFloor(sleevePart(true), sleevePart(true).mesh.vertices.find(v => v.side === -1)) - 32 / 30) < 1e-9);
check('issue10.1 sin innerHalfAt no hay piso', garmentMarginFloor(sleevePart(false), sleevePart(false).mesh.vertices[0]) === 0);
process.exit(fail ? 1 : 0);
