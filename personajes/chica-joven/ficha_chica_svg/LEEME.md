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
