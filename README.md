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
pivotes normalizados (100 = 1 H, 1 H = 270 px), anchos de hombros
1.38 H, cintura 0.92 H, caderas 1.13 H, rostro 0.76 H, ojos
0.17×0.12 H, boca 0.25 H; chaqueta de mezclilla, camiseta blanca,
pantalón azul, tenis blancos con verde, cabello largo con física
secundaria. Prueba de proporciones: `tools/test-chica.mjs`;
render: `tools/render-chica.mjs`. Nota: la ficha declaraba altura
total 4.45 H, inconsistente con sus pivotes (tobillo en 4.65 H,
4.95 H con calzado); corregida a 4.95 H en MotorSVG 2.0 Fase 1.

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
  inconsistente con los pivotes (tobillo 4.65 H + calzado 0.30 H);
  la altura geométrica es **4.95 H**, corregida en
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
