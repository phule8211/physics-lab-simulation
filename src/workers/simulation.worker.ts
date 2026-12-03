import { Point2D } from '../data/vectorDesigns';
import {
  CadMotionMetricsOptions,
  VectorToolpath,
  parseDxfToVectorToolpath,
  parseSvgToVectorToolpath,
} from '../utils/cadParser';
import {
  EngravingDepthMapManager,
  generatePolygonHatch,
} from '../utils/engravingEngine';
import { LaserPhysicsResult } from '../utils/laserPhysicsEngine';
import {
  MaterialTestGridConfig,
  MaterialTestGridResult,
  generateMaterialTestGrid,
} from '../utils/testGridGenerator';

export type SimulationWorkerTask =
  | {
      type: 'RUN_TEST_GRID';
      payload: { config: MaterialTestGridConfig };
    }
  | {
      type: 'BUILD_RASTER_HATCH';
      payload: {
        polygons: Point2D[][];
        angleDeg: number;
        lineIntervalMm: number;
        crossHatch?: boolean;
      };
    }
  | {
      type: 'PARSE_CAD_DOCUMENT';
      payload: {
        format: 'SVG' | 'DXF';
        content: string;
        fileName: string;
        unitlessIsMm?: boolean;
        motion?: CadMotionMetricsOptions;
      };
    }
  | {
      type: 'COMPUTE_PHYSICS_DEPTH_BUFFER';
      payload: {
        strokes: Array<{ u1: number; v1: number; u2: number; v2: number }>;
        physics: LaserPhysicsResult;
        workpieceSizeMm?: number;
        resolution?: number;
        maxDepthMm?: number;
        stepRatio?: number;
      };
    };

export type SimulationWorkerRequest = SimulationWorkerTask & {
  id: number;
};

export interface SimulationWorkerResponse {
  id: number;
  ok: boolean;
  durationMs: number;
  result?:
    | MaterialTestGridResult
    | Point2D[][]
    | VectorToolpath
    | Float32Array;
  error?: string;
}

export function executeSimulationTask(
  task: SimulationWorkerTask
): MaterialTestGridResult | Point2D[][] | VectorToolpath | Float32Array {
  switch (task.type) {
    case 'RUN_TEST_GRID':
      return generateMaterialTestGrid(task.payload.config);

    case 'BUILD_RASTER_HATCH': {
      const { polygons, angleDeg, lineIntervalMm, crossHatch = false } = task.payload;
      const allLines: Point2D[][] = [];
      for (let i = 0; i < polygons.length; i++) {
        const hatched = generatePolygonHatch(
          polygons[i],
          angleDeg,
          lineIntervalMm,
          crossHatch
        );
        for (let j = 0; j < hatched.length; j++) {
          allLines.push(hatched[j]);
        }
      }
      return allLines;
    }

    case 'PARSE_CAD_DOCUMENT': {
      const { format, content, fileName, unitlessIsMm, motion } = task.payload;
      return format === 'DXF'
        ? parseDxfToVectorToolpath(content, fileName, { motion })
        : parseSvgToVectorToolpath(content, fileName, { unitlessIsMm, motion });
    }

    case 'COMPUTE_PHYSICS_DEPTH_BUFFER': {
      const {
        strokes,
        physics,
        workpieceSizeMm = 100,
        resolution = 256,
        maxDepthMm = 2.0,
        stepRatio = 0.5,
      } = task.payload;
      const mgr = new EngravingDepthMapManager(resolution, maxDepthMm);
      for (let i = 0; i < strokes.length; i++) {
        const s = strokes[i];
        mgr.stampPhysicsStroke(
          s.u1,
          s.v1,
          s.u2,
          s.v2,
          physics,
          workpieceSizeMm,
          stepRatio
        );
      }
      return mgr.buffer;
    }
  }
}

interface WorkerScopeLike {
  onmessage: ((event: MessageEvent<SimulationWorkerRequest>) => void) | null;
  postMessage: (message: SimulationWorkerResponse, transfer?: Transferable[]) => void;
}

if (typeof self !== 'undefined' && typeof (self as unknown as WorkerScopeLike).postMessage === 'function') {
  const workerSelf = self as unknown as WorkerScopeLike;
  workerSelf.onmessage = (event: MessageEvent<SimulationWorkerRequest>) => {
    const req = event.data;
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    try {
      const result = executeSimulationTask(req);
      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const durationMs = Math.max(0, t1 - t0);
      const response: SimulationWorkerResponse = {
        id: req.id,
        ok: true,
        durationMs,
        result,
      };
      if (result instanceof Float32Array && result.buffer) {
        workerSelf.postMessage(response, [result.buffer]);
      } else {
        workerSelf.postMessage(response);
      }
    } catch (err) {
      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const durationMs = Math.max(0, t1 - t0);
      workerSelf.postMessage({
        id: req.id,
        ok: false,
        durationMs,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  };
}
