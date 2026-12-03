/**
 * Unit & Integration Tests for Task 8: Material Test Grid Generator & Simulator
 * 1. Matrix dimension clamping [2, 10] & linear interpolation (Power x Speed & Power x Frequency)
 * 2. Quantitative physics sweep & automatic Sweet Spot ranking
 * 3. VectorToolpath generation (TEST_CELLS squares + single-stroke GRID_LABELS)
 * 4. Per-cell GRBL & Marlin G-code generation & syntax validation
 * 5. Store integration for Test Grid modal state & parameter application
 */

import { describe, it, expect } from './testHarness';
import {
  exportTestGridToGcode,
  generateMaterialTestGrid,
  getDefaultTestGridRanges,
} from '../../src/utils/testGridGenerator';
import { cadToNormalizedPoint2D } from '../../src/utils/cadParser';
import { useLabStore } from '../../src/store/useLabStore';

export function registerTestGridTests(): void {
  describe('Material Test Grid Generator & Process Window Simulator', () => {
    it('T1: Generates NxM matrix with clamped dimensions [2,10] and exact linear interpolation (Power x Speed)', () => {
      const res = generateMaterialTestGrid({
        machineId: 'CO2_LASER',
        materialId: 'ACRYLIC',
        mode: 'through-cut',
        rows: 4,
        cols: 5,
        xAxisParam: 'speed',
        xMin: 10,
        xMax: 50,
        yMinPowerWatts: 20,
        yMaxPowerWatts: 80,
        fixedParamValue: 25,
        cellSizeMm: 8,
        cellGapMm: 2,
      });

      expect(res.rows).toBe(4);
      expect(res.cols).toBe(5);
      expect(res.cells.length).toBe(20);
      expect(res.grid.length).toBe(4);

      expect(res.yPowerValues[0]).toBeCloseTo(20, 0.01);
      expect(res.yPowerValues[1]).toBeCloseTo(40, 0.01);
      expect(res.yPowerValues[2]).toBeCloseTo(60, 0.01);
      expect(res.yPowerValues[3]).toBeCloseTo(80, 0.01);

      expect(res.xValues[0]).toBeCloseTo(10, 0.01);
      expect(res.xValues[2]).toBeCloseTo(30, 0.01);
      expect(res.xValues[4]).toBeCloseTo(50, 0.01);

      expect(res.grid[0][0].powerWatts).toBeCloseTo(20, 0.01);
      expect(res.grid[0][0].speedMmS).toBeCloseTo(10, 0.01);
      expect(res.grid[0][0].frequencyKhz).toBeCloseTo(25, 0.01);

      expect(res.grid[3][4].powerWatts).toBeCloseTo(80, 0.01);
      expect(res.grid[3][4].speedMmS).toBeCloseTo(50, 0.01);

      // Dimension clamping test [2..10]
      const clamped = generateMaterialTestGrid({
        machineId: 'CO2_LASER',
        materialId: 'WOOD',
        mode: 'through-cut',
        rows: 1,
        cols: 25,
        xAxisParam: 'speed',
        xMin: 5,
        xMax: 45,
        yMinPowerWatts: 15,
        yMaxPowerWatts: 65,
        fixedParamValue: 20,
        cellSizeMm: 6,
        cellGapMm: 2,
      });
      expect(clamped.rows).toBe(2);
      expect(clamped.cols).toBe(10);
      expect(clamped.cells.length).toBe(20);
    });

    it('T2: Interpolates Power x Frequency matrix with fixed scan speed', () => {
      const res = generateMaterialTestGrid({
        machineId: 'FIBER_LASER',
        materialId: 'STEEL',
        mode: 'surface-engrave',
        rows: 3,
        cols: 4,
        xAxisParam: 'frequency',
        xMin: 20,
        xMax: 80,
        yMinPowerWatts: 10,
        yMaxPowerWatts: 30,
        fixedParamValue: 120,
        cellSizeMm: 6,
        cellGapMm: 2,
      });

      expect(res.rows).toBe(3);
      expect(res.cols).toBe(4);
      expect(res.cells.length).toBe(12);
      expect(res.cells.every((c) => c.speedMmS === 120)).toBeTruthy();
      expect(res.grid[0][0].frequencyKhz).toBeCloseTo(20, 0.01);
      expect(res.grid[1][1].frequencyKhz).toBeCloseTo(40, 0.01);
      expect(res.grid[2][3].frequencyKhz).toBeCloseTo(80, 0.01);
      expect(res.grid[2][3].powerWatts).toBeCloseTo(30, 0.01);
    });

    it('T3: Automatically identifies optimal Sweet Spot and obeys monotonic ablation trend', () => {
      const res = generateMaterialTestGrid({
        machineId: 'CO2_LASER',
        materialId: 'ACRYLIC',
        mode: 'through-cut',
        rows: 5,
        cols: 5,
        xAxisParam: 'speed',
        xMin: 5,
        xMax: 80,
        yMinPowerWatts: 5,
        yMaxPowerWatts: 95,
        fixedParamValue: 20,
        cellSizeMm: 8,
        cellGapMm: 2,
      });

      const sweetSpots = res.cells.filter((c) => c.isSweetSpot);
      expect(res.sweetSpot !== null).toBeTruthy();
      expect(sweetSpots.length).toBe(1);
      expect(sweetSpots[0]).toBe(res.sweetSpot);
      expect(res.sweetSpot!.isAboveAblationThreshold).toBeTruthy();

      const maxQuality = Math.max(...res.cells.map((c) => c.qualityScore));
      expect(res.sweetSpot!.qualityScore).toBeCloseTo(maxQuality, 0.05);

      if (res.summary.cutThroughCount > 0) {
        expect(res.sweetSpot!.isCutThrough).toBeTruthy();
      }

      // Highest power at lowest speed produces >= depth than lowest power at highest speed
      const lowEnergyCell = res.grid[0][4];
      const highEnergyCell = res.grid[4][0];
      expect(highEnergyCell.actualDepthMm >= lowEnergyCell.actualDepthMm).toBeTruthy();
    });

    it('T4: Builds CAD VectorToolpath with TEST_CELLS squares, optional GRID_LABELS & 3D bed normalization', () => {
      const withLabels = generateMaterialTestGrid({
        machineId: 'CO2_LASER',
        materialId: 'WOOD',
        mode: 'through-cut',
        rows: 3,
        cols: 3,
        xAxisParam: 'speed',
        xMin: 10,
        xMax: 40,
        yMinPowerWatts: 20,
        yMaxPowerWatts: 70,
        fixedParamValue: 20,
        cellSizeMm: 10,
        cellGapMm: 2,
        includeLabels: true,
      });

      const cellPolys = withLabels.toolpath.polylines.filter((p) => p.layer === 'TEST_CELLS');
      const labelPolys = withLabels.toolpath.polylines.filter((p) => p.layer === 'GRID_LABELS');
      expect(cellPolys.length).toBe(9);
      expect(labelPolys.length > 0).toBeTruthy();
      expect(cellPolys[0].closed).toBeTruthy();
      expect(cellPolys[0].pointsMm.length).toBe(5);

      // Verify exact square side = cellSizeMm (10 mm)
      const xs = cellPolys[0].pointsMm.map((p) => p[0]);
      const ys = cellPolys[0].pointsMm.map((p) => p[1]);
      expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(10, 0.01);
      expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(10, 0.01);

      const bedPaths = cadToNormalizedPoint2D(withLabels.toolpath, 100);
      expect(bedPaths.length).toBe(withLabels.toolpath.polylines.length);

      const withoutLabels = generateMaterialTestGrid({
        machineId: 'CO2_LASER',
        materialId: 'WOOD',
        mode: 'through-cut',
        rows: 3,
        cols: 3,
        xAxisParam: 'speed',
        xMin: 10,
        xMax: 40,
        yMinPowerWatts: 20,
        yMaxPowerWatts: 70,
        fixedParamValue: 20,
        cellSizeMm: 10,
        cellGapMm: 2,
        includeLabels: false,
      });
      expect(withoutLabels.toolpath.polylines.length).toBe(9);
    });

    it('T5: Exports valid GRBL and Marlin G-code with per-cell distinct power S and feedrate F', () => {
      const defaults = getDefaultTestGridRanges('CO2_LASER', 'WOOD', 'through-cut');
      expect(defaults.yMaxPowerWatts > defaults.yMinPowerWatts).toBeTruthy();

      const grid = generateMaterialTestGrid({
        machineId: 'CO2_LASER',
        materialId: 'WOOD',
        mode: 'through-cut',
        rows: 2,
        cols: 3,
        xAxisParam: 'speed',
        xMin: 10,
        xMax: 30,
        yMinPowerWatts: 25,
        yMaxPowerWatts: 75,
        fixedParamValue: 20,
        cellSizeMm: 8,
        cellGapMm: 2,
      });

      const grbl = exportTestGridToGcode(grid, { firmware: 'GRBL', laserPowerScaleMax: 1000 });
      expect(grbl.validation.valid).toBeTruthy();
      expect(grbl.estimatedSeconds > 0).toBeTruthy();
      expect(grbl.gcode.includes('G21')).toBeTruthy();
      expect(grbl.gcode.includes('G90')).toBeTruthy();
      expect(grbl.gcode.includes('M2')).toBeTruthy();
      // 10 mm/s = F600, 30 mm/s = F1800
      expect(grbl.gcode.includes('F600')).toBeTruthy();
      expect(grbl.gcode.includes('F1800')).toBeTruthy();
      // Verify varying spindle power levels emitted across cells
      const sMatches = Array.from(grbl.gcode.matchAll(/M[34]\s+S(\d+)/g)).map((m) => Number(m[1]));
      const uniqueS = new Set(sMatches);
      expect(uniqueS.size >= 3).toBeTruthy();

      const marlin = exportTestGridToGcode(grid, { firmware: 'MARLIN' });
      expect(marlin.validation.valid).toBeTruthy();
      expect(marlin.gcode.includes('M84')).toBeTruthy();
    });

    it('T6: Integrates cleanly with useLabStore UI state and parameter setters', () => {
      const store = useLabStore.getState();
      store.setTestGridModalOpen(true);
      expect(useLabStore.getState().isTestGridModalOpen).toBe(true);

      const grid = generateMaterialTestGrid({
        machineId: 'CO2_LASER',
        materialId: 'ACRYLIC',
        mode: 'through-cut',
        rows: 3,
        cols: 3,
        xAxisParam: 'speed',
        xMin: 8,
        xMax: 24,
        yMinPowerWatts: 30,
        yMaxPowerWatts: 90,
        fixedParamValue: 20,
        cellSizeMm: 8,
        cellGapMm: 2,
      });

      const chosen = grid.sweetSpot ?? grid.cells[0];
      store.setLaserPowerWatts(chosen.powerWatts);
      store.setScanSpeedMmS(chosen.speedMmS);
      store.setPulseFrequencyKhz(chosen.frequencyKhz);
      store.setFocalOffsetMm(chosen.focalOffsetMm);
      store.setPasses(chosen.passes);

      const updated = useLabStore.getState();
      expect(updated.laserPowerWatts).toBeCloseTo(chosen.powerWatts, 0.1);
      expect(updated.scanSpeedMmS).toBeCloseTo(chosen.speedMmS, 0.1);

      const didClose = updated.closeActiveLabUI();
      expect(didClose).toBeTruthy();
      expect(useLabStore.getState().isTestGridModalOpen).toBe(false);
    });
  });
}
