# Ficha antropométrica aproximada para personaje SVG 2D

Este paquete contiene una ficha numérica para reconstruir el personaje femenino de la imagen de referencia.

## Archivos
- `especificacion.json`: medidas, proporciones, puntos de articulación y parámetros de apariencia en formato estructurado para una IA o herramienta de generación.
- `referencia_original.webp`: imagen original utilizada como referencia visual.

## Convenciones
- `H` es la altura de la cabeza, desde la parte superior del cabello hasta el mentón.
- Las medidas indicadas en `H` son proporciones estimadas.
- En `puntos_esqueleto_normalizados`, 100 unidades equivalen a 1 H; el origen está en el centro del eje de la cabeza y el eje Y aumenta hacia abajo.
- Las cifras son aproximaciones visuales. Para una réplica precisa, deben ajustarse los contornos y pivotes sobre la imagen original.

## Reglas de construcción recomendadas
1. Mantener piel y anatomía base por debajo de las prendas para evitar huecos al articular.
2. Separar camiseta, chaqueta, pantalón, cabello y calzado en capas independientes.
3. Usar solapamientos en hombros, codos, muñecas, caderas, rodillas y tobillos.
4. Mantener los detalles de ropa unidos a la prenda correspondiente durante la deformación.
5. Permitir movimiento secundario del cabello sin alterar la geometría facial.

## Corrección de altura (2027-01-01, MotorSVG 2.0)

La ficha declaraba altura total 4.45 H, pero sus pivotes llegan al
tobillo en 4.65 H y el calzado suma 0.30 H: la altura total
geométrica es **4.95 H**. Se corrigieron `altura_total_H` y la
distribución vertical en `especificacion.json` (el valor original
queda registrado en `altura_total_declarada_original_H`). Pivotes y
anchos no cambian.

## Corrección de proporciones (2027-01-01)

Los pivotes originales generaban tamaños no deseados: tobillo a
4.65 H con total declarado 4.45 H, piernas de 1.80 H, hombros
pivote a pivote de 1.38 H (en el borde de la silueta, brazos fuera
del cuerpo) y caderas pivote a pivote de 0.96 H con muslos de
0.48 H que se salían de la cadera. Además la caminata necesitaba
compensar el tobillo 12 px sobre su pivote.

Ajuste aplicado (antes -> después):

| Medida | Antes | Después |
|---|---|---|
| Altura total hasta la suela | 4.95 H | 4.45 H |
| Tobillo Y | 4.65 H | 4.25 H |
| Hombros pivote a pivote | 1.38 H | 1.08 H (silueta 1.22 H) |
| Caderas pivote a pivote | 0.96 H | 0.76 H (silueta 1.04 H) |
| Brazo superior / antebrazo | 0.72 / 0.68 H | 0.67 / 0.62 H |
| Muslo / pantorrilla | 0.95 / 0.85 H | 0.80 / 0.75 H |
| Ancho cabello / cintura | 1.20 / 0.92 H | 1.02 / 0.82 H |
| Compensación de tobillo | 12 px | 0 |

Reglas que ahora cierran: altura total = tobillo 4.25 H + suela
0.20 H bajo el tobillo (el alto del calzado, 0.30 H, se solapa con
la pierna y no se suma entero); pivotes dentro de la silueta;
longitudes declaradas iguales a la distancia entre pivotes; torso
1.52 H y pierna 1.55 H equilibrados con la cabeza de 1 H.

## Esqueleto de forma y caderas más juntas (2027-01-01)

A petición de Adolfo: pivotes de cadera más juntos (0.76 H -> **0.60 H**
pivote a pivote; rodillas ±28 y tobillos ±27 en unidades de ficha) y
forma de la cadera en la piel más redondeada. Se añadió un sistema
adicional de sobreposición, el **esqueleto de forma**
(`src/body-shape.js`): una guía anatómica más real, **no articulable**,
que define la silueta del cuerpo —cintura contorneada (**0.76 H**,
antes 0.82 H), cadera redondeada (**1.10 H**, antes 1.04 H, máximo a la
altura del pivote), pecho, cuello, muslos, pantorrillas y brazos— con
curvas suaves entre estaciones. La piel y la ropa toman sus anchos de
ese contorno. Los puntos de movimiento quedan **aparejados** con sus
equivalentes del esqueleto de forma: cada pivote coincide exactamente
con su punto anatómico (cuello, hombros, codos, muñecas, pelvis,
caderas, rodillas, tobillos), verificado en reposo, saludo y caminata
con error 0. La silueta ancha de cadera ya no depende de separar los
pivotes: por eso pueden ir juntos sin que el cuerpo se estreche ni los
muslos se crucen al caminar.

## Hombros como cadera, piernas largas, torso compacto (2027-01-01)

A petición de Adolfo: «Los hombros también debe de tener un ancho
similar a la cadera, alarga las piernas y compacta el torso».

| Medida | Antes | Después |
|---|---|---|
| Silueta de hombros | 1.22 H | **1.10 H** (= cadera 1.10 H) |
| Hombros pivote a pivote | 1.08 H | 0.96 H (dentro de la silueta) |
| Torso hombro-pelvis | 1.52 H | **1.32 H** (compacto) |
| Pierna cadera-tobillo | 1.55 H | **1.75 H** (muslo 0.88, pantorrilla 0.87) |
| Pelvis / rodilla Y | 270 / 350 | 250 / 338 |
| Altura total | 4.45 H | **4.45 H** (sin cambio) |

La altura total se mantiene: se reparten 0.20 H del torso a las
piernas. Cintura contorneada (0.76 H) y cadera redondeada (1.10 H)
se conservan, los pivotes siguen aparejados con el esqueleto de
forma y la zancada cabe sin estirar la pierna ni compensar el
tobillo.

## Ajuste fino hombros/cadera/piernas (2027-01-01)

A petición de Adolfo: «Compacta más los hombros que quede igual a la
cadera, y las curvas de la piel de la cadera inicia desde la
rodillas, progresivamente y en su punto más alto 15% abajo del
pivote de la cadera, con una bajada más pronunciada hacia un 8%
arriba de el pivote, alarga un 20% más las piernas». Los porcentajes
se interpretaron como % de H: 15% = 0.15 H y 8% = 0.08 H.

| Medida | Antes | Después |
|---|---|---|
| Hombros pivote a pivote | 0.96 H | **0.80 H** |
| Ancho visible hombro+manga | mayor que la cadera | **1.10 H = cadera** |
| Máximo de cadera | junto al pivote (y=252) | **y=255, 0.15 H bajo el pivote (y=240)** |
| Bajada pronunciada | — | **y=232, 0.08 H arriba del pivote** (semiancho 132 px) |
| Inicio de la curva | — | **rodilla y=345**, progresiva 129→138→148→160→165 px |
| Cintura | 0.76 H | **0.72 H** contorneada |
| Torso hombro-pelvis | 1.32 H | **1.22 H** |
| Pierna cadera-tobillo | 1.75 H | **2.10 H** (+20%: muslo 1.05, pantorrilla 1.05) |
| Pelvis / rodilla / tobillo Y | 250 / 338 / 425 | **240 / 345 / 450** |
| Altura total | 4.45 H | **4.70 H** (nueva declarada) |

La altura ya no cierra en 4.45 H sin aplastar el torso: se compactó
el torso otro 0.10 H y el resto del alargue de piernas suma a la
altura total, que pasa a **4.70 H** (tobillo 4.50 H + suela 0.20 H),
con la cabeza de 1 H intacta. El máximo de cadera queda debajo del
pivote, no en él, y la pendiente de bajada hacia la cintura es más
pronunciada que hacia el muslo. Zancada sin estirar la pierna ni
compensar el tobillo, muslos sin cruzarse.
