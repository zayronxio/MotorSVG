# MotorSVG

Motor de animación 2D articulada en SVG y JavaScript, sin
dependencias. Construye personajes ilustrados por código —esqueleto,
piel deformable, ropa, cabello, calzado y expresiones— y los anima de
forma determinista: el mismo tiempo `t` siempre produce la misma
lista de dibujo, que se serializa a SVG editable o se rasteriza a
PNG/vídeo.

## Qué hace

- **Esqueleto jerárquico con IK** de dos huesos y límites anatómicos
  (codo, rodilla, hombro, cadera).
- **Piel deformable** con Dual Quaternion Skinning 2D, pesos
  editables y suavizados, correctivos por articulación, compresión
  interior y estiramiento exterior al flexionar, y conservación
  aproximada de volumen sin cruces.
- **Esqueleto de forma** no articulable que define la silueta
  (cintura contorneada, cadera redondeada) con los pivotes de
  movimiento aparejados a sus puntos anatómicos.
- **Ropa** como mallas propias por zonas (rigidez, pliegues
  direccionales hacia el punto de tensión y margen mínimo garantizado
  sobre la piel en flexión cerrada) y como **curvas dinámicas SVG** que se acortan cuando los
  nodos se acercan; el lateral del pantalón lleva 2 nodos y gana uno
  nuevo cuando la rodilla empuja la tela.
- **Física secundaria determinista** (cadenas Verlet con paso fijo)
  para cabello, bordes libres de prenda (mangas, faldones) y bajos de pantalón, con colisión básica. En render secuencial por lotes
  el estado de cada cadena se reutiliza entre fotogramas (física
  incremental, salida idéntica a la pura; ver
  `docs/benchmark-parallel-render.md`).
- **Calzado articulado**: apoyo plano, elevación de talón y flexión
  de punta, con contacto sin deslizamiento.
- **Escena 2.5D**: cámara con distancia focal, proyección al suelo,
  escala y orden por profundidad, sala con muebles y **colisión por
  huellas**: cada objeto ocupa un espacio en el suelo que no puede
  empalmarse con otros ni con el personaje, salvo objetos
  caminables (alfombra, tapete) sobre los que se camina. Incluye
  búsqueda de ruta A* que rodea los muebles.
- **Plantillas SVG** con capas semánticas y pivotes nombrados que un
  compilador convierte en esqueleto y esqueleto de forma.

## Qué ya funciona bien

Verificado por la suite de pruebas (`tools/test-*.mjs`, 20 suites):

- IK exacta en casos conocidos y frenada por límites anatómicos.
- Deformación de piel y ropa continua, sin cruces ni saltos, con
  volumen conservado dentro de tolerancia en flexión fuerte,
  correctivos asimétricos proximal/distal y contorno curvo
  (anillos concentrados en juntas y bordes Catmull-Rom).
- Determinismo: mismo `t`, misma lista de dibujo, también con
  física secundaria y con la escena 2.5D.
- Calzado con los tres estados de marcha y suela en el suelo durante
  el apoyo.
- Personajes completos animados por código: saludo, caminata, salto,
  expresiones, cabello y ropa reaccionando.
- Colisión de escena: huellas bloqueantes sin empalmarse, alfombra
  caminable que no bloquea, rutas que rodean mesa, sofá y lámpara, y
  personaje que nunca atraviesa un mueble en la demostración.

## Qué aún no funciona

- **Fidelidad a una ilustración de referencia**: el trazo es por
  código, más simple que una ilustración terminada. El compilador de
  plantillas lee pivotes y estaciones, pero no convierte paths
  arbitrarios en mallas deformables; esa topología sigue abierta.
- **Sin giro de personaje**: la vista es frontal 3/4; caminar en
  diagonal no muestra perfil ni espalda.
- **Sin sistema de acciones reutilizables** (`character.play(...)`):
  las poses y escenas se escriben como funciones del tiempo.
- **Sin editor visual** de huesos, pesos o estaciones de forma; todo
  se define en código o en la plantilla SVG.
- **Rostro paramétrico básico** (ojos, cejas, boca): sin rig facial
  denso ni visemas para sincronización labial.
- **Colisiones simplificadas**: huellas rectangulares en el suelo y
  cápsulas/segmentos para cabello y ropa; no hay tela 3D ni
  autocolisión entre mechones o prendas.
- **Exportación casera**: la ruta lista de dibujo → PNG → MP4
  funciona, es determinista y rasteriza en paralelo por fotogramas
  con fallback secuencial, pero no hay exportador formal de
  secuencias ni optimización de SVG.

## Cómo correrlo

Requisitos: Node para el motor y las pruebas. Solo para rasterizar
vídeo: Python 3 con Pillow y ffmpeg.

```sh
# Todas las pruebas
for t in tools/test-*.mjs; do node "$t" || break; done

# Demostración de la sala 2.5D con colisiones (frames.json)
node tools/render-sala-modelo2.mjs /tmp/sala
python3 tools/raster.py /tmp/sala/frames.json /tmp/sala-png  # --workers N, --ss 2
ffmpeg -framerate 30 -i /tmp/sala-png/frame-%04d.png -f lavfi \
  -i anullsrc=channel_layout=stereo:sample_rate=44100 -shortest \
  -c:v libx264 -pix_fmt yuv420p -r 30 -c:a aac -movflags +faststart \
  sala.mp4
```

Otras demostraciones: `tools/render.mjs` (personaje base),
`tools/render-chica.mjs`, `tools/render-modelo2.mjs` y las
herramientas de inspección `tools/render-esqueleto.mjs` y
`tools/render-forma.mjs` (pivotes y esqueleto de forma superpuestos).

## Crear personajes

- Guía completa: [`docs/crear-personajes.md`](docs/crear-personajes.md)
- Plantilla en Inkscape paso a paso:
  [`docs/plantilla-personaje-inkscape.md`](docs/plantilla-personaje-inkscape.md)
- Ejemplo mínimo y checklist de aceptación:
  [`docs/ejemplo-personaje-minimo.md`](docs/ejemplo-personaje-minimo.md)
- Especificación original del motor:
  [`ESPECIFICACION.md`](ESPECIFICACION.md)

## Estructura

```text
src/
  engine.js               esqueleto, IK, Dual Quaternion, mallas
  advanced-deformation.js pesos editables, correctivos, volumen
  body-shape.js           esqueleto de forma y contorno corporal
  clothing.js             ropa por mallas y zonas
  dynamic-curves.js       ropa como curvas Bézier con nodos
  physics.js              física secundaria determinista
  footwear.js             calzado y ciclo de marcha
  pose-animator.js        Bézier deformable, pesos automáticos, keypoints
  svg-compiler.js         plantilla SVG -> esqueleto y forma
  camera25d.js            cámara 2.5D con focal y rejilla
  room25d.js              sala con muebles y posiciones libres
  collision25d.js         huellas, colisión y búsqueda de ruta
  scene25d.js             personaje caminando en la sala
  personaje-chica.js      personaje con chaqueta de mezclilla
  personaje-modelo2.js    personaje con pantalón ancho y tacones
  baile-pareja.js         dos personas bailando en la sala (motor)
  baile-tradicional.js    la misma escena cut-out, sin el motor
  demo.js                 personaje y escena base
personajes/               plantillas y fichas de personaje
docs/                     guías de creación de personajes
ejemplos/                 fotogramas SVG de ejemplo
tools/                    pruebas (test-*.mjs) y renders de demo
```

La geometría y composición son SVG: el motor produce una lista de
dibujo (polígonos, líneas, círculos, texto) y el rasterizador solo la
pinta, así el PNG y el SVG salen de los mismos vértices. WebGL no se
usa: a esta escala no aporta; entraría si una escena con varios
personajes y mallas densas lo exigiera, reutilizando el mismo
cálculo en JavaScript.
