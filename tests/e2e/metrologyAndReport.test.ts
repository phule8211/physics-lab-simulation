/**
 * E2E Tests for Task 11: Virtual Metrology Microscope & Lab Report Exporter
 * 1. Optical Microscope FOV & Caliper Zoom Scaling Accuracy across 10x, 50x, 200x, 500x
 * 2. Cross-Section Profiler calculations (Laser taper angle / HAZ / Ra & Wet Etch undercut)
 * 3. RFC-4180 CSV export integrity (Session Metrology + full NxM Material Test Grid, UTF-8 BOM, escaping)
 * 4. Lab Report HTML generation & Session JSON Snapshot roundtrip validation
 * 5. Clean React render validation for OpticalMicroscopePanel, CrossSectionProfiler, LabReportExportPanel
 */

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from './testHarness';
import { BUILTIN_CALIBRATION_PROFILES } from '../../src/data/calibrationProfiles';
import { resolveMaterialItem } from '../../src/data/materialsConfig';
import { simulateLaserPhysics } from '../../src/utils/laserPhysicsEngine';
import { computeEtchKinetics } from '../../src/utils/chemistryEngine';
import { generateMaterialTestGrid } from '../../src/utils/testGridGenerator';
import {
  BASE_FOV_WIDTH_MM_AT_10X,
  MICROSCOPE_MAGNIFICATIONS,
  computeLaserCrossSectionMetrics,
  computeMicroscopeCalibration,
  computeWetEtchCrossSectionMetrics,
  measureCaliperDistance,
} from '../../src/utils/metrologyMath';
import {
  LabReportSnapshot,
  SessionJsonSnapshot,
  estimateEnergyAndCost,
  exportLabSessionToCsv,
  exportTestGridResultToCsv,
  generateLabReportHtml,
  parseSessionSnapshotJson,
  serializeSessionSnapshotToJson,
} from '../../src/utils/reportExporter';
import { OpticalMicroscopePanel } from '../../src/components/ui/inspection/OpticalMicroscopePanel';
import { CrossSectionProfiler } from '../../src/components/ui/inspection/CrossSectionProfiler';
import { LabReportExportPanel } from '../../src/components/ui/inspection/LabReportExportPanel';

function splitCsvRow(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells;
}

export function registerMetrologyAndReportTests(): void {
  describe('Virtual Metrology Microscope & Lab Report Exporter', () => {
    it('R1: Maintains exact Caliper zoom calibration invariance across 10x, 50x, 200x, and 500x', () => {
      const viewportW = 480;
      const viewportH = 300;
      const targetPhysicalUm = 150.0;

      const cal10 = computeMicroscopeCalibration(10, viewportW, viewportH);
      const cal50 = computeMicroscopeCalibration(50, viewportW, viewportH);
      const cal200 = computeMicroscopeCalibration(200, viewportW, viewportH);
      const cal500 = computeMicroscopeCalibration(500, viewportW, viewportH);

      expect(cal10.fovWidthMm).toBeCloseTo(BASE_FOV_WIDTH_MM_AT_10X, 0.001);
      expect(cal50.fovWidthUm).toBeCloseTo(1000, 0.1);
      expect(cal200.fovWidthUm).toBeCloseTo(250, 0.1);
      expect(cal500.fovWidthUm).toBeCloseTo(100, 0.1);

      // Fixed 96px span scales inversely with magnification (1000 -> 200 -> 50 -> 20 um)
      const mFixed10 = measureCaliperDistance({ x: 100, y: 150 }, { x: 196, y: 150 }, 10, viewportW, viewportH);
      const mFixed50 = measureCaliperDistance({ x: 100, y: 150 }, { x: 196, y: 150 }, 50, viewportW, viewportH);
      const mFixed200 = measureCaliperDistance({ x: 100, y: 150 }, { x: 196, y: 150 }, 200, viewportW, viewportH);
      const mFixed500 = measureCaliperDistance({ x: 100, y: 150 }, { x: 196, y: 150 }, 500, viewportW, viewportH);

      expect(mFixed10.distanceUm).toBeCloseTo(1000, 0.5);
      expect(mFixed50.distanceUm).toBeCloseTo(200, 0.2);
      expect(mFixed200.distanceUm).toBeCloseTo(50, 0.1);
      expect(mFixed500.distanceUm).toBeCloseTo(20, 0.05);

      // Measuring the same 150 um physical feature zoomed appropriately at all 4 objectives recovers 150.00 um
      for (const mag of MICROSCOPE_MAGNIFICATIONS) {
        const cal = computeMicroscopeCalibration(mag, viewportW, viewportH);
        const spanPx = targetPhysicalUm / cal.umPerPx;
        const meas = measureCaliperDistance(
          { x: 240 - spanPx / 2, y: 150 },
          { x: 240 + spanPx / 2, y: 150 },
          mag,
          viewportW,
          viewportH
        );
        expect(meas.distanceUm).toBeCloseTo(targetPhysicalUm, 0.15);
        expect(meas.distanceMm).toBeCloseTo(0.15, 0.0005);
      }
    });

    it('R2: Computes quantitative Laser Cross-Section Taper & Wet Etch Undercut profile accurately', () => {
      const sim = simulateLaserPhysics(45, 14, 20, 'CO2_LASER', 'ACRYLIC', 'CUT', {
        focalOffsetMm: 0,
        passes: 1,
      });
      const laserCs = computeLaserCrossSectionMetrics(sim);
      expect(laserCs.topWidthUm > 0).toBeTruthy();
      expect(laserCs.bottomWidthUm <= laserCs.topWidthUm).toBeTruthy();
      expect(laserCs.taperAngleDeg >= 0 && laserCs.taperAngleDeg < 45).toBeTruthy();

      const etch = computeEtchKinetics({
        materialId: 'SILICON',
        solutionId: 'HNO3_HF',
        concentrationPercent: 50,
        bathTempC: 40,
        immersionSeconds: 120,
        initialFeatureWidthUm: 100,
      });
      const wetCs = computeWetEtchCrossSectionMetrics(etch, 0.525);
      expect(wetCs.hazWidthUm).toBe(0);
      expect(wetCs.undercutUm > 0).toBeTruthy();
      expect(wetCs.topWidthUm > 100).toBeTruthy();
    });

    it('R3: Exports Session CSV & full Material Test Grid CSV cleanly with UTF-8 BOM and proper escaping', () => {
      const mat = resolveMaterialItem('ACRYLIC', []);
      const calProfile = BUILTIN_CALIBRATION_PROFILES[0];
      const sim = simulateLaserPhysics(45, 14, 20, 'CO2_LASER', 'ACRYLIC', 'CUT', {
        calibrationProfile: calProfile,
      });
      const cs = computeLaserCrossSectionMetrics(sim);
      const meas = measureCaliperDistance({ x: 200, y: 100 }, { x: 220, y: 100 }, 200, 480, 300, 'Đo "rãnh", mẫu #1');

      const snapshot: LabReportSnapshot = {
        generatedAtIso: '2026-12-03T14:00:00.000Z',
        appMode: 'engineering',
        machineId: 'CO2_LASER',
        machineName: 'Máy Cắt Laser CO2',
        wavelength: '10.6 µm',
        calibrationProfile: calProfile,
        material: mat,
        designName: 'Bánh răng, mẫu "chuẩn" Tiếng Việt',
        processMode: 'CUT',
        laserParams: { powerWatts: 45, speedMmS: 14, frequencyKhz: 20, focalOffsetMm: 0, passes: 1 },
        physics: sim,
        crossSection: cs,
        caliperMeasurements: [meas],
        sopSummary: {
          workflowId: 'CO2_LASER_CUT',
          score: 100,
          certified: true,
          activeFaults: [],
          violations: [],
          auditLog: [{ id: 'a1', kind: 'CERTIFIED', message: 'Đạt chuẩn 100/100', scoreAfter: 100, timestamp: 1 }],
        },
        energyAndCost: estimateEnergyAndCost(45, [[[-0.2, -0.2], [0.2, 0.2]]], 14, 1),
        lastProcessedJob: null,
      };

      // Session CSV check (special quotes, commas, Vietnamese chars)
      const sessionCsv = exportLabSessionToCsv(snapshot);
      expect(sessionCsv.startsWith('\uFEFF')).toBeTruthy();
      const lines = sessionCsv.slice(1).split('\r\n');
      const hdrCols = splitCsvRow(lines[0]);
      const dataCols = splitCsvRow(lines[1]);
      expect(hdrCols.length).toBe(dataCols.length);
      expect(dataCols[hdrCols.indexOf('design_name')]).toBe('Bánh răng, mẫu "chuẩn" Tiếng Việt');
      const lastCaliperCols = splitCsvRow(lines[lines.length - 1]);
      expect(lastCaliperCols[1]).toBe('Đo "rãnh", mẫu #1');

      // Test Grid CSV check (4x5 = 20 rows + 1 header = 21 rows, identical column count)
      const grid = generateMaterialTestGrid({
        machineId: 'CO2_LASER',
        materialId: 'ACRYLIC',
        mode: 'CUT',
        rows: 4,
        cols: 5,
        xAxisParam: 'speed',
        xMin: 10,
        xMax: 30,
        yMinPowerWatts: 20,
        yMaxPowerWatts: 80,
        fixedParamValue: 20,
        cellSizeMm: 8,
        cellGapMm: 2,
      });
      const gridCsv = exportTestGridResultToCsv(grid);
      expect(gridCsv.startsWith('\uFEFF')).toBeTruthy();
      const gridLines = gridCsv.slice(1).split('\r\n');
      expect(gridLines.length).toBe(21);
      const gridHeaderCols = splitCsvRow(gridLines[0]);
      expect(gridHeaderCols.includes('is_sweet_spot')).toBeTruthy();
      for (let i = 1; i < gridLines.length; i++) {
        expect(splitCsvRow(gridLines[i]).length).toBe(gridHeaderCols.length);
      }

      // Lab Report HTML check
      const html = generateLabReportHtml(snapshot);
      expect(html.includes('PHANULAB')).toBeTruthy();
      expect(html.includes('<svg')).toBeTruthy();
      expect(html.includes('Đo &quot;rãnh&quot;, mẫu #1')).toBeTruthy();
      expect(html.includes('100/100')).toBeTruthy();
    });

    it('R4: Serializes & validates Session JSON Snapshot roundtrip and renders Metrology panels cleanly', () => {
      const snap: SessionJsonSnapshot = {
        schemaVersion: 'phanulab-session-v1',
        exportedAtIso: '2026-12-03T14:00:00.000Z',
        appMode: 'engineering',
        activeStationId: 'UV_LASER',
        selectedMaterial: 'SILICON',
        processMode: 'CUT',
        currentDesignName: 'Wafer Micro-Array Tiếng Việt',
        currentToolpaths: [[[-0.1, -0.1], [0.1, -0.1], [0.1, 0.1], [-0.1, 0.1], [-0.1, -0.1]]],
        laserPowerWatts: 15,
        scanSpeedMmS: 30,
        pulseFrequencyKhz: 45,
        focalOffsetMm: 0,
        passes: 2,
        activeCalibrationProfileIds: { CO2_LASER: 'co2_80w_znse_2inch', UV_LASER: 'uv_15w_f160' },
        customMaterials: [],
        customCalibrationProfiles: [],
        operatorPPE: { gogglesWavelength: '355nm', gogglesODRating: 6, glovesESD: true },
        etchBathTempC: 35,
        etchConcentrationPercent: 50,
        etchTargetDurationSec: 120,
        etchFeatureWidthUm: 100,
        sopWorkflowId: 'UV_LASER_PROCESS',
        sopScore: 100,
        sopCertified: true,
        sopViolations: [],
        sopAuditLog: [],
        lastProcessedJob: null,
      };

      const jsonText = serializeSessionSnapshotToJson(snap);
      const parsed = parseSessionSnapshotJson(jsonText);
      expect(parsed.ok).toBe(true);
      if (parsed.ok) {
        expect(parsed.snapshot.currentDesignName).toBe('Wafer Micro-Array Tiếng Việt');
        expect(parsed.snapshot.laserPowerWatts).toBe(15);
        expect(parsed.snapshot.sopScore).toBe(100);
      }

      // Invalid schema/JSON rejection
      const badJson = parseSessionSnapshotJson('{not-json');
      expect(badJson.ok).toBe(false);
      const wrongVer = parseSessionSnapshotJson(JSON.stringify({ ...snap, schemaVersion: 'v0' }));
      expect(wrongVer.ok).toBe(false);

      // Render UI metrology sub-components without errors
      const calProfile = BUILTIN_CALIBRATION_PROFILES[0];
      const sim = simulateLaserPhysics(15, 30, 45, 'UV_LASER', 'SILICON', 'CUT');
      const cs = computeLaserCrossSectionMetrics(sim);
      const mat = resolveMaterialItem('SILICON', []);
      const reportSnap: LabReportSnapshot = {
        generatedAtIso: snap.exportedAtIso,
        appMode: 'engineering',
        machineId: 'UV_LASER',
        machineName: 'Laser UV',
        wavelength: '355 nm',
        calibrationProfile: calProfile,
        material: mat,
        designName: snap.currentDesignName,
        processMode: 'CUT',
        laserParams: { powerWatts: 15, speedMmS: 30, frequencyKhz: 45, focalOffsetMm: 0, passes: 2 },
        physics: sim,
        crossSection: cs,
        caliperMeasurements: [],
        sopSummary: {
          workflowId: 'UV_LASER_PROCESS',
          score: 100,
          certified: true,
          activeFaults: [],
          violations: [],
          auditLog: [],
        },
        energyAndCost: estimateEnergyAndCost(15, snap.currentToolpaths, 30, 2),
        lastProcessedJob: null,
      };

      const microHtml = renderToStaticMarkup(
        React.createElement(OpticalMicroscopePanel, {
          materialColor: mat.color,
          materialName: mat.name,
          kerfWidthMm: sim.kerfWidthMm,
          hazWidthUm: sim.hazWidthUm,
          roughnessRaUm: sim.surfaceRoughnessRaUm,
          edgeStatus: sim.edgeStatus,
          isCutThrough: sim.isCutThrough,
          measurements: [],
          onAddMeasurement: () => {},
          onRemoveMeasurement: () => {},
          onClearMeasurements: () => {},
        })
      );
      const profilerHtml = renderToStaticMarkup(
        React.createElement(CrossSectionProfiler, {
          laserMetrics: cs,
          materialId: 'SILICON',
          materialColor: mat.color,
        })
      );
      const exportHtml = renderToStaticMarkup(
        React.createElement(LabReportExportPanel, { reportSnapshot: reportSnap })
      );

      expect(microHtml.includes('Kính Hiển Vi Quang Học Ảo')).toBeTruthy();
      expect(profilerHtml.includes('Cross-Section Profiler')).toBeTruthy();
      expect(exportHtml.includes('Lab Report')).toBeTruthy();
    });
  });
}
