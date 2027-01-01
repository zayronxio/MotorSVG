# Propuesta (No Definitiva): Modelo 2 + Equivalente Masculino y Pipeline Híbrido SVG + Física

> **Estado:** Borrador / Propuesta para revisión por otra IA. No fusionar a `main` sin validación.

## 1. Selección de modelos

### Modelo 2 Femenino (referencia `pt7tsk.jpg`)
- **Estilo:** Flat vector sin contorno, sin rasgos faciales (rostro limpio), bloques de sombra suaves.
- **Paleta base:**
  - Piel: `#F2A68C` (sombra `#E38D73`)
  - Cabello: `#4A1C1C` (largo suelto detrás de hombros)
  - Top (hombros descubiertos): `#4B9EB8`
  - Pantalón tiro alto ancho: `#F9E4E0` (sombra `#F2D2CC`)
  - Calzado: `#E3685B`
- **Retos geométricos:** Pantalón de tiro alto con cadera ancha y caída recta/abombada; requiere que los pivotes de cadera (`hipN`, `hipF`) queden bien definidos dentro de la zona de cintura-cadera.

### Equivalente Masculino (nuevo)
- **Estilo:** Mismo lenguaje flat sin contorno y sin rostro para mantener coherencia visual en escena.
- **Paleta armónica:**
  - Piel: `#E89B80` (sombra `#D68268`)
  - Cabello corto: `#3B1818`
  - Camiseta / suéter cuello redondo: `#3B7A9E`
  - Pantalón chino recto: `#E5DCD8` (sombra `#D2C5BF`)
  - Calzado: `#C85A4E`
- **Proporciones:** Hombros ligeramente más anchos (`~1.48 H` vs `1.38 H`), cadera más estrecha (`~0.98 H` vs `1.13 H`), pantalón recto.

---

## 2. ¿Código puro o sistema híbrido (SVG + Pivotes + Física)?

### Comparativa
1. **Solo por código** (como `src/personaje-chica.js`):
   - **Pros:** Control exacto de anillos (`buildStripMesh`), pesos y colisiones.
   - **Contras:** Iterar diseño artístico (silueta, ropa, proporciones) requiere editar coordenadas en JS manualmente.
2. **Solo SVG libre:**
   - **Contras:** Un `<path>` arbitrario no tiene topología de anillos/columnas para `dqBlend`, `preventFolds` ni `preserveVolume`.
3. **Sistema Híbrido Recomendado (SVG estructurado → Mallas + Pivotes):**
   - **Arte (Piel y Ropa) en SVG:** Se definen capas semánticas (`#layer-piel`, `#layer-ropa-top`, `#layer-ropa-pantalon`, `#layer-cabello`) con `<path>` limpios.
   - **Pivotes en SVG:** Marcadores `<circle id="pivot-pelvis" .../>`, `<circle id="pivot-hombro-izq" .../>`, etc., en la misma vista de reposo.
   - **Compilador/Cargador en MotorSVG:** Lee los pivotes del SVG para construir el `Skeleton` y muestrea los contornos de piel/ropa para generar las tiras (`buildStripMesh`) automáticamente.

---

## 3. Viabilidad de Ropa con Física

- **Viabilidad:** **Alta (por capas)**, pero **no** como simulación de tela 2D completa (FEM/XPBD), sino extendiendo `SecondaryChain` (`src/physics.js`) sobre la malla ya deformada por `clothing.js`:
  1. **Base:** `dqBlend` + correctivos sin discontinuidades (requiere resolver primero los issues [#1](https://github.com/zayronxio/MotorSVG/issues/1) y [#2](https://github.com/zayronxio/MotorSVG/issues/2)).
  2. **Física secundaria:** Cadenas `SecondaryChain` ancladas a los bordes libres (bajo del pantalón ancho de Modelo 2, mangas sueltas, cabello largo) para dar inercia y rebote determinista al caminar o saltar.
  3. **Colisión simple:** Cápsulas/segmentos de las piernas como colisores (patrón ya existente en `physics.js`) para evitar que el pantalón ancho atraviese la pierna.

---

## 4. Archivos incluidos en esta propuesta
- `propuestas/modelo-2-y-masculino.md` (este documento)
- `personajes/modelo-2-femenino/base.svg` (plantilla SVG estructurada con capas de piel, ropa y pivotes)
- `personajes/modelo-2-masculino/base.svg` (equivalente masculino con la misma estructura)
