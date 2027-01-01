# Crear personajes en MotorSVG

Guía práctica para crear un personaje nuevo, o editar la ropa y la
apariencia de uno existente, sin romper el motor.

## Las dos rutas

Hay dos maneras de crear un personaje, y se pueden combinar:

1. **Por código** (`src/personaje-*.js`). Es la ruta completa hoy:
   pivotes, forma, piel, ropa, cabello, calzado y pose se definen en
   JavaScript. Ejemplos vivos: `src/personaje-chica.js` (chaqueta de
   mezclilla, camiseta, pantalón, tenis) y `src/personaje-modelo2.js`
   (top turquesa, pantalón ancho, tacones, curvas dinámicas).
2. **Plantilla SVG en Inkscape** (`personajes/<nombre>/base.svg`).
   Dibujas o editas la apariencia en Inkscape sobre una plantilla con
   capas y pivotes marcados, y el compilador
   (`src/svg-compiler.js`) lee los pivotes y las estaciones de forma
   y genera el esqueleto y el esqueleto de forma.

La limitación honesta de la ruta SVG: el compilador **no** convierte
cualquier path que dibujes en una malla deformable. Un path de
pantalón con dos piernas no trae topología de anillos y columnas, y
esa parte sigue sin resolver. Lo que sí hace es leer pivotes,
estaciones y capas, para que las mallas y curvas se construyan por
código desde esos datos. En la práctica: en Inkscape cambias formas
dentro de las capas existentes y mueves pivotes con cuidado; una
prenda totalmente nueva con paths libres hay que mapearla después a
nodos de curvas dinámicas o a una malla por código.

El paso a paso de Inkscape está en
[`plantilla-personaje-inkscape.md`](plantilla-personaje-inkscape.md) y
un personaje mínimo comentado, en
[`ejemplo-personaje-minimo.md`](ejemplo-personaje-minimo.md).

## Anatomía de un personaje

Todo personaje del motor se compone de las mismas piezas, en este
orden de dibujo (de atrás hacia adelante):

| Pieza | Qué es | Dónde vive |
|---|---|---|
| Cabello trasero | Masa de cabello detrás del cuerpo, con mechones de física secundaria | capa `layer-cabello-trasero` / cadenas en el personaje |
| Piel | Solo donde se ve (ver abajo) | capa `layer-piel` / mallas por tiras |
| Ropa | Prendas independientes de la piel: mallas con zonas o curvas dinámicas con nodos | capas `layer-ropa-*`, `src/clothing.js`, `src/dynamic-curves.js` |
| Cabello frontal | Flequillo y mechones sobre la frente | capa `layer-cabello-frontal` |
| Rostro | Ojos, cejas, boca, rubor: capa intercambiable | capa `layer-rostro` |
| Calzado | Zapato independiente por partes, con estados de marcha | capa `layer-calzado`, `src/footwear.js` |
| Forma | Esqueleto de forma (sobreposición, no se dibuja en el video final) | grupo `forma`, `src/body-shape.js` |
| Esqueleto | Pivotes de movimiento (sobreposición de inspección) | grupo `skeleton` |

Dos ideas gobiernan todo lo demás:

- **La forma la da la ropa y el contorno, no rectas entre pivotes.**
- **Cada fase se verifica visualmente**: reposo, saludo, caminata y
  acercamientos, con fotogramas clave revisados antes de entregar.

## Los dos esqueletos, aparejados

### Esqueleto de movimiento (articulable)

Jerarquía de huesos con padre, longitud, ángulo de reposo y límites
anatómicos (`src/engine.js`: `Bone`, `Skeleton`, `solveTwoBoneIK`,
`ANATOMICAL_LIMITS`). Es el que se articula: saludo, caminata,
flexión de rodilla. La IK de dos huesos resuelve brazo y pierna;
si un límite anatómico recorta, la mano o el pie no llegan al
objetivo antes que doblar mal la articulación (codo ~150° máximo,
rodilla ~135°).

Huesos del motor y su pivote anatómico (`BONE_SPEC` en
`src/svg-compiler.js`):

| Hueso | Padre | Pivote inicial | Pivote extremo |
|---|---|---|---|
| `pelvis` | — | `pelvis` | `cintura` |
| `spine` | `pelvis` | `cintura` | `pecho` |
| `chest` | `spine` | `pecho` | `cuello` |
| `neck` | `chest` | `cuello` | `centroCabeza` |
| `head` | `neck` | `centroCabeza` | — |
| `shN` | `chest` | `hombroDer` | `codoDer` |
| `elN` | `shN` | `codoDer` | `munecaDer` |
| `shF` | `chest` | `hombroIzq` | `codoIzq` |
| `elF` | `shF` | `codoIzq` | `munecaIzq` |
| `hipN` | `pelvis` | `caderaDer` | `rodillaDer` |
| `kneeN` | `hipN` | `rodillaDer` | `tobilloDer` |
| `hipF` | `pelvis` | `caderaIzq` | `rodillaIzq` |
| `kneeF` | `hipF` | `rodillaIzq` | `tobilloIzq` |

Convención de lados: **Der = lado cercano** (derecha del espectador,
el que saluda), **Izq = lejano**. En los ids de hueso, `N` es el
cercano (*near*) y `F` el lejano (*far*).

### Esqueleto de forma (no articulable)

Sobreposición anatómica más real que **define la silueta**: estaciones
de contorno con semiancho por altura (`torsoStations`) y estaciones
de extremidad por fracción del segmento (`limbStations`), unidas por
un perfil suave acotado (`smoothProfile`, sin bultos inventados).
La piel y la ropa toman sus anchos de ese contorno. No se articula
solo: se construye desde las posiciones actuales de los pivotes y
sigue a los huesos al animar (`src/body-shape.js`).

### Aparejamiento

Cada punto de movimiento coincide **exactamente** con su equivalente
anatómico de forma: cuello, hombros, codos, muñecas, pelvis,
caderas, rodillas y tobillos. En la vista de inspección
(`tools/render-forma.mjs`) cada pivote rojo cae en el centro de su
anillo turquesa. Si mueves un pivote, mueves también su punto de
forma: son el mismo punto. El error de aparejamiento debe ser 0 en
reposo, saludo y caminata (`pairingErrors`, probado en
`tools/test-body-shape.mjs`).

Consecuencia práctica: los pivotes de cadera pueden ir **juntos**
(0.60 H pivote a pivote en ambos personajes actuales) sin estrechar
el cuerpo, porque el ancho de cadera lo da el contorno de forma, no
la separación de pivotes. Y los pivotes deben quedar **dentro de la
silueta**: un pivote en el borde hace que el brazo o el muslo se
salgan del cuerpo y giren desplazados.

## Proporciones en H

Convención de la ficha: **H = altura de la cabeza** (de la parte
superior del cabello al mentón). Los pivotes se dan normalizados,
**100 unidades = 1 H**, origen en el eje del cuerpo a la altura de
la parte superior de la cabeza, Y hacia abajo. En el lienzo actual
1 H = 300 px, así que 1 unidad de ficha = 3 px.

Reglas que todo personaje nuevo debe respetar:

1. **La altura total cierra.** Altura declarada = tobillo + suela
   bajo el tobillo (0.20 H). El alto del calzado (0.30 H) se solapa
   con la pierna: no se suma entero. Si cambias piernas o torso,
   recalcula y declara la nueva altura; no dejes una cifra que los
   pivotes no sumen. (La ficha original declaraba 4.45 H con
   pivotes que llegaban a 4.95 H: ese error no se repite.)
2. **Hombros iguales a la cadera en ancho visible.** No pivote a
   pivote: el ancho que se ve en reposo, hombro más manga, iguala al
   ancho visible de la cadera. Chica: 1.10 H = 1.10 H. Modelo 2:
   1.23 H = 1.23 H.
3. **Cintura contorneada.** La cintura es el mínimo del torso entre
   pecho y cadera, con curva suave de entrada y salida. Chica:
   0.72 H. Modelo 2: 0.68 H.
4. **Curva de cadera desde la rodilla.** La piel empieza a ensanchar
   en la rodilla y sube progresivamente hasta su **máximo 15% de H
   (0.15 H) abajo del pivote de cadera** —el máximo no está en el
   pivote, está debajo— y desde ahí **bajada más pronunciada hacia
   el punto 8% de H (0.08 H) arriba del pivote**, cerrando hacia la
   cintura. La pendiente hacia arriba es mayor que hacia el muslo.
5. **Torso compacto y piernas largas.** Chica: torso hombro-pelvis
   1.22 H, pierna 2.10 H. Modelo 2: torso 0.85 H (30% más compacto
   que la chica), pierna 2.47 H. Ambos cierran en 4.70 H de altura
   total con la cabeza de 1 H intacta.
6. **Sin compensaciones.** La zancada cabe bajando la pelvis al
   caminar; nada de subir el tobillo unos píxeles sobre su pivote ni
   estirar la pierna. Longitudes declaradas = distancia entre
   pivotes.

Medidas de referencia de los dos personajes actuales:

| Medida | Chica joven | Modelo 2 femenino |
|---|---|---|
| Altura total | 4.70 H | 4.70 H |
| Tobillo | 4.50 H | 4.50 H |
| Torso hombro-pelvis | 1.22 H | 0.85 H |
| Pierna cadera-tobillo | 2.10 H (muslo 1.05 + pantorrilla 1.05) | 2.47 H (muslo 1.23 + pantorrilla 1.24) |
| Hombros pivote a pivote | 0.80 H | 0.88 H |
| Ancho visible hombro+manga | 1.10 H | 1.23 H |
| Caderas pivote a pivote | 0.60 H | 0.60 H |
| Cadera visible (máximo) | 1.10 H | 1.23 H |
| Cintura | 0.72 H | 0.68 H |
| Máximo de cadera | 0.15 H bajo el pivote | 0.15 H bajo el pivote |
| Bajada pronunciada | 0.08 H arriba del pivote | 0.08 H arriba del pivote |

Las estaciones de forma concretas están en `FORMA` de
`src/personaje-chica.js` y `FORMA2` de `src/personaje-modelo2.js`;
las constantes de la curva, en `CURVA_CADERA` y `CURVA_CADERA2`.
Al crear un personaje, copia esa estructura y ajusta números, no
inventes otra representación.

## Piel: solo donde se ve

Enfoque vigente (Modelo 2): **piel solo en brazos, tobillos y pies**,
más manos y rostro por capas. Sin piel de torso ni de piernas bajo
la ropa: la forma la da la ropa y el contorno de forma. La lista
exacta está en `PIEL_PARTES` de `src/personaje-modelo2.js`:
`brazoDer`, `brazoIzq`, `tobilloDer`, `tobilloIzq`, `pieDer`,
`pieIzq`, `manos`, `rostro`.

La piel visible se deforma como malla por tiras con pesos óseos y
Dual Quaternion Skinning (`buildStripMesh`, `skinMesh`), con
correctivos de codo, hombro, rodilla y cadera
(`src/advanced-deformation.js`): compresión interior y estiramiento
exterior independientes al flexionar, sin perder volumen como el
LBS clásico. El tobillo de piel es solo el tramo bajo el bajo del
pantalón.

La chica joven conserva piel bajo la ropa (chaqueta abierta); si tu
personaje lleva prendas cerradas, sigue el enfoque del Modelo 2.

## Ropa con curvas dinámicas y nodos

Enfoque vigente (Modelo 2, `src/dynamic-curves.js`): el contorno de
la prenda es una cadena de curvas Bézier cúbicas entre **nodos de
control** que siguen al cuerpo y a la física. Cada segmento conoce
su longitud de tela en reposo y su cuerda en reposo:

- Si los nodos **se alejan**, la curva se estira y se aplana: la tela
  no da más de sí.
- Si los nodos **se acercan** por debajo del 92% de la cuerda de
  reposo, la curva **se acorta progresivamente** (hasta 45% de su
  longitud efectiva) en vez de conservar la tela sobrante en un
  bucle. El sobrante se lee como recogido/pliegue visible
  (`gather` 0..1).

Funciones: `dynamicSegment(a, b, {...})` para un tramo,
`dynamicChain(nodes, {...})` para una cadena con holgura de tela
(`slack`, por defecto 1.06).

### Pantalón: 2 nodos por lateral y nodo de rodilla

Cada lateral del pantalón se dibuja con **2 nodos**, uno al inicio
y otro al final (`pantLateral`). Cuando la superficie de la rodilla
colisiona con un lateral, se agrega dinámicamente un **nodo nuevo**
en el punto de empuje, con una curva pequeña acotada que simula la
rodilla empujando la tela. Entra y sale suave con la penetración
(smoothstep), sin saltos; en reposo el lateral vuelve a 2 nodos.
El bajo del pantalón conserva la inercia de las cadenas de física
secundaria como desplazamiento de sus nodos.

### Ropa por mallas con zonas (ruta de la chica)

La otra ruta de ropa (`src/clothing.js`) son mallas propias
independientes de la piel, con **zonas** de propiedades distintas:
pecho rígido, axila flexible, cintura, cadera, rodilla y tobillo
con `stiffness` y `wrinkle` propios. Arrugas por malla y líneas de
pliegue que crecen con la flexión, y recuperación exacta de la forma
con flexión cero. Úsala para prendas pegadas al cuerpo; usa curvas
dinámicas para prendas anchas o con caída.

En ambos casos: solapamientos en hombros, codos, muñecas, caderas,
rodillas y tobillos para que no se abran huecos al articular, y los
detalles de la prenda (bolsillos, botones, franjas) unidos a la
prenda durante la deformación.

## Calzado y contacto

El zapato es independiente, por partes: suela trasera y suela de
punta articuladas, talón, punta y parte superior
(`src/footwear.js`). Tres estados de marcha en orden:

1. **Apoyo completo**: suela plana sobre el suelo.
2. **Elevación del talón**: la parte trasera rota sobre la punta
   plantada.
3. **Flexión de la punta**: la suela se dobla al despegar, con el
   segmento delantero todavía plano en el suelo.

El talón se eleva **antes** de que la punta flexione al máximo, como
en la marcha real. En apoyo, el pie retrocede a velocidad constante,
la misma a la que se mueve el suelo: el punto de contacto queda
quieto respecto al suelo, **sin deslizamiento visual**. Un zapato
que flexiona pero patina no pasa la revisión, aunque se vea bien en
un fotograma fijo.

Al diseñar calzado nuevo: conserva los tres estados y el contacto.
El tacón del Modelo 2 es bajo y ancho a propósito; un tacón de
aguja rompe el apoyo plano y habría que rehacer los estados.

## Cabello y física secundaria

Cabello, faldones, mangas sueltas y bajos de pantalón reaccionan con
retraso e inercia mediante cadenas de masas (`SecondaryChain`,
`src/physics.js`): Verlet con restricciones de distancia, **paso
fijo de 1/120 s simulando desde t=0**, para que el mismo `t` dé
siempre el mismo fotograma. Parámetros por elemento: `gravity`,
`damping`, `stiffness` (memoria de forma), `iterations` y
`colliders` (círculos o segmentos básicos de cabeza y torso).

Reglas al crear cabello:

- Mechones separados (trasero y frontal como mínimo), cada uno con
  su cadena; el movimiento secundario no altera la geometría facial.
- Al asentarse, sin oscilación infinita ni temblor.
- Que no cruce cabeza ni torso en los fotogramas clave. Hoy eso se
  logra por geometría y colisores básicos, no por colisión contra la
  malla exacta: dilo así si lo entregas.

## Rostro por capas

El rostro es una capa intercambiable (`layer-rostro`,
`data-intercambiable="simple"` en la plantilla): ojos, cejas, boca y
rubor se animan con parámetros y se pueden sustituir sin tocar el
resto del personaje. La referencia del Modelo 2 va sin rostro y aun
así lleva rostro simple por capas, para poder expresar.

Mantén el cabello frontal y el rostro en capas separadas: el
flequillo se mueve con la física, el rostro no se deforma con él.

## Nombres exactos: capas y pivotes

Estos nombres son el contrato con el compilador. **No los renombres.**

Capas de la plantilla (`id` y `data-layer` coinciden):

```
layer-cabello-trasero   data-layer="cabello-trasero"
layer-piel              data-layer="piel"
layer-ropa-top          data-layer="ropa-top"
layer-ropa-pantalon     data-layer="ropa-pantalon"
layer-cabello-frontal   data-layer="cabello-frontal"
layer-rostro            data-layer="rostro"
layer-calzado           data-layer="calzado"
forma                   data-stations="y:half,y:half,..."
skeleton                grupo de pivotes
```

Pivotes: círculos con `id="pivot-<hueso>"` y
`data-name="<nombre anatómico>"`. Los 17 de la plantilla del
Modelo 2, con sus coordenadas SVG (lienzo 800×1450, eje x=400,
1 H = 300 unidades):

| id | data-name | cx | cy |
|---|---|---|---|
| `pivot-head` | `centroCabeza` | 400 | 150 |
| `pivot-neck` | `cuello` | 400 | 300 |
| `pivot-chest` | `pecho` | 400 | 450 |
| `pivot-spine` | `cintura` | 400 | 555 |
| `pivot-pelvis` | `pelvis` | 400 | 609 |
| `pivot-shF` | `hombroIzq` | 268 | 354 |
| `pivot-shN` | `hombroDer` | 532 | 354 |
| `pivot-elF` | `codoIzq` | 250 | 552 |
| `pivot-elN` | `codoDer` | 550 | 552 |
| `pivot-wrF` | `munecaIzq` | 256 | 738 |
| `pivot-wrN` | `munecaDer` | 544 | 738 |
| `pivot-hipF` | `caderaIzq` | 310 | 609 |
| `pivot-hipN` | `caderaDer` | 490 | 609 |
| `pivot-kneeF` | `rodillaIzq` | 316 | 978 |
| `pivot-kneeN` | `rodillaDer` | 484 | 978 |
| `pivot-ankF` | `tobilloIzq` | 319 | 1350 |
| `pivot-ankN` | `tobilloDer` | 481 | 1350 |

Ojo con dos nombres que cambian según el archivo: en la ficha de la
chica el pivote central se llama `centroPelvis` y en la plantilla
del Modelo 2, `pelvis`. El compilador espera `pelvis`, `cintura`,
`pecho`, `cuello` y `centroCabeza` en el eje, según `BONE_SPEC`.
Si falta un pivote requerido, `compileSvgTemplate` lanza error
nombrando los que faltan.

Estaciones de forma: atributo `data-stations` del grupo `forma`,
pares `y:half` separados por comas, con `y` en unidades de ficha
(100 = 1 H) y `half` = semiancho en px. Mínimo 3 estaciones; las de
la plantilla reproducen las de `FORMA2`. Si cambias el contorno en
Inkscape, actualiza también estas estaciones: el compilador lee los
números, no el dibujo.

## Compilar y probar

```js
import { readFileSync } from 'node:fs';
import { compileSvgTemplate } from './src/svg-compiler.js';

const svg = readFileSync('personajes/mi-personaje/base.svg', 'utf8');
// scale: unidades SVG por unidad de ficha (300 px por H / 100 = 3)
// origin: [x, y] del eje del cuerpo en el SVG a la altura y=0
const { layers, pivots, skeleton, shape } =
  compileSvgTemplate(svg, { scale: 3, origin: [400, 0] });
```

`parseSvgTemplate` devuelve capas, pivotes normalizados en unidades
de ficha y estaciones; `compileSvgTemplate` valida pivotes y
construye el `Skeleton` con longitudes reales y el esqueleto de
forma.

Pruebas existentes que un personaje nuevo debe seguir pasando, más
la suya propia:

```sh
node tools/test-engine.mjs               # DQ e IK exactos
node tools/test-clothing.mjs             # zonas de ropa
node tools/test-physics.mjs              # física secundaria
node tools/test-footwear.mjs             # estados y contacto
node tools/test-advanced-deformation.mjs # pesos y correctivos
node tools/test-body-shape.mjs           # forma y aparejamiento
node tools/test-chica.mjs                # proporciones chica
node tools/test-modelo2.mjs              # proporciones Modelo 2
node tools/test-curvas-dinamicas.mjs     # curvas y nodo de rodilla
```

Y la verificación visual, que no sustituye ninguna prueba: reposo
con pivotes nombrados, saludo, caminata, acercamiento a hombro/codo
y a cadera/rodilla/tobillo, y comparativa contra la referencia a la
misma escala si el personaje viene de una referencia. La fidelidad a
la referencia se juzga aparte de la articulación: que las
articulaciones funcionen no compensa un rostro o unas proporciones
que lean como otro personaje.

## Errores comunes

- **Renombrar capas o pivotes en Inkscape.** El compilador busca por
  `id` y `data-name` exactos; un `layer-ropa-top1` o un
  `data-name="hombro derecho"` dejan de existir para el motor.
- **Guardar como SVG de Inkscape** en vez de SVG plano: mete
  metadatos y namespaces que ensucian la plantilla. Guarda siempre
  como **SVG plano** (*Plain SVG*).
- **Mover pivotes fuera de su articulación** o fuera de la silueta:
  la extremidad gira desplazada y crece al flexionar.
- **Declarar una altura que los pivotes no suman.** Suma la cadena
  tobillo + suela y compara con lo declarado antes de construir.
- **Hombros pivote a pivote iguales a la cadera** creyendo que eso
  iguala el ancho: lo que se iguala es el ancho **visible** con
  manga en reposo.
- **Máximo de cadera en el pivote.** Va 0.15 H **abajo** del pivote,
  con la curva empezando en la rodilla.
- **Piel bajo ropa cerrada** que asoma por los lados al animar: si
  la prenda cubre, no dibujes esa piel.
- **Dibujar una prenda nueva con paths libres** y esperar que el
  compilador la vuelva deformable: hay que mapearla a nodos o malla
  por código.
- **Actualizar el dibujo y no las estaciones** `data-stations`, o al
  revés: forma y dibujo dejan de coincidir.
- **Zapato bonito que patina**: sin contacto quieto en apoyo, no
  pasa.
- **Cabello que cruza la cara o el torso** al asentarse: revisa
  fotogramas clave del salto y la caminata, no solo el reposo.
