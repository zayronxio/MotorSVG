# Medición: render paralelo de fotogramas (rama feat/parallel-render, PR #9)

Fecha: 2027-01-01. VM: 4 vCPU AMD EPYC compartidas, Node v24.22.1,
ffmpeg 9.1. Escena representativa: Modelo 2 en la sala 2.5D,
1080×1920, 30 fps, 120 fotogramas (4 s con caminata), ~510
elementos de dibujo por fotograma. Dos corridas por configuración
de cálculo; rasterización y encode, una corrida completa de 120.

| Etapa | Tiempo | % del total |
|---|---|---|
| Cálculo frame(t) secuencial | 15.59 / 15.08 s | 22% |
| Cálculo con 2 hilos (worker_threads) | 15.06 / 14.41 s | — |
| Cálculo con 4 hilos (worker_threads) | 14.67 / 14.09 s | — |
| JSON de frames (20 MB) | 0.22 s | <1% |
| Rasterización PNG (Pillow, supermuestreo ×2) | 46.64 s | 68% |
| ffmpeg libx264 + AAC | 6.64 s | 10% |
| **Total secuencial** | **≈68.8 s** | 100% |

La salida paralela con 2 y 4 hilos fue idéntica a la secuencial.

## Decisión

No integrar `feat/parallel-render` tal cual. El paralelo acelera el
cálculo solo ~6% (15.3 → 14.4 s de media), porque el coste de clonar
las listas de dibujo entre hilos y la CPU compartida se comen la
ganancia; sobre el total ahorra ≈0.9 s de 68.8 s, ~1.3%. No compensa
la complejidad ni los riesgos señalados en revisión (sin fallback si
un worker falla, sin timeout, altura escrita a mano).

El cuello real es la rasterización (68%). Si se quiere acelerar el
render, el orden útil es: paralelizar la rasterización por
fotogramas, bajar el supermuestreo o rasterizar directo a la
resolución final, y evitar el PNG intermedio. El cálculo frame(t)
es el segundo coste (22%); optimizar la simulación física que se
recalcula desde t=0 en cada fotograma rendiría más que repartirla
entre hilos.

Recomendación para el PR #9: cerrarlo con esta medición, o
reorientarlo a rasterización paralela con benchmark incluido.

## Rasterización paralela (integrada)

La rasterización sí se paralelizó por fotogramas en
`tools/raster.py`: procesos con fork que heredan la lista de dibujo
y reciben solo el índice, orden fijado por el nombre de archivo,
fallback secuencial si un trabajador falla o no completa fotogramas
en el timeout, y PNG con `compress_level=1` (píxeles idénticos,
intermedio algo mayor). Misma escena y 120 fotogramas de arriba:

| Configuración | Rasterización | Nota |
|---|---|---|
| Secuencial (antes) | 46.99 / 45.89 s | PNG nivel 6 |
| 2 trabajadores | 32.87 s | PNG nivel 6 |
| 4 trabajadores | 34.55 s | CPU compartida: peor que 2 |
| Secuencial + PNG nivel 1 | 43.98 s | píxeles idénticos |
| **2 trabajadores + PNG nivel 1** | **31.64 / 32.04 s** | defecto actual |
| 4 trabajadores + PNG nivel 1 | 33.73 s | `--workers 4` opcional |
| ffmpeg desde PNG | 5.83 s | sin cambio |

Aceleración de la etapa: 46.9 → 31.8 s de media, **1.47×**; sobre el
total estimado de la primera medición (68.8 s) baja a ≈53.7 s,
**1.28×**. La VM comparte CPU (4 vCPU nominales), por eso 4
trabajadores no supera a 2 aquí; en núcleos reales libres
`--workers 4` puede rendir más. Memoria: RSS máximo del proceso
hijo ≈215 MB en todas las configuraciones (los trabajadores heredan
la lista por fork, sin copiarla por fotograma). Salida verificada:
hashes idénticos entre secuencial y paralelo antes del cambio de
compresión, y píxeles idénticos después en fotogramas de muestra.

Perfil de la rasterización (20 fotogramas): redimensionado LANCZOS
≈41%, dibujo de polígonos ≈47%, guardado PNG ≈20% (solapado).
Evaluado y **no** cambiado por defecto:

- Supermuestreo ×1 (`--ss 1`): 10.58 s con 2 trabajadores, pero
  7.7–8.1% de píxeles distintos y aliasing visible; es otra calidad.
- Redimensionado BOX en vez de LANCZOS: ≈3.6× más rápido en esa
  etapa, pero cambia el antialias; queda como decisión de calidad.
- Evitar el PNG intermedio: el guardado es ~20% de la etapa, pero
  un pipe crudo ordenado a ffmpeg pierde el paralelismo o exige
  mover ~6 MB por fotograma entre procesos; no compensa por ahora.
