# Plantilla de personaje en Inkscape, paso a paso

Cómo editar la ropa y la apariencia de un personaje de MotorSVG en
Inkscape, y cómo crear la plantilla de uno nuevo, sin romper el
contrato con el compilador (`src/svg-compiler.js`).

Plantilla de referencia:
`personajes/modelo-2-femenino/base.svg` (lienzo 800×1450, eje del
cuerpo en x=400, 1 H = 300 unidades, Y hacia abajo).

La guía general de personajes está en
[`crear-personajes.md`](crear-personajes.md).

## Qué sí y qué no hace la plantilla

Sí: defines apariencia por capas, posición de pivotes y estaciones
de forma. El compilador lee eso y genera el esqueleto articulable y
el esqueleto de forma con longitudes reales.

No: el compilador no convierte paths arbitrarios en mallas
deformables. Si cambias formas **dentro de las capas existentes**,
funciona. Si dibujas una prenda totalmente nueva con paths libres,
esa prenda hay que mapearla después a nodos de curvas dinámicas o a
una malla por código (`src/dynamic-curves.js`, `src/clothing.js`).

## 1. Abrir y duplicar

1. Copia la plantilla a la carpeta del personaje nuevo:
   `personajes/<nombre>/base.svg`. No edites la del Modelo 2 si vas
   a crear otro personaje.
2. Ábrela en Inkscape. Verás el personaje flat con unos círculos
   rojos: son los pivotes.
3. Abre el panel de capas (*Capa → Capas…* o Shift+Ctrl+L). Debe
   haber exactamente estas capas, en este orden de atrás hacia
   adelante:

   ```
   layer-cabello-trasero
   layer-piel
   layer-ropa-top
   layer-ropa-pantalon
   layer-cabello-frontal
   layer-rostro
   layer-calzado
   forma
   skeleton
   ```

   Si tu personaje lleva otra prenda (chaqueta, falda, vestido),
   nombra su capa `layer-ropa-<prenda>` con `data-layer="<prenda>"`
   y colócala entre la piel y el cabello frontal, en el orden en
   que se vería puesta.

## 2. Lo que no se renombra

El compilador busca por nombre exacto. **No renombres** ni las capas
ni los pivotes, ni cambies sus atributos `data-layer` y `data-name`.

Capas: `id` y `data-layer` van en pareja, por ejemplo
`id="layer-ropa-top"` con `data-layer="ropa-top"`.

Pivotes: son círculos dentro del grupo `skeleton`, con
`id="pivot-<hueso>"` y `data-name="<nombre anatómico>"`. Los 17:

| id | data-name | Articulación |
|---|---|---|
| `pivot-head` | `centroCabeza` | centro de la cabeza |
| `pivot-neck` | `cuello` | cuello |
| `pivot-chest` | `pecho` | pecho |
| `pivot-spine` | `cintura` | cintura |
| `pivot-pelvis` | `pelvis` | centro de la pelvis |
| `pivot-shF` / `pivot-shN` | `hombroIzq` / `hombroDer` | hombros |
| `pivot-elF` / `pivot-elN` | `codoIzq` / `codoDer` | codos |
| `pivot-wrF` / `pivot-wrN` | `munecaIzq` / `munecaDer` | muñecas |
| `pivot-hipF` / `pivot-hipN` | `caderaIzq` / `caderaDer` | caderas |
| `pivot-kneeF` / `pivot-kneeN` | `rodillaIzq` / `rodillaDer` | rodillas |
| `pivot-ankF` / `pivot-ankN` | `tobilloIzq` / `tobilloDer` | tobillos |

Convención de lados: **Der = lado cercano** (derecha del
espectador), **Izq = lejano**. En el lienzo, Der queda a la derecha
(x mayor) e Izq a la izquierda.

En Inkscape, el `id` se ve y se edita en *Objeto → Propiedades del
objeto* (Shift+Ctrl+O). Los atributos `data-*` no se editan desde la
interfaz normal: si necesitas cambiarlos, hazlo en un editor de
texto sobre el SVG guardado, con cuidado de no tocar nada más.

## 3. Editar la apariencia

Trabaja capa por capa, bloqueando las que no tocas (candado en el
panel de capas) para no mover pivotes sin darte cuenta.

- **Colores**: cambia el relleno de los paths de cada capa. La
  paleta del Modelo 2, por si quieres partir de ella: piel
  `#F2A68C`, cabello `#4A1C1C`, top `#4B9EB8`, pantalón `#F9E4E0`
  con sombra `#F2D2CC`, tacón `#E3685B`.
- **Formas dentro de la capa**: edita nodos del path (F2) para
  ajustar escote, manga, tiro o bajo. Mantén solapamientos en
  hombros, codos, muñecas, caderas, rodillas y tobillos: al
  articular, un borde justo abre hueco.
- **Piel solo donde se ve**: brazos, tobillos y pies, más manos y
  rostro por capas. No dibujes piel de torso ni de piernas bajo
  ropa cerrada: asoma por los lados al animar.
- **Rostro**: capa `layer-rostro`, intercambiable. Ojos, cejas y
  boca como paths simples; el cabello frontal va en su propia capa
  para que la física lo mueva sin deformar la cara.
- **Calzado**: capa `layer-calzado`. Dibuja el zapato en reposo con
  suela plana; los tres estados de marcha (apoyo, elevación de
  talón, flexión de punta) los genera el motor. Tacón bajo y ancho:
  uno de aguja rompe el apoyo plano.

## 4. Mover pivotes (con cuidado)

Mover un pivote cambia longitudes de hueso y proporciones. Hazlo
solo si estás creando un personaje con otras medidas, y respeta:

1. El pivote va **en su articulación y dentro de la silueta**. En el
   borde o fuera, la extremidad gira desplazada y crece al
   flexionar.
2. Los pivotes del eje (`centroCabeza`, `cuello`, `pecho`,
   `cintura`, `pelvis`) van sobre x=400.
3. Caderas **juntas**: 0.60 H pivote a pivote (en la plantilla,
   x=310 y x=490). El ancho de cadera lo da el contorno de forma,
   no la separación de pivotes.
4. **Hombros iguales a la cadera en ancho visible** con manga en
   reposo, no pivote a pivote.
5. **La altura total cierra**: tobillo + 0.20 H de suela bajo el
   tobillo = altura declarada. En la plantilla el tobillo está en
   cy=1350 (4.50 H) y la suela llega a 4.70 H.
6. Al mover un pivote, su punto del esqueleto de forma es el mismo
   punto (aparejamiento): no hay un segundo marcador que mover,
   pero sí hay que revisar las estaciones del paso siguiente.

Para mover un círculo sin deformarlo: selecciónalo y usa las flechas
o los campos X/Y de la barra superior, no lo arrastres desde un
borde.

## 5. Estaciones de forma

El grupo `forma` no contiene dibujo: lleva el atributo
`data-stations="y:half,y:half,..."` con el contorno del torso.
`y` va en unidades de ficha (100 = 1 H; en el lienzo, divide cy
entre 3) y `half` es el semiancho en px. Mínimo 3 estaciones.

Las de la plantilla del Modelo 2:

```
106:90, 118:152, 138:144, 156:138, 172:118, 185:102, 190:116,
195:140, 203:164, 218:185, 238:178, 266:164, 296:150, 326:138
```

Cómo se leen: cintura contorneada en y=185 (semiancho 102 px =
0.68 H de ancho), máximo de cadera en y=218 (185 px = 1.23 H),
que es **15% de H abajo del pivote de cadera** (y=203), con bajada
pronunciada en y=195 (**8% de H arriba del pivote**, semiancho ya
en 140 px), y la curva cerrando progresivamente hasta la rodilla
en y=326.

Si cambias el contorno del cuerpo en el dibujo, actualiza estas
estaciones en un editor de texto: el compilador lee los números,
no el dibujo. Y al revés: si cambias estaciones, el dibujo de la
ropa debe seguir ese contorno.

## 6. Guardar: SVG plano

*Archivo → Guardar como…* y elige **SVG plano** (*Plain SVG*), no
«SVG de Inkscape». El de Inkscape mete metadatos y namespaces que
ensucian la plantilla y pueden renombrar ids al reabrir.

Antes de guardar, verifica en el panel de capas que siguen las 9
capas con sus nombres exactos y que el grupo `skeleton` conserva
sus 17 círculos.

## 7. Compilar y verificar

Desde la raíz del proyecto, con Node:

```js
import { readFileSync } from 'node:fs';
import { compileSvgTemplate } from './src/svg-compiler.js';

const svg = readFileSync('personajes/mi-personaje/base.svg', 'utf8');
const { layers, pivots, skeleton, shape } =
  compileSvgTemplate(svg, { scale: 3, origin: [400, 0] });

console.log(layers);   // capas detectadas, en orden
console.log(pivots);   // pivotes en unidades de ficha (100 = 1 H)
```

- `scale`: unidades SVG por unidad de ficha. Con 1 H = 300 unidades
  en el lienzo, `scale = 3`.
- `origin`: `[x, y]` del eje del cuerpo a la altura y=0 de la
  ficha. En la plantilla, `[400, 0]`.

Si falta un pivote requerido, el error los nombra:
`svg-compiler: faltan pivotes: ...`. Si faltan estaciones:
`svg-compiler: faltan estaciones de forma (data-stations)`.

Después de compilar sin error, corre las pruebas del motor y la
verificación visual (reposo con pivotes nombrados, saludo,
caminata, acercamientos) como dice la
[guía general](crear-personajes.md#compilar-y-probar).

## Errores típicos en Inkscape

- **Inkscape renombró un id** al duplicar un objeto (`pivot-shN1`):
  el compilador ya no lo encuentra. Revisa ids tras duplicar.
- **Pivote convertido a path** (*Trayecto → Objeto a trayecto*): el
  compilador busca círculos con `cx`/`cy`; un path no tiene centro
  que leer. Los pivotes se quedan como círculos.
- **Grupo `skeleton` desagrupado o movido**: los pivotes se leen por
  sus coordenadas absolutas; si el grupo tiene una transformación,
  las coordenadas ya no son las del lienzo. No transformes el grupo;
  mueve círculos uno a uno.
- **Capas reordenadas**: el orden de capas es el orden de dibujo.
  Cabello trasero detrás de todo, calzado delante, `forma` y
  `skeleton` al final como sobreposición.
- **Guardar como SVG de Inkscape** en vez de SVG plano.
- **Editar el dibujo y no las estaciones**, o al revés.
