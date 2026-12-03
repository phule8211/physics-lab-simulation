import { Point2D } from '../data/vectorDesigns';
import { recordWorkerMetrics } from '../components/3d/PerformanceTracker';
import { CadMotionMetricsOptions, VectorToolpath } from './cadParser';
import { LaserPhysicsResult } from './laserPhysicsEngine';
import { MaterialTestGridConfig, MaterialTestGridResult } from './testGridGenerator';
import {
  SimulationWorkerResponse,
  SimulationWorkerTask,
  executeSimulationTask,
} from '../workers/simulation.worker';

export interface WorkerExecutionResult<T> {
  data: T;
  durationMs: number;
  executedInWorker: boolean;
}

interface PendingJob {
  label: string;
  resolve: (value: WorkerExecutionResult<unknown>) => void;
  reject: (err: Error) => void;
}

let workerInstance: Worker | null = null;
let workerFailed = false;
let nextRequestId = 1;
const pendingJobs = new Map<number, PendingJob>();

function getTaskLabel(task: SimulationWorkerTask): string {
  switch (task.type) {
    case 'RUN_TEST_GRID':
      return `Grid ${task.payload.config.rows}x${task.payload.config.cols}`;
    case 'BUILD_RASTER_HATCH':
      return `Hatch (${task.payload.polygons.length} poly)`;
    case 'PARSE_CAD_DOCUMENT':
      return `CAD ${task.payload.format}`;
    case 'COMPUTE_PHYSICS_DEPTH_BUFFER':
      return `Depth (${task.payload.strokes.length} seg)`;
  }
}

export function isWebWorkerSupported(): boolean {
  return (
    !workerFailed &&
    typeof window !== 'undefined' &&
    typeof Worker !== 'undefined'
  );
}

function getOrCreateWorker(): Worker | null {
  if (!isWebWorkerSupported()) return null;
  if (workerInstance) return workerInstance;

  try {
    const worker = new Worker(
      new URL('../workers/simulation.worker.ts', import.meta.url),
      { type: 'module' }
    );

    worker.onmessage = (event: MessageEvent<SimulationWorkerResponse>) => {
      const msg = event.data;
      const pending = pendingJobs.get(msg.id);
      if (!pending) return;
      pendingJobs.delete(msg.id);

      recordWorkerMetrics(pending.label, msg.durationMs);
      if (msg.ok) {
        pending.resolve({
          data: msg.result,
          durationMs: msg.durationMs,
          executedInWorker: true,
        });
      } else {
        pending.reject(new Error(msg.error || 'Simulation worker execution failed'));
      }
    };

    worker.onerror = () => {
      workerFailed = true;
      workerInstance = null;
      for (const [id, job] of pendingJobs.entries()) {
        pendingJobs.delete(id);
        job.reject(new Error('Web Worker terminated unexpectedly'));
      }
    };

    workerInstance = worker;
    return workerInstance;
  } catch {
    workerFailed = true;
    return null;
  }
}

export function terminateSimulationWorker(): void {
  if (workerInstance) {
    workerInstance.terminate();
    workerInstance = null;
  }
  pendingJobs.clear();
}

function runSyncFallback<T>(task: SimulationWorkerTask): WorkerExecutionResult<T> {
  const label = getTaskLabel(task);
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const data = executeSimulationTask(task) as T;
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const durationMs = Math.max(0, t1 - t0);
  recordWorkerMetrics(`${label} (Sync)`, durationMs);
  return {
    data,
    durationMs,
    executedInWorker: false,
  };
}

/**
 * Runs a heavy simulation task in a dedicated Vite Web Worker in browsers,
 * with automatic seamless synchronous fallback in Node/headless test runners.
 */
export async function runInSimulationWorker<T>(
  task: SimulationWorkerTask
): Promise<WorkerExecutionResult<T>> {
  const worker = getOrCreateWorker();
  if (!worker) {
    return runSyncFallback<T>(task);
  }

  const id = nextRequestId++;
  const label = getTaskLabel(task);

  try {
    return await new Promise<WorkerExecutionResult<T>>((resolve, reject) => {
      pendingJobs.set(id, {
        label,
        resolve: resolve as (v: WorkerExecutionResult<unknown>) => void,
        reject,
      });
      worker.postMessage({ ...task, id });
    });
  } catch {
    // Graceful synchronous recovery if worker runtime fails mid-flight
    return runSyncFallback<T>(task);
  }
}

export function runMaterialTestGridAsync(
  config: MaterialTestGridConfig
): Promise<WorkerExecutionResult<MaterialTestGridResult>> {
  return runInSimulationWorker<MaterialTestGridResult>({
    type: 'RUN_TEST_GRID',
    payload: { config },
  });
}

export function buildRasterHatchAsync(
  polygons: Point2D[][],
  angleDeg: number,
  lineIntervalMm: number,
  crossHatch = false
): Promise<WorkerExecutionResult<Point2D[][]>> {
  return runInSimulationWorker<Point2D[][]>({
    type: 'BUILD_RASTER_HATCH',
    payload: { polygons, angleDeg, lineIntervalMm, crossHatch },
  });
}

export function parseCadDocumentAsync(params: {
  format: 'SVG' | 'DXF';
  content: string;
  fileName: string;
  unitlessIsMm?: boolean;
  motion?: CadMotionMetricsOptions;
}): Promise<WorkerExecutionResult<VectorToolpath>> {
  return runInSimulationWorker<VectorToolpath>({
    type: 'PARSE_CAD_DOCUMENT',
    payload: params,
  });
}

export function computePhysicsDepthBufferAsync(params: {
  strokes: Array<{ u1: number; v1: number; u2: number; v2: number }>;
  physics: LaserPhysicsResult;
  workpieceSizeMm?: number;
  resolution?: number;
  maxDepthMm?: number;
  stepRatio?: number;
}): Promise<WorkerExecutionResult<Float32Array>> {
  return runInSimulationWorker<Float32Array>({
    type: 'COMPUTE_PHYSICS_DEPTH_BUFFER',
    payload: params,
  });
}
