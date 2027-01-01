// Issue #10: mejoras visuales y anatómicas en piel y ropa, por partes.
import { Skeleton, buildStripMesh, V, smoothQuadPoints, catmullRomPoint } from '../src/engine.js';
import { deformGarmentPart, garmentMarginFloor, directionalFold, tensionFocus } from '../src/clothing.js';
import { correctiveLocal, CORRECTIVE_PRESETS } from '../src/advanced-deformation.js';
import { FreeEdge, freeEdgeChains } from '../src/physics.js';
import { frameDrawList } from '../src/demo.js';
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
// 2. Correctivos asimétricos proximal/distal.
{
  const info = { sJoint: 0.5, flex: -1.8, innerSign: -1, type: 'codo' };
  const prox = correctiveLocal({ sGlobal: 0.38, side: -1 }, info).widthScale;
  const dist = correctiveLocal({ sGlobal: 0.62, side: -1 }, info).widthScale;
  check('issue10.2 compresión proximal más ancha que distal', prox < dist - 0.03);
  const proxOut = correctiveLocal({ sGlobal: 0.38, side: 1 }, info).widthScale;
  const distOut = correctiveLocal({ sGlobal: 0.62, side: 1 }, info).widthScale;
  check('issue10.2 bulto proximal mayor que distal', proxOut > distOut + 0.03);
  check('issue10.2 presets con falloff asimétrico', Object.values(CORRECTIVE_PRESETS).every(p => p.falloffProximal > p.falloffDistal));
  check('issue10.2 en la junta el efecto se conserva', correctiveLocal({ sGlobal: 0.5, side: -1 }, info).widthScale < 0.85);
}
// 3. Pliegues direccionales hacia el punto de tensión.
{
  const part = sleevePart(false);
  const item = { sJoint: 0.5, flex: -2.0, innerSign: -1 };
  const focus = tensionFocus(part.mesh, item);
  check('issue10.3 foco en el borde interior de la junta', Math.abs(focus[0]) > 20 && Math.abs(focus[1] - 100) < 15);
  // Misma s, distinto lado: la fase radial difiere (no es onda en s).
  const vs = part.mesh.vertices.filter(v => Math.abs(v.sGlobal - 0.42) < 0.02);
  const vals = vs.map(v => directionalFold(part.mesh, v, item));
  check('issue10.3 pliegue varía a través del ancho', Math.max(...vals) - Math.min(...vals) > 0.5);
  // Continuidad: vértices vecinos no saltan de cresta a valle.
  let maxJump = 0;
  const edge = part.mesh.vertices.filter(v => v.side === -1);
  for (let i = 1; i < edge.length; i++) maxJump = Math.max(maxJump, Math.abs(directionalFold(part.mesh, edge[i], item) - directionalFold(part.mesh, edge[i-1], item)));
  check('issue10.3 pliegue continuo entre anillos', maxJump < 1.2);
  const { draw } = deformGarmentPart(part, [item]);
  check('issue10.3 líneas de pliegue presentes', draw.some(d => d.type === 'line' && d.stroke[3] > 20));
}
// 4. Inercia en bordes libres.
{
  const part = sleevePart(false);
  // Ancla que se mueve de golpe: la cadena retrasa respecto al reposo.
  const anchorAt = (tau) => ({ pos: [tau < 0.5 ? 0 : 120, 0], angle: 0 });
  const chains = freeEdgeChains([{ anchorAt }, { anchorAt }, { anchorAt }]);
  const edge = new FreeEdge({ chains, edge: 'end', depth: 0.35, maxOffset: [18, 10] });
  const deformed = part.mesh.vertices.map(v => [...v.bind]);
  const before = deformed.map(p => [...p]);
  const applied = edge.apply(part.mesh, deformed, 0.75);
  check('issue10.4 el borde libre se desplaza con retraso', applied > 1);
  const C = part.mesh.cols.length;
  const startMoved = Math.max(...deformed.slice(0, C).map((p, i) => V.len(V.sub(p, before[i]))));
  const endMoved = Math.max(...deformed.slice(-C).map((p, i) => V.len(V.sub(p, before[before.length - C + i]))));
  check('issue10.4 inercia concentrada en el borde, no en la raíz', endMoved > startMoved + 1 && startMoved < 0.01);
  // Determinismo de la demo con mangas/faldón con inercia.
  check('issue10.4 demo determinista con bordes libres', JSON.stringify(frameDrawList(2.4)) === JSON.stringify(frameDrawList(2.4)));
}
// 5. Contorno curvo en articulaciones.
{
  const part = sleevePart(false);
  const rings = part.mesh.rings;
  const gapNearJoint = Math.abs(rings[19].sGlobal - rings[18].sGlobal);
  const gapCenter = Math.abs(rings[10].sGlobal - rings[9].sGlobal);
  check('issue10.5 anillos concentrados cerca de la junta', gapNearJoint < gapCenter * 0.8);
  check('issue10.5 Catmull-Rom pasa por los extremos',
    V.len(V.sub(catmullRomPoint([0,0],[10,0],[20,10],[30,10],0),[10,0]))<1e-9
    && V.len(V.sub(catmullRomPoint([0,0],[10,0],[20,10],[30,10],1),[20,10]))<1e-9);
  const { deformed } = deformGarmentPart(part, [{ sJoint: 0.5, flex: -2.4, innerSign: -1 }]);
  const C = part.mesh.cols.length;
  const quad = part.mesh.quads.find(q => Math.abs(part.mesh.vertices[q[0]].sGlobal - 0.45) < 0.03 && part.mesh.vertices[q[0]].side === -1);
  const pts = smoothQuadPoints(part.mesh, deformed, quad);
  check('issue10.5 quad subdividido con bordes curvos', pts.length > 4);
  // El punto medio curvo se aparta de la cuerda recta en flexión.
  const a = deformed[quad[0]], b = deformed[quad[3]];
  const midStraight = V.lerp(a, b, 0.5);
  const deviation = Math.max(...pts.map(p => V.len(V.sub(p, midStraight))));
  check('issue10.5 el contorno se curva, no es la cuerda', deviation > 0.5);
  {
    const area2 = (poly) => Math.abs(poly.reduce((acc,p,i)=>{const q=poly[(i+1)%poly.length];return acc+p[0]*q[1]-q[0]*p[1];},0))/2;
    const quadPts = quad.map(i => deformed[i]);
    check('issue10.5 quad curvo sin bowtie (área conservada)', Math.abs(area2(pts)-area2(quadPts)) < area2(quadPts)*0.35);
  }
  check('issue10.5 extremos del quad exactos', pts.some(p => V.len(V.sub(p, a)) < 1e-9) && pts.some(p => V.len(V.sub(p, b)) < 1e-9));
}
process.exit(fail ? 1 : 0);
