// Renderizador paralelo de fotogramas usando node:worker_threads.
// Aprovecha que las funciones frame(t) de MotorSVG son puras y deterministas
// para repartir rangos de fotogramas entre múltiples hilos.
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

if (!isMainThread && workerData?.__motorSvgRenderWorker) {
  const { moduleUrl, exportName, start, end, fps } = workerData;
  const mod = await import(moduleUrl);
  const fn = mod[exportName];
  if (typeof fn !== 'function') {
    throw new Error(`Exportación "${exportName}" no encontrada en ${moduleUrl}`);
  }
  const chunk = [];
  for (let f = start; f < end; f++) {
    chunk.push(fn(f / fps));
  }
  parentPort.postMessage(chunk);
}

export async function renderFramesParallel({
  moduleUrl,
  exportName = 'frameDrawList',
  total,
  fps = 30,
  workers = Math.max(1, os.cpus().length),
} = {}) {
  if (!moduleUrl) throw new Error('moduleUrl es requerido');
  if (!(total >= 0)) throw new Error('total debe ser >= 0');
  if (total === 0) return [];

  const numWorkers = Math.min(Math.max(1, workers | 0), total);
  if (numWorkers === 1 || total < 4) {
    const mod = await import(moduleUrl);
    const fn = mod[exportName];
    const out = new Array(total);
    for (let f = 0; f < total; f++) out[f] = fn(f / fps);
    return out;
  }

  const selfUrl = new URL(import.meta.url).href;
  const chunkSize = Math.ceil(total / numWorkers);
  const tasks = [];

  for (let w = 0; w < numWorkers; w++) {
    const start = w * chunkSize;
    const end = Math.min(total, start + chunkSize);
    if (start >= end) break;
    tasks.push(
      new Promise((resolve, reject) => {
        const worker = new Worker(new URL(selfUrl), {
          workerData: {
            __motorSvgRenderWorker: true,
            moduleUrl,
            exportName,
            start,
            end,
            fps,
          },
        });
        worker.once('message', (chunk) => resolve({ start, chunk }));
        worker.once('error', reject);
        worker.once('exit', (code) => {
          if (code !== 0) reject(new Error(`Worker terminó con código ${code}`));
        });
      }),
    );
  }

  const results = await Promise.all(tasks);
  const frames = new Array(total);
  for (const { start, chunk } of results) {
    for (let i = 0; i < chunk.length; i++) {
      frames[start + i] = chunk[i];
    }
  }
  return frames;
}
