# Ejemplo mínimo de personaje y checklist de aceptación

Un personaje nuevo en su forma más pequeña: plantilla SVG compilada,
proporciones declaradas y verificadas, y la lista de aceptación que
debe pasar antes de darlo por bueno.

La guía completa está en [`crear-personajes.md`](crear-personajes.md)
y el paso a paso de Inkscape en
[`plantilla-personaje-inkscape.md`](plantilla-personaje-inkscape.md).

## Ejemplo mínimo comentado

Esto compila la plantilla del Modelo 2 y verifica sus medidas. Para
un personaje nuevo, cambia la ruta de la plantilla y los valores
esperados por los de tu ficha.

```js
// tools/verificar-mi-personaje.mjs  (ejemplo, no forma parte del motor)
import { readFileSync } from 'node:fs';
import { compileSvgTemplate } from '../src/svg-compiler.js';

// 1. Leer la plantilla. scale: 300 unidades SVG por H / 100 = 3.
//    origin: eje del cuerpo en x=400, y=0 arriba de la cabeza.
const svg = readFileSync(
  new URL('../personajes/modelo-2-femenino/base.svg', import.meta.url),
  'utf8');
const { layers, pivots, skeleton, shape } =
  compileSvgTemplate(svg, { scale: 3, origin: [400, 0] });

// 2. Capas esperadas, en orden de dibujo (de atrás hacia adelante).
console.log(layers);
// ['cabello-trasero', 'piel', 'ropa-top', 'ropa-pantalon',
//  'cabello-frontal', 'rostro', 'calzado']

// 3. Pivotes en unidades de ficha (100 = 1 H). Der = lado cercano.
console.log(pivots.hombroDer);  // [44, 118]
console.log(pivots.caderaDer);  // [30, 203]
console.log(pivots.tobilloDer); // [27, 450]

// 4. La altura total cierra: tobillo + 0.20 H de suela bajo el
//    tobillo. El alto del calzado se solapa con la pierna.
const alturaH = pivots.tobilloDer[1] / 100 + 0.20;
console.log(alturaH); // 4.70

// 5. Caderas juntas: 0.60 H pivote a pivote. El ancho de cadera lo
//    da el contorno de forma, no la separación de pivotes.
const caderasH = (pivots.caderaDer[0] - pivots.caderaIzq[0]) / 100;
console.log(caderasH); // 0.60

// 6. Forma: cintura contorneada y máximo de cadera 15% de H abajo
//    del pivote. halfWidthAt devuelve semiancho en px (1 H = 300).
const cinturaH = shape.halfWidthAt(185) * 2 / 300;
const caderaH = shape.halfWidthAt(218) * 2 / 300; // 203 + 15
console.log(cinturaH, caderaH); // 0.68, 1.23

// 7. El esqueleto ya trae huesos con longitud real y límites.
//    skeleton.get('shN') es el brazo cercano, skeleton.get('hipN')
//    la pierna cercana. La pose y el dibujo se construyen por
//    código desde aquí, como en src/personaje-modelo2.js.
console.log(skeleton.get('hipN').length); // muslo, en px
```

Y el personaje por código sigue la estructura de
`src/personaje-modelo2.js`, en este orden:

```js
// src/personaje-mi-personaje.js  (esqueleto del archivo, resumido)
import { Skeleton, solveTwoBoneIK, ANATOMICAL_LIMITS } from './engine.js';
import { createBodyShape } from './body-shape.js';
import { dynamicChain, pantLateral } from './dynamic-curves.js';
import { SecondaryChain } from './physics.js';
import { gaitState } from './footwear.js';

export const PALETA = { /* piel, cabello, prendas, calzado */ };

// Pivotes en unidades de ficha (100 = 1 H), aparejados con la forma.
export const PIVOTES = {
  centroCabeza: [0, 50], cuello: [0, 100], pecho: [0, 150],
  cintura: [0, 185], pelvis: [0, 203],
  hombroIzq: [-44, 118], hombroDer: [44, 118],
  codoIzq: [-50, 184], codoDer: [50, 184],
  munecaIzq: [-48, 246], munecaDer: [48, 246],
  caderaIzq: [-30, 203], caderaDer: [30, 203],
  rodillaIzq: [-28, 326], rodillaDer: [28, 326],
  tobilloIzq: [-27, 450], tobilloDer: [27, 450],
};

// Curva de cadera: máximo 0.15 H bajo el pivote, bajada 0.08 H
// arriba, progresiva desde la rodilla.
export const CURVA_CADERA = {
  pivoteY: 203, maxY: 218, bajadaY: 195, rodillaY: 326,
  cinturaY: 185, maxHalf: 185,
};

// Esqueleto de forma: estaciones de torso y de extremidades.
export const FORMA = createBodyShape({
  torsoStations: [ /* { y, half }, ... */ ],
  limbStations: { brazo: [], antebrazo: [], muslo: [], pantorrilla: [] },
});

// Piel solo donde se ve.
export const PIEL_PARTES = ['brazoDer', 'brazoIzq', 'tobilloDer',
  'tobilloIzq', 'pieDer', 'pieIzq', 'manos', 'rostro'];

// Después: buildSkeleton(), pose(t), ropa con curvas dinámicas
// (pantalón con pantLateral: 2 nodos por lateral + nodo de rodilla),
// cabello y bajos con SecondaryChain, calzado con gaitState,
// frameDrawList(t) determinista y medidas() para las pruebas.
```

## Checklist de aceptación

Un personaje nuevo está listo cuando pasa todo esto. Marca cada
punto con evidencia (prueba o fotograma), no de memoria.

### Proporciones y pivotes

- [ ] La altura total declarada cierra: tobillo + 0.20 H de suela.
- [ ] Pivotes dentro de la silueta y en su articulación; la
      extremidad gira sobre su centro sin desplazarse ni crecer.
- [ ] Hombros iguales a la cadera en **ancho visible** con manga en
      reposo.
- [ ] Cintura contorneada: mínimo del torso entre pecho y cadera.
- [ ] Curva de cadera desde la rodilla, progresiva, máximo
      **0.15 H abajo** del pivote y bajada pronunciada hacia
      **0.08 H arriba** del pivote.
- [ ] Caderas pivote a pivote juntas (0.60 H en los personajes
      actuales) y muslos sin cruzarse al caminar.
- [ ] Torso compacto y piernas largas según la ficha del personaje,
      sin compensar el tobillo en la caminata.

### Esqueletos

- [ ] Aparejamiento exacto: cada pivote de movimiento coincide con
      su punto de forma (error 0 en reposo, saludo y caminata).
- [ ] IK llega al objetivo sin estirar huesos y respeta los límites
      anatómicos.
- [ ] Nombres de capas y pivotes exactos, sin renombrar; plantilla
      guardada como **SVG plano** si viene de Inkscape.
- [ ] `compileSvgTemplate` compila la plantilla sin error y las
      estaciones `data-stations` coinciden con el dibujo.

### Piel, ropa, cabello, calzado

- [ ] Piel solo donde se ve: brazos, tobillos, pies, manos y rostro
      por capas; nada asoma bajo ropa cerrada.
- [ ] Ropa con curvas dinámicas que se acortan al acercarse los
      nodos, sin bucles; recogido visible al flexionar.
- [ ] Pantalón con **2 nodos por lateral** y nodo nuevo con curva
      pequeña cuando la rodilla empuja; aparece y desaparece suave.
- [ ] Solapamientos en hombros, codos, muñecas, caderas, rodillas y
      tobillos: sin huecos al articular.
- [ ] Cabello con física secundaria que se asienta sin temblor y sin
      cruzar cara ni torso.
- [ ] Calzado con los tres estados de marcha en orden y contacto
      quieto en apoyo, sin deslizamiento.
- [ ] Rostro en capa intercambiable, separado del cabello frontal.

### Pruebas y demostración

- [ ] Prueba propia de proporciones del personaje, al estilo de
      `tools/test-modelo2.mjs`.
- [ ] Todas las suites existentes siguen pasando:

  ```sh
  node tools/test-engine.mjs
  node tools/test-clothing.mjs
  node tools/test-physics.mjs
  node tools/test-footwear.mjs
  node tools/test-advanced-deformation.mjs
  node tools/test-body-shape.mjs
  node tools/test-chica.mjs
  node tools/test-modelo2.mjs
  node tools/test-curvas-dinamicas.mjs
  ```

- [ ] Determinismo: el mismo `t` produce el mismo fotograma
      (hash repetido), también con física secundaria.
- [ ] Demostración vertical 1080×1920 H.264+AAC: reposo, saludo,
      caminata y acercamientos a hombro/codo y cadera/rodilla/
      tobillo, con fotogramas clave revisados.
- [ ] Si viene de una referencia, comparativa lado a lado a la misma
      escala y distancia a la referencia dicha en claro.
- [ ] Limitaciones honestas escritas en la entrega: qué es
      aproximación y qué no está resuelto.
