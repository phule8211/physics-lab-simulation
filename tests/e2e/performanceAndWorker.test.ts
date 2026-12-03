/**
 * E2E Tests for Task 12: Web Worker Offloading, 3D Resource Caching, InstancedMesh & Telemetry
 * 1. Web Worker client execution + Node sync fallback across all 4 workloads
 * 2. Large CAD (> 5,000 segments DXF & SVG) parsing accuracy & performance via Worker client
 * 3. Shared Three.js geometry/material cache deduplication, InstancedMesh transforms & disposal
 * 4. PerformanceTracker worker telemetry & PerformanceStatsHUD render verification
 * 5. Cross-feature integration: Test Grid Worker -> Physics -> CAM G-code -> Metrology -> Report
 */

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { describe, it, expect } from './testHarness';
import {
  livePerformanceMetrics,
  recordWorkerMetrics,
} from '../../src/components/3d/PerformanceTracker';
import {
  disposeSharedThreeResources,
  getSharedBasicMaterial,
  getSharedBoxGeometry,
  getSharedCylinderGeometry,
  getSharedLineBasicMaterial,
  getSharedPlaneGeometry,
  getSharedResourceStats,
  getSharedSphereGeometry,
  getSharedStandardMaterial,
  getSharedTorusGeometry,
  setInstanceTransforms,
} from '../../src/components/3d/utils/sharedThreeResources';
import { useLabStore } from '../../src/store/useLabStore';
import { PerformanceStatsHUD } from '../../src/components/ui/PerformanceStatsHUD';
import { BUILTIN_CALIBRATION_PROFILES } from '../../src/data/calibrationProfiles';
import { resolveMaterialItem } from '../../src/data/materialsConfig';
import { Point2D } from '../../src/data/vectorDesigns';
import { exportToGcode, validateGcodeSyntax } from '../../src/utils/camExporter';
import { computeEtchKinetics } from '../../src/utils/chemistryEngine';
import { simulateLaserPhysics } from '../../src/utils/laserPhysicsEngine';
import { computeLaserCrossSectionMetrics } from '../../src/utils/metrologyMath';
import {
  LabReportSnapshot,
  estimateEnergyAndCost,
  generateLabReportHtml,
} from '../../src/utils/reportExporter';
import {
  buildRasterHatchAsync,
  computePhysicsDepthBufferAsync,
  isWebWorkerSupported,
  parseCadDocumentAsync,
  runMaterialTestGridAsync,
} from '../../src/utils/simulationWorkerClient';
import { evaluatePreFireSafetyGate } from '../../src/utils/sopEngine';
import { generateMaterialTestGrid } from '../../src/utils/testGridGenerator';

function buildLargeDxf(segmentCount: number): string {
  const lines: string[] = [
    '0', 'SECTION',
    '2', 'HEADER',
    '9', '$INSUNITS',
    '70', '4', // millimeters
    '0', 'ENDSEC',
    '0', 'SECTION',
    '2', 'ENTITIES',
  ];

  const cols = 100;
  for (let i = 0; i < segmentCount; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const x1 = c * 1.2;
    const y1 = r * 1.2;
    const x2 = x1 + 0.9;
    const y2 = y1 + 0.6;
    lines.push(
      '0', 'LINE',
      '8', i % 5 === 0 ? 'ENGRAVE_TEXT' : 'CUT_OUTER',
      '62', i % 5 === 0 ? '4' : '1',
      '10', x1.toFixed(3),
      '20', y1.toFixed(3),
      '11', x2.toFixed(3),
      '21', y2.toFixed(3)
    );
  }

  lines.push('0', 'ENDSEC', '0', 'EOF');
  return lines.join('\n');
}

function buildLargeSvg(segmentCount: number): string {
  const chunks: string[] = [
    '<svg xmlns="http://www.w3.org/2000/svg" width="150mm" height="150mm" viewBox="0 0 150 150">',
    '<g id="CUT_GRID" stroke="#ef4444">',
  ];
  const cols = 100;
  for (let i = 0; i < segmentCount; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const x1 = (c * 1.2).toFixed(2);
    const y1 = (r * 1.2).toFixed(2);
    const x2 = (c * 1.2 + 0.8).toFixed(2);
    const y2 = (r * 1.2 + 0.5).toFixed(2);
    chunks.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" />`);
  }
  chunks.push('</g></svg>');
  return chunks.join('');
}

export function registerPerformanceAndWorkerTests() {
  describe('Task 12: Web Worker Offloading & Fallback Execution', () => {
    it('detects non-browser test environment and executes sync fallback deterministically', async () => {
      expect(isWebWorkerSupported()).toBe(false);

      const beforeJobs = livePerformanceMetrics.workerJobsCompleted;
      const gridRes = await runMaterialTestGridAsync({
        machineId: 'CO2_LASER',
        materialId: 'ACRYLIC',
        mode: 'CUT',
        rows: 5,
        cols: 6,
        xAxisParam: 'speed',
        xMin: 10,
        xMax: 80,
        yMinPowerWatts: 20,
        yMaxPowerWatts: 90,
        fixedParamValue: 20,
        cellSizeMm: 8,
        cellGapMm: 2,
      });

      const directRes = generateMaterialTestGrid({
        machineId: 'CO2_LASER',
        materialId: 'ACRYLIC',
        mode: 'CUT',
        rows: 5,
        cols: 6,
        xAxisParam: 'speed',
        xMin: 10,
        xMax: 80,
        yMinPowerWatts: 20,
        yMaxPowerWatts: 90,
        fixedParamValue: 20,
        cellSizeMm: 8,
        cellGapMm: 2,
      });

      expect(gridRes.executedInWorker).toBe(false);
      expect(gridRes.durationMs).toBeGreaterThanOrEqual(0);
      expect(gridRes.data.cells.length).toBe(30);
      expect(gridRes.data.summary.totalCells).toBe(directRes.summary.totalCells);
      expect(livePerformanceMetrics.workerJobsCompleted).toBeGreaterThan(beforeJobs);
      expect(livePerformanceMetrics.workerLastTaskLabel.includes('Grid 5x6')).toBe(true);
    });

    it('computes raster polygon hatching via worker client', async () => {
      const square: Point2D[] = [
        [-10, -10],
        [10, -10],
        [10, 10],
        [-10, 10],
        [-10, -10],
      ];
      const hatchRes = await buildRasterHatchAsync([square], 45, 0.5, true);
      expect(hatchRes.data.length).toBeGreaterThan(20);
      expect(hatchRes.data[0].length).toBe(2);
    });

    it('parses > 5,000-segment DXF and SVG CAD files accurately through worker client', async () => {
      const dxfContent = buildLargeDxf(5500);
      const dxfRes = await parseCadDocumentAsync({
        format: 'DXF',
        content: dxfContent,
        fileName: 'heavy_5500_segments.dxf',
      });

      expect(dxfRes.data.sourceFormat).toBe('DXF');
      expect(dxfRes.data.polylines.length).toBe(5500);
      expect(dxfRes.data.layers.length).toBeGreaterThanOrEqual(2);
      expect(dxfRes.data.cuttingLengthMm).toBeGreaterThan(5000);
      expect(dxfRes.durationMs).toBeLessThan(5000);

      const svgContent = buildLargeSvg(5200);
      const svgRes = await parseCadDocumentAsync({
        format: 'SVG',
        content: svgContent,
        fileName: 'heavy_5200_segments.svg',
      });

      expect(svgRes.data.sourceFormat).toBe('SVG');
      expect(svgRes.data.polylines.length).toBe(5200);
      expect(svgRes.data.bboxMm.widthMm).toBeGreaterThan(50);
    });

    it('computes physics ablation depth Float32Array buffer via worker client', async () => {
      const sim = simulateLaserPhysics(75, 25, 25, 'CO2_LASER', 'WOOD', 'surface-engrave');
      const strokes = Array.from({ length: 40 }, (_, i) => ({
        u1: 0.1 + (i % 10) * 0.08,
        v1: 0.2 + Math.floor(i / 10) * 0.15,
        u2: 0.15 + (i % 10) * 0.08,
        v2: 0.25 + Math.floor(i / 10) * 0.15,
      }));

      const bufRes = await computePhysicsDepthBufferAsync({
        strokes,
        physics: sim,
        workpieceSizeMm: 100,
        resolution: 128,
        maxDepthMm: 2.0,
      });

      expect(bufRes.data instanceof Float32Array).toBe(true);
      expect(bufRes.data.length).toBe(128 * 128);
      let maxVal = 0;
      for (let i = 0; i < bufRes.data.length; i++) {
        if (bufRes.data[i] > maxVal) maxVal = bufRes.data[i];
      }
      expect(maxVal).toBeGreaterThan(0);
      expect(maxVal).toBeLessThanOrEqual(2.0);
    });
  });

  describe('Task 12: Shared 3D Resource Cache, InstancedMesh & Disposal', () => {
    it('deduplicates geometries and materials across repeated callers and cleanly disposes all', () => {
      disposeSharedThreeResources();
      expect(getSharedResourceStats()).toEqual({ geometries: 0, materials: 0 });

      // Simulate 20 ceramic bottles + 87 staircase balusters requesting shared primitives
      const boxes: THREE.BoxGeometry[] = [];
      const cyls: THREE.CylinderGeometry[] = [];
      const spheres: THREE.SphereGeometry[] = [];
      const toruses: THREE.TorusGeometry[] = [];
      const planes: THREE.PlaneGeometry[] = [];
      const stdMats: THREE.MeshStandardMaterial[] = [];

      for (let i = 0; i < 87; i++) {
        boxes.push(getSharedBoxGeometry(0.04, 0.02, 0.24));
        cyls.push(getSharedCylinderGeometry(0.009, 0.009, 0.9, 10));
        spheres.push(getSharedSphereGeometry(0.088, 20, 20));
        toruses.push(getSharedTorusGeometry(0.032, 0.008, 10, 18, Math.PI * 1.3));
        planes.push(getSharedPlaneGeometry(1, 1));
        stdMats.push(getSharedStandardMaterial('stair-baluster-iron', { color: '#18181b' }));
      }

      const basicMat = getSharedBasicMaterial('debug-basic', { color: '#00e5ff' });
      const lineMat = getSharedLineBasicMaterial('kerf-test', { color: '#f59e0b' });

      expect(boxes[0] === boxes[86]).toBe(true);
      expect(cyls[0] === cyls[86]).toBe(true);
      expect(spheres[0] === spheres[86]).toBe(true);
      expect(toruses[0] === toruses[86]).toBe(true);
      expect(planes[0] === planes[86]).toBe(true);
      expect(stdMats[0] === stdMats[86]).toBe(true);
      expect(basicMat).toBeDefined();
      expect(lineMat).toBeDefined();

      const stats = getSharedResourceStats();
      expect(stats.geometries).toBe(5);
      expect(stats.materials).toBe(3);

      disposeSharedThreeResources();
      expect(getSharedResourceStats()).toEqual({ geometries: 0, materials: 0 });
    });

    it('writes InstancedMesh matrices and updates bounding sphere without error', () => {
      const geo = getSharedBoxGeometry(1, 1, 1);
      const mat = getSharedStandardMaterial('instanced-test-mat', { color: '#f59e0b' });
      const transforms = Array.from({ length: 16 }, (_, idx) => ({
        position: [idx * 2, 0.5, -idx] as [number, number, number],
        rotation: [0, (idx * Math.PI) / 8, 0] as [number, number, number],
        scale: [1, 1 + idx * 0.05, 1] as [number, number, number],
        color: idx % 2 === 0 ? '#f59e0b' : '#06b6d4',
      }));

      const instancedMesh = new THREE.InstancedMesh(geo, mat, transforms.length);
      setInstanceTransforms(instancedMesh, transforms);

      expect(instancedMesh.count).toBe(16);
      expect(instancedMesh.boundingSphere).not.toBeNull();
      expect(instancedMesh.boundingSphere!.radius).toBeGreaterThan(5);

      const m = new THREE.Matrix4();
      instancedMesh.getMatrixAt(15, m);
      const pos = new THREE.Vector3();
      pos.setFromMatrixPosition(m);
      expect(pos.x).toBeCloseTo(30, 4);
      expect(pos.z).toBeCloseTo(-15, 4);

      instancedMesh.dispose();
      disposeSharedThreeResources();
    });
  });

  describe('Task 12: Telemetry HUD & End-to-End Pipeline Sanity', () => {
    it('records worker telemetry metrics and renders PerformanceStatsHUD markup', () => {
      const prevVisible = useLabStore.getState().isStatsVisible;
      useLabStore.setState({ isStatsVisible: true });
      try {
        recordWorkerMetrics('CAD DXF (5500 seg)', 18.4);
        expect(livePerformanceMetrics.workerLastDurationMs).toBe(18.4);
        expect(livePerformanceMetrics.workerLastTaskLabel).toBe('CAD DXF (5500 seg)');

        const html = renderToStaticMarkup(
          React.createElement(PerformanceStatsHUD, { forceVisible: true })
        );
        expect(html.includes('Worker Compute:')).toBe(true);
        expect(html.includes('18.4 ms')).toBe(true);
        expect(html.includes('CAD DXF (5500 seg)')).toBe(true);
      } finally {
        useLabStore.setState({ isStatsVisible: prevVisible });
      }
    });

    it('executes complete cross-feature pipeline: Worker TestGrid -> Physics -> CAM -> Metrology -> SOP -> Report', async () => {
      const gridRes = await runMaterialTestGridAsync({
        machineId: 'FIBER_LASER',
        materialId: 'STEEL',
        mode: 'ENGRAVE',
        rows: 4,
        cols: 4,
        xAxisParam: 'frequency',
        xMin: 20,
        xMax: 80,
        yMinPowerWatts: 15,
        yMaxPowerWatts: 45,
        fixedParamValue: 350,
        cellSizeMm: 6,
        cellGapMm: 2,
      });

      const targetCell = gridRes.data.sweetSpot ?? gridRes.data.cells[0];
      expect(targetCell).toBeDefined();

      const cal = BUILTIN_CALIBRATION_PROFILES.find((p) => p.machineId === 'FIBER_LASER');
      const physics = simulateLaserPhysics(
        targetCell.powerWatts,
        targetCell.speedMmS,
        targetCell.frequencyKhz,
        'FIBER_LASER',
        'STEEL',
        'surface-engrave',
        { calibrationProfile: cal }
      );
      expect(physics.fluenceJPerCm2).toBeGreaterThan(0);

      const gcode = exportToGcode(gridRes.data.toolpath, {
        firmware: 'GRBL',
        powerWatts: physics.effectivePowerWatts,
        speedMmS: targetCell.speedMmS,
      });
      const validation = validateGcodeSyntax(gcode);
      expect(validation.valid).toBe(true);

      const section = computeLaserCrossSectionMetrics(physics);
      expect(section.topWidthUm).toBeGreaterThan(0);

      const etch = computeEtchKinetics({
        materialId: 'SILICON',
        solutionId: 'HNO3_HF',
        concentrationPercent: 45,
        bathTempC: 40,
        immersionSeconds: 300,
        initialFeatureWidthUm: 100,
      });
      expect(etch.etchRateUmPerMin).toBeGreaterThan(0);
      expect(etch.verticalDepthUm).toBeGreaterThan(0);

      const sopGate = evaluatePreFireSafetyGate('FIBER_LASER', {
        machineId: 'FIBER_LASER',
        isAptomatOn: true,
        isCeilingLampsAptomatOn: true,
        machinePowerOn: true,
        isMachineRunning: false,
        isCuttingJob: false,
        chillerStatus: 'normal',
        chillerFlowRate: 4.5,
        isFumeExtractorOn: true,
        smokeDensity: 0,
        sampleTemperature: 25,
        operatorPPE: { gogglesWavelength: '1064nm', glovesESD: true },
        chemicalSafetyPpe: {
          glovesChemical: true,
          gogglesSplash: true,
          fumeHoodActive: true,
          calciumGluconateReady: true,
        },
        isWorkpieceClamped: true,
        focalOffsetMm: 0,
        hasRunFrameTest: true,
        isLidOpen: false,
        interlockTriggered: false,
        workstationCleaned: true,
        lensContaminationFactor: 0,
        mirrorMisalignmentMm: { dx: 0, dy: 0 },
        activeFaults: [],
        chemicalHasCriticalAlert: false,
        chemicalTotalMl: 0,
        etchBathTempC: 25,
        emergencyWashCompleted: true,
      });
      expect(sopGate.allowed).toBe(true);

      const calProfile = cal ?? BUILTIN_CALIBRATION_PROFILES[0];
      const matItem = resolveMaterialItem('STEEL', []);
      const reportSnapshot: LabReportSnapshot = {
        generatedAtIso: '2026-12-03T12:00:00.000Z',
        appMode: 'engineering',
        machineId: 'FIBER_LASER',
        machineName: 'Fiber Laser 1064nm',
        wavelength: '1064 nm',
        calibrationProfile: calProfile,
        material: matItem,
        designName: 'Task 12 E2E Validation Report',
        processMode: 'surface-engrave',
        laserParams: {
          powerWatts: targetCell.powerWatts,
          speedMmS: targetCell.speedMmS,
          frequencyKhz: targetCell.frequencyKhz,
          focalOffsetMm: 0,
          passes: 1,
        },
        physics,
        crossSection: section,
        caliperMeasurements: [],
        sopSummary: {
          workflowId: 'UV_LASER_PROCESS',
          score: 100,
          certified: true,
          activeFaults: [],
          violations: [],
          auditLog: [],
        },
        energyAndCost: estimateEnergyAndCost(
          targetCell.powerWatts,
          [[[-0.2, -0.2], [0.2, 0.2]]],
          targetCell.speedMmS,
          1
        ),
        lastProcessedJob: null,
      };
      const htmlReport = generateLabReportHtml(reportSnapshot);
      expect(htmlReport.includes('Task 12 E2E Validation Report')).toBe(true);
      expect(htmlReport.includes('Fiber Laser 1064nm')).toBe(true);
    });
  });
}
