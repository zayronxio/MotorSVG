// Curvas dinámicas de ropa (enfoque Modelo 2, 2027-01-01).
//
// La ropa no es una malla de tiras: su contorno es una cadena de
// curvas Bézier cúbicas entre nodos de control que siguen al cuerpo
// y a la física. Cada segmento conoce su longitud de tela en reposo
// (restLength) y su cuerda en reposo (restChord):
//
// - Si los nodos se alejan, la curva se estira y se aplana (la tela
//   no da más de sí: el abombamiento tiende a cero).
// - Si los nodos se acercan por debajo de cierta distancia, la
//   curva SE ACORTA: su longitud efectiva se reduce de forma
//   progresiva en vez de conservar toda la tela sobrante en un
//   bucle. El sobrante que queda se lee como recogido/pliegue
//   (gather 0..1), no como un lazo. Así la prenda no acumula tela
//   imposible cuando una articulación se flexiona.
//
// Lateral de pantalón: cada lateral se dibuja con 2 nodos, uno al
// inicio y otro al final. Cuando la rodilla colisiona con un
// lateral (su superficie empuja más allá de la línea del lateral),
// se agrega dinámicamente un nodo nuevo en el punto de empuje, con
// una curva pequeña que simula la rodilla empujando la tela. La
// cantidad de empuje (amount) entra y sale con smoothstep sobre la
// penetración, así el nodo aparece y desaparece sin saltos: en
// amount=0 el nodo está sobre la línea y la curva es la de 2 nodos.
//
// Todo es función pura de las posiciones: determinista.

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, s) => [a[0] * s, a[1] * s];
const len = (a) => Math.hypot(a[0], a[1]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
const lerpPt = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

// Punto de una Bézier cúbica.
export function cubicAt(p0, c1, c2, p1, t) {
  const u = 1 - t;
  return [0, 1].map((k) => u * u * u * p0[k] + 3 * u * u * t * c1[k]
    + 3 * u * t * t * c2[k] + t * t * t * p1[k]);
}
export function cubicLength(p0, c1, c2, p1, samples = 24) {
  let total = 0, prev = p0;
  for (let i = 1; i <= samples; i++) {
    const p = cubicAt(p0, c1, c2, p1, i / samples);
    total += len(sub(p, prev)); prev = p;
  }
  return total;
}

// Segmento de curva dinámica entre dos nodos.
//   a, b: nodos [x,y]
//   restLength: longitud de tela del segmento en reposo (px)
//   restChord: distancia entre nodos en reposo (px)
//   bulgeDir: dirección preferida de abombamiento (vector, se normaliza)
//   bulge: abombamiento en reposo (px)
//   shorten: fracción máxima de acortamiento cuando los nodos se
//     juntan del todo (0..1). Por defecto la curva puede perder
//     hasta 45% de su longitud efectiva.
// Devuelve controles, puntos muestreados y métricas:
//   chord, effectiveLength (longitud objetivo tras acortar),
//   arcLength (longitud real de la Bézier), gather (recogido 0..1),
//   stretch (estiramiento 0..1).
export function dynamicSegment(a, b, {
  restLength, restChord, bulgeDir = [1, 0], bulge = 0,
  shorten = 0.45, samples = 16,
} = {}) {
  const chordVec = sub(b, a);
  const chord = len(chordVec);
  const dir = chord > 1e-6 ? norm(chordVec) : [0, 1];
  const rest = restLength ?? restChord ?? chord;
  const restC = restChord ?? chord;
  // Acortamiento: cuando la cuerda cae por debajo del 92% de la de
  // reposo, la longitud efectiva empieza a acortarse; con la cuerda
  // al 35% o menos, el acortamiento es máximo. Nunca baja de la
  // cuerda (la curva no puede ser más corta que su cuerda).
  const close = 1 - smoothstep(0.35, 0.92, restC > 0 ? chord / restC : 1);
  const effectiveLength = Math.max(chord * 1.005, rest * (1 - shorten * close));
  const gather = clamp((rest - chord) / Math.max(rest, 1), 0, 1) * (chord < restC ? 1 : 0);
  const stretch = clamp((chord - rest) / Math.max(rest, 1), 0, 1);
  // Abombamiento: el de reposo, reducido al estirar y contenido al
  // acortar para que el sobrante no haga bucle. El exceso de arco
  // sobre la cuerda se reparte como flecha acotada.
  const excess = Math.max(0, effectiveLength - chord);
  const sagitta = Math.min(0.5 * Math.sqrt(Math.max(0, effectiveLength ** 2 - chord ** 2)),
    chord * 0.42 + 8);
  const bulgeNow = clamp(bulge * (1 - stretch * 0.9), -sagitta, sagitta)
    + Math.sign(bulge || 1) * Math.min(excess * 0.22, sagitta * 0.55) * (bulge !== 0 ? 1 : 0);
  const nDir = norm(bulgeDir);
  // Manijas: a lo largo de la cuerda, desplazadas hacia el
  // abombamiento. Su longitud crece con el exceso pero acotada a
  // media cuerda: sin bucles.
  const handle = clamp(chord / 3 + excess * 0.18, chord * 0.18, chord * 0.52);
  const c1 = add(add(a, mul(dir, handle)), mul(nDir, bulgeNow * 0.72));
  const c2 = add(add(b, mul(dir, -handle)), mul(nDir, bulgeNow * 0.72));
  const pts = Array.from({ length: samples + 1 },
    (_, i) => cubicAt(a, c1, c2, b, i / samples));
  return {
    a, b, c1, c2, pts, chord, restLength: rest, effectiveLength,
    arcLength: cubicLength(a, c1, c2, b), gather, stretch,
    bulge: bulgeNow, close,
  };
}

// Cadena de nodos -> segmentos dinámicos consecutivos. Cada tramo
// declara su tela en reposo; si no se declara, se usa la cuerda de
// reposo multiplicada por slack (holgura de tela).
export function dynamicChain(nodes, {
  restNodes = null, slack = 1.06, bulgeDirs = null, bulges = null,
  shorten = 0.45, samples = 14,
} = {}) {
  const rest = restNodes ?? nodes;
  const segments = [];
  for (let i = 0; i < nodes.length - 1; i++) {
    const restChord = len(sub(rest[i + 1], rest[i]));
    segments.push(dynamicSegment(nodes[i], nodes[i + 1], {
      restLength: restChord * slack, restChord,
      bulgeDir: bulgeDirs?.[i] ?? [1, 0], bulge: bulges?.[i] ?? 0,
      shorten, samples,
    }));
  }
  const pts = segments.flatMap((s, i) => (i === 0 ? s.pts : s.pts.slice(1)));
  return { nodes, segments, pts };
}

// Distancia con signo de un punto a la recta a-b, positiva hacia el
// lado de `sideSign` en x (para laterales casi verticales).
function signedSideDistance(p, a, b, sideSign) {
  const ab = sub(b, a);
  const f = clamp(((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1])
    / Math.max(1e-9, ab[0] ** 2 + ab[1] ** 2), 0, 1);
  const onLine = lerpPt(a, b, f);
  return { dist: (p[0] - onLine[0]) * sideSign, f, onLine };
}

// Lateral de pantalón con 2 nodos + nodo de rodilla dinámico.
//   top, bottom: nodos de inicio y fin del lateral
//   knee: centro de la rodilla; kneeRadius: radio de su superficie
//   kneePush: empuje extra (px) por flexión hacia adelante, que en
//     vista frontal se lee como empuje contra el lateral
//   sideSign: +1 lateral derecho (exterior hacia +x), -1 izquierdo;
//     para el lateral interno se pasa el signo contrario
//   restTop/restBottom: nodos en reposo para la longitud de tela
// Devuelve nodes (2, o 3 si hay empuje), amount 0..1, la cadena de
// curvas y el punto de empuje. Con amount 0 la curva es exactamente
// la de 2 nodos (el nodo extra, si se pide, cae sobre la línea).
export function pantLateral({
  top, bottom, knee, kneeRadius = 46, kneePush = 0, sideSign = 1,
  restTop = null, restBottom = null, bulge = 10, samples = 18, maxPush = 54,
} = {}) {
  const surface = [knee[0] + sideSign * (kneeRadius + kneePush), knee[1]];
  const { dist, f, onLine } = signedSideDistance(surface, top, bottom, sideSign);
  // Penetración: cuánto empuja la superficie más allá del lateral.
  // Entra suave entre -6 y +34 px de penetración.
  const amount = smoothstep(-6, 34, dist);
  // Curva pequeña: el empuje se acota aunque la penetración sea
  // grande, para que el lateral abombe y no forme una punta.
  const pushPx = Math.min(Math.max(0, dist + 7), maxPush) * amount;
  const pushPt = [onLine[0] + sideSign * pushPx, onLine[1]];
  const nodes = amount > 0.08 ? [top, pushPt, bottom] : [top, bottom];
  const restNodes = restTop && restBottom
    ? (nodes.length === 3
      ? [restTop, lerpPt(restTop, restBottom, f), restBottom]
      : [restTop, restBottom])
    : null;
  const chain = dynamicChain(nodes, {
    restNodes, slack: 1.05, shorten: 0.4, samples,
    bulgeDirs: nodes.length === 3
      ? [[sideSign, 0], [sideSign, 0]] : [[sideSign, 0]],
    // La curva pequeña del nodo de rodilla: abombamiento corto y
    // localizado, proporcional al empuje.
    bulges: nodes.length === 3
      ? [bulge * (1 - amount * 0.5), bulge * (1 - amount * 0.5) + amount * 9]
      : [bulge],
  });
  return {
    nodes, amount, penetration: dist, kneeF: f, pushPt,
    segments: chain.segments, pts: chain.pts,
    hasKneeNode: nodes.length === 3,
  };
}

export { clamp, smoothstep, lerpPt };
