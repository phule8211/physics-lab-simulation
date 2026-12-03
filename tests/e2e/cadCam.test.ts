/**
 * Unit & Integration Tests for Task 7:
 * 1. SVG Parser (<rect>, <circle>, <line>, <polyline>, <polygon>, <path>, transforms, physical units)
 * 2. DXF Parser (LINE, LWPOLYLINE, POLYLINE/VERTEX, CIRCLE, ARC, $INSUNITS, LAYER operation mapping)
 * 3. Bounding box sub-0.01mm precision, rapid/cutting metrics & acceleration-aware time estimation
 * 4. G-code Exporter (GRBL M4 & Marlin M3, multi-pass + Z-step down, syntax validation)
 * 5. Machine Recipe Exporter (JSON & CSV for LightBurn / EZCAD reference)
 */

import { describe, it, expect } from './testHarness';
import {
  cadToNormalizedPoint2D,
  parseDxfToVectorToolpath,
  parseSvgToVectorToolpath,
  transformCadToolpath,
  updateCadLayerOperation,
} from '../../src/utils/cadParser';
import {
  exportRecipeToCsv,
  exportRecipeToJson,
  exportToGcode,
  validateGcodeSyntax,
} from '../../src/utils/camExporter';
import { BUILTIN_CALIBRATION_PROFILES } from '../../src/data/calibrationProfiles';
import { simulateLaserPhysics } from '../../src/utils/laserPhysicsEngine';

export function registerCadCamTests(): void {
  describe('CAD Parser: SVG & ASCII DXF Geometric Precision (< 0.01 mm)', () => {
    it('G1: Parses SVG square, circle, polyline & path with < 0.01 mm bounding box accuracy', () => {
      // Square 40x40mm in a 100x100mm document
      const squareSvg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm" viewBox="0 0 100 100">
          <rect x="10" y="20" width="40" height="40" stroke="#ff0000" />
        </svg>
      `;
      const sqDoc = parseSvgToVectorToolpath(squareSvg, 'square.svg');
      expect(sqDoc.polylines.length).toBe(1);
      expect(sqDoc.bboxMm.widthMm).toBeCloseTo(40.0, 0.01);
      expect(sqDoc.bboxMm.heightMm).toBeCloseTo(40.0, 0.01);
      expect(sqDoc.cuttingLengthMm).toBeCloseTo(160.0, 0.05);

      // Circle radius 15mm -> exact 30.00 x 30.00 mm bounding box
      const circleSvg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="80mm" height="80mm" viewBox="0 0 80 80">
          <circle cx="40" cy="40" r="15" stroke="#0000ff" />
        </svg>
      `;
      const cirDoc = parseSvgToVectorToolpath(circleSvg, 'circle.svg');
      expect(cirDoc.polylines.length).toBe(1);
      expect(cirDoc.polylines[0].operation).toBe('ENGRAVE');
      expect(cirDoc.bboxMm.widthMm).toBeCloseTo(30.0, 0.01);
      expect(cirDoc.bboxMm.heightMm).toBeCloseTo(30.0, 0.01);
      expect(cirDoc.cuttingLengthMm).toBeCloseTo(2 * Math.PI * 15, 0.2);

      // Polyline + <g transform="translate(5,5) scale(2)"> -> triangle width 10*2=20mm, height 10*2=20mm
      const polySvg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm" viewBox="0 0 100 100">
          <g id="CUT_GROUP" transform="translate(5, 5) scale(2)">
            <polyline points="0,0 10,0 5,10" />
          </g>
        </svg>
      `;
      const polyDoc = parseSvgToVectorToolpath(polySvg, 'poly.svg');
      expect(polyDoc.bboxMm.widthMm).toBeCloseTo(20.0, 0.01);
      expect(polyDoc.bboxMm.heightMm).toBeCloseTo(20.0, 0.01);

      // Physical unit conversion: width="2in" -> 50.80 mm
      const inchSvg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="2in" height="1in" viewBox="0 0 2 1">
          <rect x="0" y="0" width="2" height="1" />
        </svg>
      `;
      const inchDoc = parseSvgToVectorToolpath(inchSvg, 'inch.svg');
      expect(inchDoc.bboxMm.widthMm).toBeCloseTo(50.8, 0.01);
      expect(inchDoc.bboxMm.heightMm).toBeCloseTo(25.4, 0.01);

      // SVG Path (M/L/Q/A/Z) parsing check
      const pathSvg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="60mm" height="60mm" viewBox="0 0 60 60">
          <path d="M 10 10 H 50 V 30 A 10 10 0 0140 40 L 10 40 Z" stroke="#ff0000" />
        </svg>
      `;
      const pathDoc = parseSvgToVectorToolpath(pathSvg, 'path.svg');
      expect(pathDoc.polylines.length).toBe(1);
      expect(pathDoc.polylines[0].closed).toBe(true);
      expect(pathDoc.bboxMm.widthMm).toBeCloseTo(40.0, 0.01);
      expect(pathDoc.bboxMm.heightMm).toBeCloseTo(30.0, 0.01);
    });

    it('G2: Parses ASCII DXF (LINE, LWPOLYLINE, POLYLINE/VERTEX, CIRCLE, ARC) with layer ops and < 0.01mm precision', () => {
      const sampleDxf = `0
SECTION
2
HEADER
9
$INSUNITS
70
4
0
ENDSEC
0
SECTION
2
TABLES
0
TABLE
2
LAYER
0
LAYER
2
CUT_OUTER
62
1
0
LAYER
2
ENGRAVE_TEXT
62
5
0
LAYER
2
SCORE_FOLD
62
3
0
ENDTAB
0
ENDSEC
0
SECTION
2
ENTITIES
0
LWPOLYLINE
8
CUT_OUTER
70
1
10
0
20
0
10
50
20
0
10
50
20
30
10
0
20
30
0
CIRCLE
8
ENGRAVE_TEXT
10
25
20
15
40
10
0
LINE
8
SCORE_FOLD
10
5
20
15
11
45
21
15
0
POLYLINE
8
ENGRAVE_TEXT
70
0
0
VERTEX
10
10
20
5
0
VERTEX
10
40
20
5
0
SEQEND
0
ARC
8
ENGRAVE_TEXT
10
25
20
15
40
5
50
0
51
180
0
ENDSEC
0
EOF`;

      const dxfDoc = parseDxfToVectorToolpath(sampleDxf, 'bracket.dxf');
      expect(dxfDoc.sourceFormat).toBe('DXF');
      expect(dxfDoc.polylines.length).toBe(5);
      expect(dxfDoc.layers.length).toBe(3);

      // Outer LWPOLYLINE rectangle is 50 x 30 mm
      expect(dxfDoc.bboxMm.widthMm).toBeCloseTo(50.0, 0.01);
      expect(dxfDoc.bboxMm.heightMm).toBeCloseTo(30.0, 0.01);

      const cutLayer = dxfDoc.layers.find((l) => l.name === 'CUT_OUTER');
      const engLayer = dxfDoc.layers.find((l) => l.name === 'ENGRAVE_TEXT');
      const scoreLayer = dxfDoc.layers.find((l) => l.name === 'SCORE_FOLD');
      expect(cutLayer?.operation).toBe('CUT');
      expect(engLayer?.operation).toBe('ENGRAVE');
      expect(scoreLayer?.operation).toBe('SCORE');

      // Layer operation reassignment updates polylines consistently
      const updated = updateCadLayerOperation(dxfDoc, 'SCORE_FOLD', 'ENGRAVE');
      expect(updated.layers.find((l) => l.name === 'SCORE_FOLD')?.operation).toBe('ENGRAVE');
    });

    it('G3: Re-centers origin cleanly, preserves scale and includes acceleration ramp time', () => {
      const sqSvg = `<svg width="100mm" height="100mm" viewBox="0 0 100 100"><rect x="20" y="20" width="40" height="40"/></svg>`;
      const parsed = parseSvgToVectorToolpath(sqSvg, 'sq.svg', {
        motion: { cuttingSpeedMmS: 40, rapidSpeedMmS: 160, accelerationMmS2: 1000 },
      });

      const centered = transformCadToolpath(parsed, { originMode: 'CENTER', scaleFactor: 1 });
      expect(centered.bboxMm.centerX).toBeCloseTo(0, 0.01);
      expect(centered.bboxMm.centerY).toBeCloseTo(0, 0.01);
      expect(centered.bboxMm.widthMm).toBeCloseTo(40, 0.01);

      const bottomLeft = transformCadToolpath(parsed, { originMode: 'BOTTOM_LEFT', scaleFactor: 1 });
      expect(bottomLeft.bboxMm.minX).toBeCloseTo(0, 0.01);
      expect(bottomLeft.bboxMm.minY).toBeCloseTo(0, 0.01);

      // Acceleration-aware time must strictly exceed pure L / v due to ramp-up + rapid moves
      const pureIdealTime = parsed.cuttingLengthMm / 40;
      expect(parsed.estimatedMachiningSeconds).toBeGreaterThan(pureIdealTime);

      const norm = cadToNormalizedPoint2D(centered, 100);
      expect(norm.length).toBe(1);
    });
  });

  describe('CAM Exporter: G-code Syntax & LightBurn/EZCAD Machine Recipe', () => {
    it('G4: Exports valid GRBL M4 & Marlin M3 G-code with feedrate mm/min, dynamic S, and Z-step passes', () => {
      const svg = `
        <svg width="100mm" height="100mm" viewBox="0 0 100 100">
          <rect x="0" y="0" width="40" height="30" stroke="#ff0000" />
          <circle cx="20" cy="15" r="5" stroke="#0000ff" />
        </svg>
      `;
      const doc = transformCadToolpath(parseSvgToVectorToolpath(svg, 'part.svg'), {
        originMode: 'CENTER',
      });

      const grblGcode = exportToGcode(doc, {
        firmware: 'GRBL',
        dynamicPowerM4: true,
        powerWatts: 45,
        nominalPowerWatts: 100,
        speedMmS: 20,
        passes: 3,
        zStepDownMm: 0.5,
        airAssistM8: true,
      });

      const check = validateGcodeSyntax(grblGcode);
      expect(check.valid).toBe(true);
      expect(check.hasG21).toBe(true);
      expect(check.hasG90).toBe(true);
      expect(check.hasLaserOn).toBe(true);
      expect(check.hasLaserOffM5).toBe(true);
      expect(check.errors.length).toBe(0);

      // Multi-pass Z-step commands (0 -> -0.5 -> -1 -> restore Z0)
      expect(grblGcode).toContain('M4 S0');
      expect(grblGcode).toContain('M8');
      expect(grblGcode).toContain('G0 Z-0.5');
      expect(grblGcode).toContain('G0 Z-1');
      expect(grblGcode).toContain('G0 Z0');
      expect(grblGcode).toContain('F1200'); // 20 mm/s = 1200 mm/min for CUT layer
      expect(grblGcode).toContain('M5');
      expect(grblGcode).toContain('M2');

      const marlinGcode = exportToGcode(doc, {
        firmware: 'MARLIN',
        dynamicPowerM4: false,
        powerWatts: 30,
        nominalPowerWatts: 60,
        speedMmS: 15,
      });
      const marlinCheck = validateGcodeSyntax(marlinGcode);
      expect(marlinCheck.valid).toBe(true);
      expect(marlinGcode).toContain('M3 S0');
      expect(marlinGcode).toContain('M84');
    });

    it('G5: Exports structured JSON and CSV recipes compatible with LightBurn and EZCAD parameters', () => {
      const dxf = `0\nSECTION\n2\nENTITIES\n0\nLINE\n8\nCUT\n10\n0\n20\n0\n11\n50\n21\n0\n0\nENDSEC\n0\nEOF`;
      const doc = parseDxfToVectorToolpath(dxf, 'sample.dxf');
      const cal = BUILTIN_CALIBRATION_PROFILES.find((p) => p.id === 'co2_60w_glass_aged15')!;
      const physics = simulateLaserPhysics(45, 12, 10, 'CO2_LASER', 'WOOD', 'through-cut', {
        calibrationProfile: cal,
        passes: 2,
      });

      const ctx = {
        doc,
        machineId: 'CO2_LASER' as const,
        calibrationProfile: cal,
        materialId: 'WOOD',
        materialName: 'Gỗ Dán Tự Nhiên (Plywood)',
        processMode: 'through-cut' as const,
        powerWatts: 45,
        speedMmS: 12,
        frequencyKhz: 10,
        passes: 2,
        focalOffsetMm: 0,
        zStepDownMm: 0.4,
        physics,
      };

      const jsonStr = exportRecipeToJson(ctx);
      const parsed = JSON.parse(jsonStr);
      expect(parsed.schema).toBe('phanulab-cam-recipe-v1');
      expect(parsed.machine.nominalPowerWatts).toBe(60);
      expect(parsed.machine.effectivePowerWatts).toBeCloseTo(45 * 0.85, 0.1);
      expect(parsed.processParameters.scanSpeedMmMin).toBe(720);
      expect(parsed.referenceSoftwareNotes.lightBurn).toContain('LightBurn');
      expect(parsed.referenceSoftwareNotes.ezCad).toContain('EZCAD');

      const csvStr = exportRecipeToCsv(ctx);
      expect(csvStr).toContain('Effective Power P_eff');
      expect(csvStr).toContain('Design Bounding Box W x H');
      expect(csvStr).toContain('LightBurn Quick Ref');
    });
  });
}

declare const process: any;
const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.replace(/\\/g, '/').endsWith('cadCam.test.ts');

if (isDirectRun) {
  import('./testHarness').then(async ({ clearSuites, runAllRegisteredSuites }) => {
    clearSuites();
    registerCadCamTests();
    const results = await runAllRegisteredSuites();
    process.exit(results.success ? 0 : 1);
  });
}
