// Sistema de colisión con objetos de la escena 2.5D.
// Cada elemento ocupa una huella rectangular en el suelo (x,z)
// que no puede empalmarse con la de otros elementos bloqueantes
// ni con el personaje. Los objetos caminables (alfombra, tapete)
// tienen huella pero no bloquean: el personaje camina sobre ellos.
export const RADIO_PERSONAJE = 42;

export function huella(f, margen = 0) {
  return {
    id: f.id, walkable: !!f.walkable,
    minX: f.x - f.w / 2 - margen, maxX: f.x + f.w / 2 + margen,
    minZ: f.z - f.d / 2 - margen, maxZ: f.z + f.d / 2 + margen,
  };
}
export const huellas = (room, margen = 0) => room.furniture.map((f) => huella(f, margen));
export const bloqueantes = (room, margen = 0) => huellas(room, margen).filter((h) => !h.walkable);

export function seEmpalman(a, b) {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

// Valida la escena: ningún par de bloqueantes se empalma.
// Los caminables pueden quedar bajo muebles y bajo el personaje.
export function validarEscena(room) {
  const bs = bloqueantes(room);
  const conflictos = [];
  for (let i = 0; i < bs.length; i++) {
    for (let j = i + 1; j < bs.length; j++) {
      if (seEmpalman(bs[i], bs[j])) conflictos.push([bs[i].id, bs[j].id]);
    }
  }
  return { ok: conflictos.length === 0, conflictos };
}

export function puntoLibre(room, x, z, radio = RADIO_PERSONAJE) {
  const b = room.bounds;
  if (x < b.minX + radio || x > b.maxX - radio
    || z < b.minZ + radio || z > b.maxZ - radio) return false;
  return !bloqueantes(room, radio).some(
    (h) => x > h.minX && x < h.maxX && z > h.minZ && z < h.maxZ);
}

export function sobreCaminable(room, x, z) {
  const h = huellas(room).find((w) => w.walkable
    && x >= w.minX && x <= w.maxX && z >= w.minZ && z <= w.maxZ);
  return h ? h.id : null;
}

// Segmento contra rectángulo expandido (Liang-Barsky).
function segmentoTocaRect(a, b, r) {
  let t0 = 0, t1 = 1;
  const dx = b.x - a.x, dz = b.z - a.z;
  const p = [-dx, dx, -dz, dz];
  const q = [a.x - r.minX, r.maxX - a.x, a.z - r.minZ, r.maxZ - a.z];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) { if (q[i] < 0) return false; }
    else {
      const t = q[i] / p[i];
      if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
      else { if (t < t0) return false; if (t < t1) t1 = t; }
    }
  }
  return t0 < t1; // tocar el borde no cuenta como atravesar
}

export function segmentoLibre(room, a, b, radio = RADIO_PERSONAJE) {
  if (!puntoLibre(room, a.x, a.z, radio) || !puntoLibre(room, b.x, b.z, radio)) return false;
  return !bloqueantes(room, radio).some((h) => segmentoTocaRect(a, b, h));
}

// Búsqueda de camino A* determinista sobre rejilla del suelo.
// Devuelve lista de puntos (inicio..destino) o null si el destino
// está bloqueado o no hay ruta sin empalmar huellas.
export function buscarRuta(room, inicio, destino, radio = RADIO_PERSONAJE, paso = 25) {
  if (!puntoLibre(room, inicio.x, inicio.z, radio)) return null;
  if (!puntoLibre(room, destino.x, destino.z, radio)) return null;
  if (segmentoLibre(room, inicio, destino, radio)) return [{ ...inicio }, { ...destino }];
  const b = room.bounds;
  const nx = Math.floor((b.maxX - b.minX) / paso) + 1;
  const nz = Math.floor((b.maxZ - b.minZ) / paso) + 1;
  const nodo = (i, j) => ({ x: b.minX + i * paso, z: b.minZ + j * paso });
  const libre = (i, j) => {
    const p = nodo(i, j);
    return puntoLibre(room, p.x, p.z, radio);
  };
  const cerca = (p) => {
    let best = null, bd = Infinity;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      if (!libre(i, j)) continue;
      const q = nodo(i, j);
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d < bd) { bd = d; best = [i, j]; }
    }
    return best;
  };
  const s = cerca(inicio), g = cerca(destino);
  if (!s || !g) return null;
  const key = (i, j) => i * 10000 + j;
  const heur = (i, j) => Math.hypot(i - g[0], j - g[1]) * paso;
  const abierto = [{ i: s[0], j: s[1], f: heur(s[0], s[1]) }];
  const costo = new Map([[key(s[0], s[1]), 0]]);
  const padre = new Map();
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  let encontrado = false;
  while (abierto.length) {
    abierto.sort((a, c) => a.f - c.f || a.i - c.i || a.j - c.j);
    const cur = abierto.shift();
    if (cur.i === g[0] && cur.j === g[1]) { encontrado = true; break; }
    const cc = costo.get(key(cur.i, cur.j));
    for (const [di, dj] of dirs) {
      const i = cur.i + di, j = cur.j + dj;
      if (i < 0 || j < 0 || i >= nx || j >= nz || !libre(i, j)) continue;
      if (di && dj && (!libre(cur.i + di, cur.j) || !libre(cur.i, cur.j + dj))) continue;
      const nc = cc + Math.hypot(di, dj) * paso;
      if (nc < (costo.get(key(i, j)) ?? Infinity)) {
        costo.set(key(i, j), nc);
        padre.set(key(i, j), [cur.i, cur.j]);
        abierto.push({ i, j, f: nc + heur(i, j) });
      }
    }
  }
  if (!encontrado) return null;
  const celdas = [];
  let cur = g;
  while (cur) { celdas.push(nodo(cur[0], cur[1])); cur = padre.get(key(cur[0], cur[1])); }
  celdas.reverse();
  let pts = [{ ...inicio }, ...celdas, { ...destino }];
  // Suavizado por línea de vista: quita puntos innecesarios sin
  // dejar de rodear las huellas.
  const suave = [pts[0]];
  let i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    while (j > i + 1 && !segmentoLibre(room, pts[i], pts[j], radio)) j--;
    suave.push(pts[j]);
    i = j;
  }
  return suave;
}

// Mueve un punto intentando llegar a destino sin empalmar:
// si el paso directo choca, desliza por el eje que sí avanza.
export function moverSinEmpalmar(room, pos, destino, maxPaso, radio = RADIO_PERSONAJE) {
  const dx = destino.x - pos.x, dz = destino.z - pos.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.001) return { ...pos };
  const k = Math.min(1, maxPaso / d);
  const intentos = [
    { x: pos.x + dx * k, z: pos.z + dz * k },
    { x: pos.x + dx * k, z: pos.z },
    { x: pos.x, z: pos.z + dz * k },
  ];
  for (const p of intentos) if (puntoLibre(room, p.x, p.z, radio)) return p;
  return { ...pos };
}
