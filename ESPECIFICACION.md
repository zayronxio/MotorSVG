# Motor de animación 2D articulada con SVG

Especificación técnica para desarrollo mediante agente de programación.
Entregada por Adolfo el 2027-01-01. Este documento la guarda completa;
el estado de implementación vive en `README.md`.

## 1. Objetivo general

Desarrollar un motor de animación 2D basado principalmente en SVG y
JavaScript que permita crear personajes articulados con apariencia
orgánica, animables mediante código, sin manipular manualmente cada
fotograma.

A diferencia de los sistemas tradicionales de animación por piezas
rígidas (cut-out animation), los personajes deben contar con:

- Esqueleto articulado.
- Piel deformable.
- Deformación de músculos y extremidades.
- Ropa que reacciona al movimiento corporal.
- Calzado con deformación y articulación.
- Física secundaria para cabello, prendas y accesorios.
- Expresiones faciales.
- Cinemática inversa (IK).
- Interpolación y transiciones entre movimientos.

El resultado debe permitir crear animaciones reutilizables para
cortometrajes, cuentos animados y producciones audiovisuales.

## 2. Arquitectura general

Separar el sistema en cinco módulos independientes:

1. Skeleton Engine: controla huesos y articulaciones.
2. Skin Engine: controla la deformación de la piel.
3. Clothing Engine: controla ropa y vestuario.
4. Physics Engine: controla movimientos secundarios.
5. Animation Engine: ejecuta las animaciones mediante código.

Los módulos comparten información sobre posición, rotación y
deformación del personaje.

## 3. Sistema de esqueleto

Esqueleto jerárquico. Cada hueso tiene: identificador, hueso padre,
posición inicial, longitud, rotación, límites de rotación opcionales,
transformación local y global.

Esqueleto mínimo: pelvis, columna vertebral, pecho, cuello, cabeza,
hombros, brazos superiores, antebrazos, manos, muslos, pantorrillas,
pies.

Las articulaciones permiten rotación independiente y movimiento
jerárquico. Cinemática inversa para colocar las manos sobre objetos o
mantener los pies apoyados en el suelo.

## 4. Sistema de piel deformable (Skin Engine)

Parte fundamental. No utilizar únicamente piezas SVG rígidas que roten
alrededor de sus articulaciones.

Deformación mediante mallas 2D. Cada superficie corporal está formada
por: vértices, triángulos, coordenadas UV cuando sean necesarias,
pesos de influencia ósea, posiciones originales y posiciones
deformadas.

Bone Weight Skinning: cada vértice puede estar influenciado por varios
huesos (ejemplo: antebrazo principalmente por su hueso; hombro por
hombro y brazo superior; codo por brazo superior y antebrazo).
Interpolación de pesos para evitar deformaciones bruscas. Investigar e
implementar Dual Quaternion Skinning 2D o alternativa apropiada si el
Linear Blend Skinning produce problemas de volumen.

Deformaciones adicionales: compresión en articulaciones, estiramiento
limitado, conservación aproximada del volumen, suavizado de vértices,
corrección de pliegues y deformación localizada. Ejemplo: al flexionar
el codo, la zona interior se comprime y la exterior se estira. No
permitir que las extremidades se deformen como segmentos rígidos.

## 5. Sistema de ropa (Clothing Engine)

La ropa es independiente de la geometría de la piel, pero conoce la
posición y deformación del cuerpo. Cada prenda dispone de su propia
geometría y configuración.

Tipos iniciales: camiseta, camisa, pantalones, falda, vestido,
chamarra, mangas, abrigo.

### 5.1 Seguimiento corporal

La ropa acompaña los movimientos del esqueleto y se adapta a la
deformación del cuerpo. Zonas de influencia: torso, hombros, axilas,
codos, cintura, caderas, rodillas, tobillos.

### 5.2 Deformación de vestuario

Estiramiento localizado, compresión, pliegues aproximados, arrugas
mediante deformación de malla, cambios de silueta y recuperación de la
forma original. Las zonas de la prenda tienen propiedades
independientes (ejemplo: camiseta con zona rígida en el pecho,
flexible en las mangas y de mayor deformación en las axilas).

### 5.3 Física secundaria

Física simplificada para partes no completamente adheridas al cuerpo:
extremos de mangas, falda, faldones de camisa, abrigos, bufandas.
Considera inercia, gravedad, rigidez, elasticidad, amortiguación y
colisiones básicas con el cuerpo. Simulación estable y determinista
para reproducir exactamente una animación.

## 6. Sistema de calzado

Zapatos independientes con articulación y deformación limitada. Cada
zapato puede contener suela, talón, punta y parte superior.

Tres estados principales: apoyo completo, elevación del talón, flexión
de la punta. El calzado acompaña el movimiento del pie con
deformación moderada durante la caminata. Control de contacto con el
suelo para evitar deslizamientos visuales.

## 7. Cabello y accesorios

Física secundaria para cabello largo, coletas, flequillos, cintas,
bufandas y accesorios colgantes. Cadenas de huesos secundarios o
simulación mediante masas y resortes, con rigidez, peso y
amortiguación configurables.

## 8. Motor de animación

Todas las animaciones se crean mediante JavaScript, sin depender de
animación manual fotograma por fotograma. Sistema de acciones de alto
nivel, por ejemplo:

```js
character.play([
  walkTo(400, 300),
  turnTo("camera"),
  lookAt("door"),
  showEmotion("fear"),
  stepBack(30)
]);
```

Animaciones básicas: caminar, correr, saltar, sentarse, levantarse,
agacharse, girar, levantar los brazos, saludar, respirar, hablar,
expresar emociones. Combinar animaciones corporales con expresiones
faciales.

## 9. Renderizado

SVG como formato principal de geometría y composición. Investigar la
combinación con WebGL/PixiJS para superficies que necesiten
deformación mediante mallas. Arquitectura que permita SVG para
elementos vectoriales, Canvas o WebGL para mallas y JavaScript para
cálculos y animación. No es obligatorio que todo se renderice en SVG
si una solución híbrida ofrece mejores resultados.

Requisitos: renderizado en navegador, escalado sin pérdida cuando sea
vectorial, transparencias, capas, orden de profundidad, sombras
sencillas, control de iluminación 2D y exportación de secuencias de
imágenes.

## 10. Herramientas de configuración

Interfaz de desarrollo para: importar ilustraciones, visualizar el
esqueleto, crear y modificar huesos, asignar pesos a vértices, definir
zonas de deformación, crear prendas, configurar propiedades físicas,
probar movimientos y guardar personajes y configuraciones. Es una
herramienta de preparación; no debe ser necesaria para ejecutar las
animaciones una vez configurado el personaje.

## 11. Formato de personajes

Formato JSON con: esqueleto, geometría, mallas, pesos, prendas,
materiales, física, expresiones y animaciones. Permitir cargar y
reutilizar personajes en diferentes proyectos.

## 12. Rendimiento y determinismo

Renderizar sin depender de la velocidad de reproducción de pantalla.
Simulación con paso temporal fijo. Debe ser posible solicitar el
fotograma 0, 1, 2 o N y obtener siempre el mismo resultado para la
misma configuración y tiempo, para renderizar vídeos a 24, 30 o 60
FPS. Evitar dependencias innecesarias y mantener rendimiento adecuado
para escenas con varios personajes.

## 13. Plan de desarrollo

No desarrollar todo simultáneamente. Etapas verificables:

- Fase 1: Esqueleto. Personaje sencillo con huesos y articulaciones;
  rotación y jerarquía.
- Fase 2: Piel. Malla deformable, pesos de influencia, deformación de
  codos y rodillas.
- Fase 3: Ropa. Camiseta y pantalones con deformación vinculada al
  cuerpo.
- Fase 4: Física secundaria. Movimiento de mangas, cabello y
  faldones.
- Fase 5: Calzado. Articulación del pie, flexión de suela y contacto
  con el suelo.
- Fase 6: Animaciones. Caminata, carrera, giros, movimientos de
  brazos y expresiones.
- Fase 7: Herramientas. Interfaz de configuración y almacenamiento
  de personajes.
- Fase 8: Renderizado. Exportación de fotogramas y secuencias de
  vídeo.

## 14. Pruebas de aceptación

El proyecto no se considerará funcional hasta demostrar:

1. Un brazo puede doblarse sin que la piel parezca una pieza rígida.
2. El codo presenta compresión y estiramiento visual.
3. Una camiseta acompaña el movimiento del torso y los brazos.
4. Las mangas reaccionan a los movimientos.
5. Los pantalones se adaptan a la flexión de las piernas.
6. El cabello y las prendas sueltas presentan movimiento secundario.
7. El zapato puede flexionarse durante una caminata.
8. El personaje puede caminar mediante una instrucción de código.
9. Se pueden combinar movimientos y expresiones.
10. Una animación puede renderizarse fotograma por fotograma de forma
    determinista.

## 15. Instrucciones para el agente de programación

Antes de implementar: analizar las tecnologías disponibles, investigar
las mejores técnicas de deformación 2D, evaluar ventajas de SVG,
Canvas y WebGL, proponer arquitectura modular, identificar
limitaciones técnicas y evitar una simulación física innecesariamente
compleja.

Desarrollar primero un prototipo funcional y visualmente verificable.
No considerar terminada una fase simplemente porque el código compile:
cada fase incluye una demostración visual que permita comprobar las
deformaciones y movimientos.

Priorizar la calidad de las deformaciones, la estabilidad de la
animación y la facilidad de reutilización de personajes.

Resultado final esperado: un motor de animación 2D programable capaz
de convertir personajes ilustrados en personajes articulados con piel
deformable, ropa dinámica y movimientos naturales, permitiendo
producir escenas animadas exclusivamente mediante instrucciones de
código.
