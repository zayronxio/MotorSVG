// Compilador mínimo del pipeline híbrido SVG + física (propuesta
// rescatada de la rama propuesta/modelo-2-y-masculino, PR #3).
//
// Lee una plantilla SVG estructurada —capas semánticas
// (data-layer), pivotes marcados con nombres del motor
// (id="pivot-shN" data-name="hombroDer") y estaciones del
// esqueleto de forma (data-stations="y:half,...")— y genera:
//   - pivotes normalizados (unidades de ficha, 100 = 1 H)
//   - un Skeleton del motor con la jerarquía y longitudes reales
//   - un esqueleto de forma (body-shape) con esas estaciones
//
// Limitación honesta: NO muestrea paths arbitrarios para generar
// mallas por tiras. Un path de pantalón con dos piernas no trae
// topología de anillos/columnas, y esa parte sigue sin resolver;
// las mallas del personaje se construyen por código desde los
// pivotes y estaciones que este compilador entrega.
import { Skeleton, V } from './engine.js';
import { createBodyShape } from './body-shape.js';

// Jerarquía del motor: hueso -> [padre, pivote anatómico, pivote extremo]
export const BONE_SPEC = {
  pelvis: [null, 'pelvis', 'cintura'],
  spine: ['pelvis', 'cintura', 'pecho'],
  chest: ['spine', 'pecho', 'cuello'],
  neck: ['chest', 'cuello', 'centroCabeza'],
  head: ['neck', 'centroCabeza', null],
  shN: ['chest', 'hombroDer', 'codoDer'],
  elN: ['shN', 'codoDer', 'munecaDer'],
  shF: ['chest', 'hombroIzq', 'codoIzq'],
  elF: ['shF', 'codoIzq', 'munecaIzq'],
  hipN: ['pelvis', 'caderaDer', 'rodillaDer'],
  kneeN: ['hipN', 'rodillaDer', 'tobilloDer'],
  hipF: ['pelvis', 'caderaIzq', 'rodillaIzq'],
  kneeF: ['hipF', 'rodillaIzq', 'tobilloIzq'],
};

const attr = (tag, name) => {
  const m = tag.match(new RegExp(`${name}="([^"]*)"`));
  return m ? m[1] : null;
};

// Parsea la plantilla. scale: unidades SVG por unidad de ficha
// (100 = 1 H); origin: [x, y] del eje del cuerpo en el SVG a la
// altura y=0 de la ficha. Devuelve pivotes en unidades de ficha.
export function parseSvgTemplate(svg, { scale = 3, origin = [400, 0] } = {}) {
  const layers = [...svg.matchAll(/data-layer="([^"]+)"/g)].map((m) => m[1]);
  const pivots = {};
  const motorPivots = {};
  for (const m of svg.matchAll(/<circle\b[^>]*>/g)) {
    const tag = m[0];
    const id = attr(tag, 'id') || '';
    if (!id.startsWith('pivot-')) continue;
    const name = attr(tag, 'data-name');
    const cx = parseFloat(attr(tag, 'cx'));
    const cy = parseFloat(attr(tag, 'cy'));
    if (!name || !Number.isFinite(cx) || !Number.isFinite(cy)) {
      throw new Error(`svg-compiler: pivote mal formado: ${tag}`);
    }
    pivots[name] = [(cx - origin[0]) / scale, (cy - origin[1]) / scale];
    motorPivots[id.slice('pivot-'.length)] = name;
  }
  const stationsRaw = attr(svg, 'data-stations');
  const torsoStations = stationsRaw
    ? stationsRaw.split(',').map((pair) => {
      const [y, half] = pair.split(':').map(Number);
      return { y, half };
    })
    : [];
  return { layers, pivots, motorPivots, torsoStations };
}

// Compila: valida pivotes requeridos, construye Skeleton y forma.
// toWorld: pivote de ficha [x, y] -> px del lienzo.
export function compileSvgTemplate(svg, { scale = 3, origin = [400, 0],
  toWorld = ([x, y]) => [540 + x * 3, 285 + y * 3] } = {}) {
  const parsed = parseSvgTemplate(svg, { scale, origin });
  const missing = [];
  for (const [parent, from, to] of Object.values(BONE_SPEC)) {
    if (!parsed.pivots[from]) missing.push(from);
    if (to && !parsed.pivots[to]) missing.push(to);
  }
  if (missing.length) {
    throw new Error(`svg-compiler: faltan pivotes: ${[...new Set(missing)].join(', ')}`);
  }
  if (parsed.torsoStations.length < 3) {
    throw new Error('svg-compiler: faltan estaciones de forma (data-stations)');
  }
  const world = Object.fromEntries(
    Object.entries(parsed.pivots).map(([k, v]) => [k, toWorld(v)]));
  const skeleton = new Skeleton();
  for (const [id, [parent, from, to]] of Object.entries(BONE_SPEC)) {
    const length = to ? V.len(V.sub(world[to], world[from])) : 0;
    const bindAngle = to
      ? Math.atan2(world[to][1] - world[from][1], world[to][0] - world[from][0])
      : 0;
    skeleton.add(id, parent, world[from], length, { bindAngle });
  }
  const shape = createBodyShape({ torsoStations: parsed.torsoStations });
  return { ...parsed, world, skeleton, shape };
}
