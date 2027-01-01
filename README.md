# Motor de animación 2D articulada con SVG

Prototipo por fases de la especificación de Adolfo (`ESPECIFICACION.md`,
entregada el 2027-01-01). Sin publicar nada: cada fase se entrega como
demostración visual verificable.

## Estado

- **Fase 1 — Esqueleto: hecha en prototipo.** Esqueleto jerárquico
  (pelvis, columna, pecho, cuello, cabeza, hombros, brazos, antebrazos,
  caderas, muslos, pantorrillas) con rotación local, límites por
  articulación, transformaciones global/local e **IK analítica de dos
  huesos** para brazo y pierna.
- **Fase 2 — Piel: hecha en prototipo.** Mallas por tiras con anillos,
  vértices, quads y pesos óseos suaves alrededor de cada articulación;
  deformación con **Dual Quaternion Skinning 2D** (cada vértice recibe
  una transformación rígida mezclada: sin la pérdida de volumen del
  LBS clásico) más factor de ancho por anillo y lado para **compresión
  interior, estiramiento exterior y bulto muscular** al flexionar codo
  y rodilla.
- **Fase 3 — Ropa: hecha en prototipo.** Clothing Engine separado
  (`src/clothing.js`): camiseta con mangas y pantalones como mallas
  propias, independientes de la piel, con zonas de propiedades
  distintas (pecho rígido, axila flexible, cintura, cadera, rodilla,
  tobillo), compresión/estiramiento modulados por zona, arrugas por
  malla y líneas de pliegue que crecen con la flexión, y recuperación
  exacta de la forma con flexión cero. Sin física secundaria: eso es
  Fase 4. Demo `motor-animacion-2d-fase-3-ropa.mp4` (saludo, caminata
  en el sitio, vista de zonas/malla).
- **Fase 4 — Física secundaria: hecha en prototipo.** Physics Engine
  separado (`src/physics.js`): cadenas de masas con Verlet y
  restricciones de distancia (huesos secundarios), paso temporal fijo
  de 1/120 s simulando desde t=0 para que `frame(t)` siga pura,
  parámetros configurables por elemento (gravedad, amortiguación,
  rigidez/memoria de forma) y colisión básica contra cabeza y torso.
  En la demo reaccionan con retraso e inercia el cabello largo (dos
  mechones), la bufanda y el faldón de la camiseta, y se asientan sin
  oscilación infinita. Mejoras integradas el 2027-01-01 (archivos
  subidos por Adolfo): IK que resta el ángulo de reposo entre huesos,
  raíz de brazo y manga repartida entre pecho y hombro para que el
  hombro se estire al levantar el brazo en vez de abrirse, casquete
  que cubre la unión torso-manga, faldón integrado a los vértices de
  la propia camiseta (sin pieza flotante ni extremo suelto de manga)
  y mano más pegada a la muñeca. Demo
  `motor-animacion-2d-fase-4-fisica.mp4` (saludo, salto con giro,
  caminata, asentamiento).
- **Fase 5 — Calzado: hecha en prototipo.** Footwear Engine separado
  (`src/footwear.js`): zapato independiente por partes (suela trasera
  y suela de punta articuladas en la articulación
  metatarsofalángica, talón, punta, parte superior, franja y
  cordones) aplicado a los tenis blancos con verde de la chica joven
  (alto 0.30 H de la ficha). Ciclo de marcha con los tres estados en
  orden —apoyo completo con suela plana, elevación del talón
  rotando sobre la punta plantada y flexión de la punta con el
  segmento delantero plano en el suelo durante el despegue— y
  control de contacto: en apoyo el pie retrocede a velocidad
  constante, la misma a la que se mueven las marcas del suelo, sin
  deslizamiento visual. Demo
  `motor-animacion-2d-fase-5-calzado.mp4` (caminata con
  acercamiento lateral del tenis y estado en pantalla). No subida a
  GitHub por instrucción de Adolfo.
- **Fases 6-8: no hechas.** Animaciones de alto nivel, herramientas
  de configuración y exportación formal quedan pendientes, en ese
  orden. La propuesta MotorSVG 2.0 (abajo) las reordena.

## Decisión SVG / Canvas / WebGL

- **SVG es el formato de geometría y composición**: el motor produce
  una lista de dibujo (polígonos, líneas, círculos, texto) que se
  serializa a SVG editable y escalable (`ejemplos/frame-*.svg`).
- **Canvas/Pillow solo rasteriza** esa misma lista para exportar vídeo
  en la VM sin navegador gráfico. No es una segunda geometría: el PNG
  y el SVG salen de los mismos vértices deformados.
- **WebGL/PixiJS no se usa todavía**: a esta escala (un personaje,
  ~1.500 quads) no aporta; entraría si una escena con varios
  personajes y mallas densas lo exigiera, reutilizando el mismo
  cálculo de skinning en JS.

## Arquitectura propuesta (5 módulos de la especificación)

| Módulo | Estado | Dónde |
|---|---|---|
| Skeleton Engine | prototipo | `src/engine.js` (`Bone`, `Skeleton`, `solveTwoBoneIK`) |
| Skin Engine | prototipo | `src/engine.js` (`buildStripMesh`, `skinMesh`, `dqBlend`) |
| Clothing Engine | prototipo | `src/clothing.js` (`Garment`, `deformGarmentPart`, zonas con stiffness/wrinkle) |
| Physics Engine | prototipo | `src/physics.js` (`SecondaryChain` Verlet, paso fijo, colisores) |
| Footwear Engine | prototipo | `src/footwear.js` (`gaitState`, `shoeDrawList`, contacto sin deslizamiento) |
| Animation Engine | pendiente (Fase 6) | la pose es función del tiempo escrita a mano en `src/demo.js`, aún no acciones de alto nivel |

## Determinismo

`frameDrawList(t)` en `src/demo.js` es función pura: mismo `t`, misma
lista de dibujo. Verificado por hash SHA-256 repetido, también con la
física de Fase 4: cada cadena simula desde t=0 con paso fijo de
1/120 s, así el resultado no depende del orden de llamada ni del
reloj de pantalla (30 fps en la demo).

## Pruebas

```sh
node tools/test-engine.mjs        # DQ e IK exactos en casos conocidos
node tools/test-clothing.mjs      # zonas, recuperación, arrugas, determinismo
node tools/test-physics.mjs       # inercia, asentamiento, colisión, determinismo
node tools/test-footwear.mjs      # estados del calzado, contacto, sin deslizamiento
node tools/test-advanced-deformation.mjs # 2.0: pesos, correctivos, volumen, límites IK
node tools/test-body-shape.mjs   # esqueleto de forma, aparejamiento, cadera/cintura
node tools/render.mjs /tmp/salida # frames.json + SVG de ejemplo
python3 tools/raster.py /tmp/salida/frames.json /tmp/png
ffmpeg -framerate 30 -i /tmp/png/frame-%04d.png -f lavfi \
  -i anullsrc=channel_layout=stereo:sample_rate=48000 -shortest \
  -c:v libx264 -pix_fmt yuv420p -r 30 -c:a aac -movflags +faststart \
  salida.mp4
```

## Criterio visual de aceptación por fase

1. Esqueleto: articulaciones visibles sobre el personaje, IK llegando
   al objetivo sin estirar huesos. ✔ en la demo (1.7-3.9 s y 5.1-7.3 s).
2. Piel: codo y rodilla flexionan sin pieza rígida, con compresión
   interior y estiramiento exterior visibles. ✔ en la demo.
3. Ropa: camiseta y pantalones acompañan torso y piernas con pliegues
   propios. ✔ en la demo de Fase 3 (pliegues en axila, cintura,
   cadera y rodilla; vista de zonas al final).
4. Física secundaria: mangas, cabello y faldones reaccionan con
   inercia determinista. ✔ en la demo de Fase 4 (salto con giro y
   caminata; se asientan al final sin temblor).
5. Calzado: suela flexiona en caminata sin deslizamiento. ✔ en la
   demo de Fase 5 (tres estados con acercamiento lateral; marcas del
   suelo a la velocidad del pie en apoyo).
6. Animaciones: caminar/saludar/expresar por instrucción de código.
   Pendiente (saludo y expresión están, pero escritos a mano).
7. Herramientas: editor de huesos/pesos y formato JSON de personaje.
   Pendiente.
8. Render: exportación formal de secuencias a 24/30/60 fps.
   Parcial: la ruta JSON→PNG→MP4 ya funciona y es determinista.

## Limitaciones honestas

- El personaje de demostración está **redibujado por código** con
  proporciones y colores cercanos a la pareja joven de referencia,
  pero es más simple que la hoja generada: sin textura, cabello en
  bloque, manos esquemáticas. La fidelidad a la ilustración es el
  problema abierto que ya se documentó en
  `~/workspace/biblioteca/personajes/pareja-mediana-edad/herramientas-svg-referencia.md`:
  ningún vectorizador entrega piezas; la ruta de máxima fidelidad sigue
  siendo recortar piezas de la hoja como sprites. Este motor ataca el
  otro lado: que la deformación sea orgánica cuando el personaje se
  define por mallas.
- Las mallas son tiras 2D de frente 3/4; no hay rotación de personaje
  (giro a perfil/espalda exige otro juego de mallas o interpolación).
- Pesos asignados por regla (distancia a la articulación), aún no
  pintados por vértice en una herramienta.
- Sin colisiones tela-cuerpo para las prendas de Fase 3: la prenda no
  atraviesa el cuerpo porque su malla es más ancha que la piel y
  comparte pesos óseos. Las cadenas de Fase 4 sí colisionan contra
  círculos/segmentos básicos de cabeza y torso, no contra la malla
  exacta. Pliegues aproximados por ondulación y trazos, no tela real.
- La física es de cadenas 1D con cintas de ancho: no hay
  autocolisión entre mechones ni entre prendas, y la memoria de forma
  es un resorte suave, no elasticidad de material medida.
- Sin formato JSON de personaje todavía (Fase 7).

## Repositorio

Publicado en https://github.com/zayronxio/MotorSVG (rama `main`):
sin dependencias, sin secretos y con `.gitignore` para salidas de
render y temporales. Requisitos para correrlo: Node (motor y
pruebas) y, solo para rasterizar el vídeo, Python 3 con Pillow y
ffmpeg. Las pruebas y la demo se corren con los comandos de la
sección Pruebas.

## Referencia Pose Animator (TensorFlow, 2020)

Evaluado a petición de Adolfo:
https://blog.tensorflow.org/2020/05/pose-animator-open-source-tool-to-bring-svg-characters-to-life.html

Pose Animator deforma un SVG con Linear Blend Skinning a partir de
keypoints PoseNet/FaceMesh. Nuestro Dual Quaternion ya supera su LBS
en conservación de volumen: no se retrocede a LBS. Ideas replicables
incorporadas en `src/pose-animator.js` (utilidades puras, con
pruebas en `tools/test-pose-animator.mjs`):

1. Deformación de curvas Bézier cúbicas reales con pesos separados
   para punto ancla y manejadores, conservando colinealidad cuando
   los tres puntos están alineados en reposo.
2. Pesos automáticos por distancia inversa al hueso, normalizados.
3. Esqueleto embebido en el propio SVG: grupo `skeleton` con anclas
   nombradas por articulación (ejemplo de la chica joven en
   `personajes/chica-joven/esqueleto.svg`, pivotes de su ficha).
4. Suavizado por confianza y ocultamiento de paths con baja
   confianza, listo si entra mocap; sin mocap no se usa.
5. Entrada opcional de keypoints tipo PoseNet/FaceMesh como fuente
   de objetivos de pose, mezclable con la animación por código.

Propuesto, aún no hecho: rig facial denso tipo FaceMesh reducido
para expresiones (hoy el rostro se anima con parámetros: ojos,
cejas, boca, rubor) y usar los pesos automáticos + Bézier para
importar un SVG ilustrado real en vez de mallas por tiras, que es
la ruta que atacaría la fidelidad a la referencia.

## Personaje chica joven (ficha antropométrica)

`src/personaje-chica.js` reconstruye la chica de la hoja de
referencia desde la ficha de Adolfo
(`personajes/chica-joven/ficha_chica_svg/especificacion.json`):
pivotes normalizados (100 = 1 H, 1 H = 300 px), anchos de hombros
1.10 H visible con manga (igual a la cadera), cintura 0.72 H, caderas 1.10 H, rostro 0.72 H, ojos
0.16×0.11 H, boca 0.23 H; chaqueta de mezclilla, camiseta blanca,
pantalón azul, tenis blancos con verde, cabello largo con física
secundaria. Prueba de proporciones: `tools/test-chica.mjs`;
render: `tools/render-chica.mjs`. Corrección de proporciones
2027-01-01: los pivotes originales generaban tamaños no deseados
(tobillo a 4.65 H con total declarado 4.45 H, piernas 1.80 H,
hombros y caderas pivote a pivote en el borde de la silueta);
ajustados para cerrar en **4.45 H** hasta la suela, pivotes dentro
de la silueta, segmentos que suman y sin compensación de tobillo
en la caminata. Antes/después en la ficha.

## MotorSVG 2.0 (propuesta aprobada el 2027-01-01)

Conversión a motor más completo para personajes ilustrados tipo
dibujo tradicional, animables por código, sin empezar de cero.
Sistema híbrido: esqueleto 2D, Dual Quaternion, mallas 2D de ropa y
cabello, correctivos geométricos y física simplificada (no tejido
3D completo). Orden: 1 piel/pesos/correctivos, 2 ropa dinámica y
colisiones, 3 cabello y física secundaria, 4 rostro y sincronización
labial, 5 animaciones reutilizables, 6 optimización/exportación.
Archivos nuevos previstos: `advanced-deformation.js` (hecho),
`facial-rig.js`, `hair.js`, `garment-physics.js`,
`animation-system.js`, `collision.js`, `character.js`,
`rig-profile.js`, `index.js`.

### 2.0 Fase 1 — Piel y correctivos: hecha

`src/advanced-deformation.js`, sobre el DQ existente:

- Pesos de influencia editables por vértice (`setVertexWeights`,
  `paintWeights` con pincel) con normalización garantizada.
- Suavizado laplaciano de pesos entre vecinos (`smoothWeights`),
  respetando zonas rígidas/blandas por vértice (`assignRigidity`:
  pecho rígido, pliegues de codo/rodilla blandos).
- Correctivos anatómicos por articulación —codo, hombro, rodilla y
  cadera— activados por el ángulo de flexión, con compresión
  interior y estiramiento exterior independientes, bulto muscular,
  pliegue y recogido longitudinal de la piel interior.
- Conservación de volumen de la tira: compensación del ancho
  lateral para acercar el área a la de reposo sin mover la línea
  central. Prevención de cruces: el ancho no colapsa ni se invierte
  y cada anillo mantiene su orden lateral.
- IK con límites anatómicos (`ANATOMICAL_LIMITS` en `engine.js`):
  flexión máxima de codo ~150° y rodilla ~135°, rangos de
  hombro/cadera y límites por hueso; si un límite recorta, el
  extremo no llega al objetivo antes que doblar mal la articulación.
- Aplicado a la chica joven: correctivo de hombro al saludar, codo
  al flexionar, cadera y rodilla al caminar, con panel de pesos en
  la demo (color = hueso dominante, blanco = zona rígida).
- Corrección de ficha: altura total 4.45 H declarada era
  inconsistente con los pivotes (tobillo 4.65 H); primero se
  declaró 4.95 H y después se ajustaron pivotes y anchos para que
  el conjunto cierre en **4.45 H** hasta la suela, en
  `especificacion.json`, `personaje-chica.js` y las pruebas.
- Pruebas: `tools/test-advanced-deformation.mjs` (27 comprobaciones:
  pesos, suavizado, rigidez, correctivos, volumen, cruces, límites
  IK, integración). Demo
  `motor-animacion-2d-2.0-fase1-correctivos.mp4`. Sin subir a GitHub
  todavía, por instrucción de Adolfo.

Limitaciones de esta fase: correctivos paramétricos por preset, no
formas esculpidas por pose; pesos editables por código/pincel, aún
sin herramienta visual de pintado; volumen conservado por área de
tira 2D, no volumen real; la ropa sigue con el sistema de zonas de
la Fase 3 (tensión/compresión y colisiones son la 2.0 Fase 2).

### Esqueleto de forma (sobreposición anatómica, 2027-01-01)

A petición de Adolfo, además del esqueleto articulable de movimiento
existe un **esqueleto de forma** (`src/body-shape.js`), más real y
**no articulable**, que define la silueta del cuerpo: estaciones de
contorno con curvas suaves para cuello, hombros, pecho, costillas,
**cintura contorneada (0.76 H)**, abdomen, **cadera redondeada
(1.10 H, máximo junto al pivote)**, muslos, pantorrillas y brazos. La
piel y la ropa toman sus anchos de ese contorno (`smoothProfile`
acotado, sin bultos inventados), así la forma no sale de rectas entre
pivotes. Los **pivotes de cadera van más juntos: 0.60 H** pivote a
pivote (antes 0.76 H; rodillas ±28, tobillos ±27), sin estrechar el
cuerpo porque el ancho lo da el contorno. Los puntos de movimiento
quedan **aparejados** con sus equivalentes anatómicos: cada pivote
coincide exactamente con su punto de forma y la sobreposición se
construye desde las posiciones actuales de los pivotes, siguiendo a
los huesos al animar sin articularse sola. Pruebas:
`tools/test-body-shape.mjs` (aparejamiento con error 0 en reposo,
saludo y caminata; cintura mínimo y cadera máximo en su estación;
muslos sin cruzarse, separación lateral mínima de centros 132 px;
determinismo). Inspección visual: `tools/render-forma.mjs` (forma
magenta/turquesa + pivotes rojos en el centro de cada anillo).
Limitaciones: la forma es una guía de contorno 2D frontal, no anatomía
3D; las estaciones se definen por personaje, aún sin editor visual; el
contorno de extremidades es una cápsula por segmento, no una malla
compartida con la piel.

### Ajuste hombros/piernas/torso (2027-01-01)

A petición de Adolfo («los hombros también deben tener un ancho
similar a la cadera, alarga las piernas y compacta el torso»):
silueta de hombros 1.22 -> **1.10 H**, igual que la cadera
(1.10 H), con pivotes de hombro 1.08 -> 0.96 H dentro de la
silueta y aparejados con el esqueleto de forma; torso
hombro-pelvis 1.52 -> **1.32 H** (compacto, pelvis y=270 -> 250);
pierna cadera-tobillo 1.55 -> **1.75 H** (muslo 0.88,
pantorrilla 0.87, rodilla y=350 -> 338). La altura total se
mantiene en **4.45 H**: se reparten 0.20 H del torso a las
piernas, el tobillo sigue en 4.25 H + suela 0.20 H. Cintura
contorneada (0.76 H) y cadera redondeada (1.10 H) se conservan;
zancada sin estirar la pierna ni compensar el tobillo. Pruebas:
`test-chica.mjs` y `test-body-shape.mjs` verifican hombros ≈
cadera, pierna más larga, torso más compacto y aparejamiento.
Sin subir a GitHub todavía, por instrucción de Adolfo.

### Ajuste fino hombros/cadera/piernas (2027-01-01)

A petición de Adolfo («compacta más los hombros que quede igual a
la cadera, curvas de la piel de la cadera desde las rodillas
progresivamente con punto más alto 15% abajo del pivote, bajada más
pronunciada hacia 8% arriba del pivote, alarga 20% más las
piernas»; porcentajes como % de H): hombros pivote a pivote
0.96 -> **0.80 H** y ancho **visible hombro+manga en reposo =
1.10 H**, igual al ancho visible de la cadera (antes las mangas
salían fuera); curva de la cadera en el esqueleto de forma desde
las **rodillas (y=345, semiancho 129 px)**, progresiva
138/148/160 hasta el **máximo 165 px (1.10 H) en y=255, 15% de H
(0.15 H) abajo del pivote de cadera (y=240)**, con **bajada más
pronunciada hacia y=232, 8% de H (0.08 H) arriba del pivote**
(semiancho 132 px, cae 33 px desde el máximo; pendiente hacia
arriba mayor que hacia el muslo) y cintura contorneada 0.72 H. La
piel y el pantalón siguen esa curva (máximo del muslo en
s=0.071 de la pierna). Piernas **+20%: 1.75 -> 2.10 H** (muslo
1.05, pantorrilla 1.05; rodilla y=345, tobillo y=450) y torso más
compacto 1.32 -> **1.22 H** (pelvis y=240); ya no cierra en
4.45 H sin aplastar el torso, así que la **altura total declarada
pasa a 4.70 H** (tobillo 4.50 + suela 0.20), cabeza 1 H intacta.
Zancada sin estirar ni compensar el tobillo, muslos sin cruzarse,
aparejamiento exacto. Pruebas: `test-chica.mjs` y
`test-body-shape.mjs` verifican hombro visible = cadera, máximo
15% bajo el pivote, bajada al 8% arriba, curva progresiva desde
la rodilla y pierna = 1.75 × 1.20. Inspección:
`tools/render-ajuste-fino.mjs` (forma superpuesta, guías de la
curva y panel de perfil de cadera). Sin subir a GitHub todavía,
por instrucción de Adolfo.

### Modelo 2 femenino rescatado y mejorado (2027-01-01)

Idea rescatada de la rama `propuesta/modelo-2-y-masculino` (PR #3,
sin fusionar tal cual): pipeline híbrido SVG + física y pantalón
ancho como prueba de ropa dinámica. Plantilla estructurada en
`personajes/modelo-2-femenino/base.svg` (capas semánticas, pivotes
con nombres del motor, estaciones de forma) y compilador mínimo
`src/svg-compiler.js` que lee pivotes/estaciones y genera el
`Skeleton` y el esqueleto de forma. Limitación declarada: no
muestrea paths arbitrarios a mallas por tiras; esa topología sigue
sin resolver y las mallas se construyen por código desde los
pivotes compilados.

Personaje `src/personaje-modelo2.js` desde la referencia de Adolfo
(flat, cabello largo castaño, top turquesa manga corta, pantalón
ancho rosa pálido tiro alto, tacones rojos bajos adaptados a los
estados de marcha del motor), con manos y rostro simple
intercambiable por capas. Ajuste de Adolfo: **torso 30% más
compacto** que la chica (1.22 -> **0.85 H** hombro-pelvis),
piernas **2.47 H**, altura total **4.70 H**, hombros visibles =
cadera **1.23 H**, cintura contorneada **0.68 H** y **curva de
cadera más amplia y curvada** (máximo 1.23 H a 15% de H bajo el
pivote, bajada pronunciada al 8% de H arriba, progresiva desde la
rodilla). Bajo del pantalón con cadenas `SecondaryChain`, inercia
y colisión por cápsulas de pierna. Pruebas:
`tools/test-modelo2.mjs`; demo `motor-animacion-2d-modelo2.mp4`.
Sin subir a GitHub todavía, por instrucción de Adolfo.

### Modelo 2: curvas dinámicas de ropa (2027-01-01)

Cambio de enfoque de Adolfo («dibuja la piel solo de brazos,
tobillos y pies; mejora las zapatillas; dibuja la ropa en SVG con
curvas dinámicas, que se acorten cuando se acerquen a cierta
distancia de los nodos; los laterales del pantalón con 2 nodos, uno
al inicio y otro al final, y cuando la rodilla colisione con algún
lado se agrega uno nuevo con curva pequeña que simula la rodilla
empujando»):

- **Piel solo donde se ve**: brazos, tobillos y pies, más manos y
  rostro por capas. Sin piel de torso ni de piernas bajo la ropa;
  la forma la da la ropa (`PIEL_PARTES` en
  `src/personaje-modelo2.js`).
- **`src/dynamic-curves.js`**, módulo reutilizable: contornos de
  ropa como curvas Bézier entre nodos con longitud de tela en
  reposo. Si los nodos se alejan, la curva se estira y se aplana;
  si se acercan por debajo del 92% de la cuerda de reposo, la
  longitud efectiva **se acorta progresivamente** (hasta 45%) en
  vez de conservar la tela sobrante en un bucle, y el sobrante se
  lee como recogido/pliegue visible.
- **Pantalón**: cada lateral se dibuja con **2 nodos** (inicio y
  fin). Cuando la superficie de la rodilla colisiona con un
  lateral, se agrega dinámicamente un **nodo nuevo** con una curva
  pequeña acotada que simula la rodilla empujando la tela; entra y
  sale con smoothstep sobre la penetración, sin saltos, y en reposo
  el lateral vuelve a 2 nodos. El bajo conserva la inercia de las
  cadenas `SecondaryChain` como desplazamiento de sus nodos.
- **Zapatillas rojas mejoradas**: punta fina, escote curvo con el
  pie visible, talón cónico con tapa, suela, brillo y correa, con
  los estados de marcha del motor (apoyo plano sin deslizamiento,
  elevación de talón sobre la articulación, flexión de punta con
  el segmento delantero plano).
- Demo de 14 s con nodos y curvas visibles en reposo, caminata y
  flexión de rodilla, acercamientos a zapatilla y rodilla:
  `motor-animacion-2d-modelo2-curvas.mp4`. Pruebas:
  `tools/test-curvas-dinamicas.mjs` (acortamiento por distancia,
  nodo de rodilla y desaparición suave, piel solo visible,
  calzado, determinismo). Limitaciones: la colisión de rodilla es
  contra la línea del lateral en vista frontal, no tela 3D; el
  acortamiento es una regla de longitud efectiva, no conservación
  física de tela; la flexión frontal lleva la rodilla hacia afuera
  porque el esqueleto no acorta por perspectiva. Sin subir a
  GitHub todavía, por instrucción de Adolfo.

### Modelo 2 en la sala 2.5D (2027-01-01)

Integración local de la rama `feat/camera-25d-y-sala` (PR #8),
copiada y ejecutada con autorización expresa de Adolfo, sin
fusionar el PR ni subir a GitHub todavía:

- `src/camera25d.js` y `src/room25d.js` de la rama, con sus
  pruebas `tools/test-camera25d.mjs` y `tools/test-room25d.mjs`:
  cámara con distancia focal/FOV, proyección y desproyección al
  suelo, escala por profundidad, rejilla dinámica, sala con
  muebles, espacio libre y búsqueda de posición junto a un mueble.
- `src/scene25d.js`: el Modelo 2 camina en la sala escalado por
  profundidad, ordenado frente/detrás de los muebles según su z,
  con los pies anclados al punto del suelo proyectado y la fase
  de marcha avanzando con la distancia recorrida (zancada
  ampliada a 85 px fuente) para no deslizarse. Cruza frente a la
  mesa de centro, pasa detrás de ella y se detiene junto al sofá
  en el punto que devuelve `findSpot`, donde saluda. Paredes,
  ventana y cuadro agregados en la integración porque la rama no
  los dibujaba.
- Demo vertical de 14 s: `motor-animacion-2d-modelo2-sala.mp4`.
  Pruebas: `tools/test-sala-modelo2.mjs` (destino libre, frente/
  detrás de la mesa, escala por profundidad, ancla de pies,
  determinismo). Limitaciones: el personaje sigue frontal al
  caminar en diagonal (sin vista de perfil ni giro), los muebles
  son cajas con detalles frontales y la estantería/lámpara quedan
  recortadas en los bordes con esta focal.
