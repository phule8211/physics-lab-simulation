/**
 * Unit & Integration Tests for Task 5:
 * 1. Custom Material validation (negative values, NaN/Infinity, Tm/Tv order, bounds)
 * 2. Custom Material JSON Export/Import & localStorage persistence (including corrupted JSON rejection)
 * 3. CRUD mutations via useLabStore + physics propagation into simulateLaserPhysics
 * 4. Smooth PCHIP spectral interpolation & AbsorptionCurvesChart dynamic series sync
 * 5. Machine Calibration Profile validation, optics scaling (f, M^2), and effective power sync
 */

import { describe, it, expect } from './testHarness';
import {
  CUSTOM_MATERIALS_STORAGE_KEY,
  exportCustomMaterialsToJson,
  importCustomMaterialsFromJson,
  interpolateAbsorptionPercentAtWavelength,
  loadCustomMaterialsFromStorage,
  saveCustomMaterialsToStorage,
  validateAndBuildCustomMaterial,
} from '../../src/utils/customMaterialRegistry';
import { validateAndBuildCalibrationProfile } from '../../src/utils/machineCalibrationRegistry';
import {
  BUILTIN_CALIBRATION_PROFILES,
  computeCalibratedBeamOptics,
} from '../../src/data/calibrationProfiles';
import { simulateLaserPhysics } from '../../src/utils/laserPhysicsEngine';
import { buildAbsorptionChartSeries } from '../../src/components/ui/AbsorptionCurvesChart';
import { useLabStore } from '../../src/store/useLabStore';
import type { MaterialItem } from '../../src/data/materialsConfig';

function makeValidMaterialPayload() {
  return {
    name: 'Polycarbonate Test Sheet',
    category: 'Phi kim hữu cơ' as const,
    color: '#14b8a6',
    metalness: 0.05,
    roughness: 0.25,
    opacity: 0.9,
    transparent: true,
    textureLabel: 'PC 2.5mm',
    description: 'Vật liệu test polycarbonate',
    plateThicknessMm: 2.5,
    densityKgM3: 1200,
    heatCapacityCp: 1250,
    thermalConductivityWPerMK: 0.2,
    meltingPointC: 155,
    vaporizationTempC: 420,
    vaporizationEnergyJPerMm3: 7.5,
    ablationThresholdFthJPerCm2: 2.0,
    absorptionByWavelength: {
      nm355: 0.85,
      nm532: 0.12,
      nm1064: 0.07,
      nm10600: 0.92,
    },
  };
}

function withMockLocalStorage(fn: (storeMap: Map<string, string>) => void): void {
  const map = new Map<string, string>();
  const prevStorage = (globalThis as any).localStorage;
  (globalThis as any).localStorage = {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => {
      map.set(k, String(v));
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => {
      map.clear();
    },
    key: (idx: number) => Array.from(map.keys())[idx] ?? null,
    get length() {
      return map.size;
    },
  };
  try {
    fn(map);
  } finally {
    if (prevStorage === undefined) {
      delete (globalThis as any).localStorage;
    } else {
      (globalThis as any).localStorage = prevStorage;
    }
  }
}

export function registerCustomMaterialsAndCalibrationTests(): void {
  describe('Custom Material Schema Validation & Boundary Rejection', () => {
    it('C1: Rejects negative, zero-positive, NaN, Infinity, and inconsistent thermal values', () => {
      const negDensity = validateAndBuildCustomMaterial({
        ...makeValidMaterialPayload(),
        densityKgM3: -650,
      });
      expect(negDensity.ok).toBe(false);
      expect(negDensity.errors.length).toBeGreaterThan(0);

      const nanCp = validateAndBuildCustomMaterial({
        ...makeValidMaterialPayload(),
        heatCapacityCp: NaN,
      });
      expect(nanCp.ok).toBe(false);

      const infConductivity = validateAndBuildCustomMaterial({
        ...makeValidMaterialPayload(),
        thermalConductivityWPerMK: Infinity,
      });
      expect(infConductivity.ok).toBe(false);

      const negThreshold = validateAndBuildCustomMaterial({
        ...makeValidMaterialPayload(),
        ablationThresholdFthJPerCm2: -0.5,
      });
      expect(negThreshold.ok).toBe(false);

      const absOutOfRange = validateAndBuildCustomMaterial({
        ...makeValidMaterialPayload(),
        absorptionByWavelength: { nm355: 1.25, nm532: -0.1, nm1064: 0.2, nm10600: 0.9 },
      });
      expect(absOutOfRange.ok).toBe(false);

      const invertedTemp = validateAndBuildCustomMaterial({
        ...makeValidMaterialPayload(),
        meltingPointC: 600,
        vaporizationTempC: 400,
      });
      expect(invertedTemp.ok).toBe(false);

      const badHex = validateAndBuildCustomMaterial({
        ...makeValidMaterialPayload(),
        color: 'not-a-hex',
      });
      expect(badHex.ok).toBe(false);
    });

    it('C2: Roundtrips JSON Export/Import cleanly and rejects corrupted/out-of-bounds JSON entries', () => {
      const validA = validateAndBuildCustomMaterial(makeValidMaterialPayload());
      expect(validA.ok).toBe(true);
      const validB = validateAndBuildCustomMaterial({
        ...makeValidMaterialPayload(),
        name: 'Brass C360 Alloy',
        category: 'Kim loại' as const,
        color: '#eab308',
        densityKgM3: 8500,
        heatCapacityCp: 380,
        thermalConductivityWPerMK: 115,
        meltingPointC: 885,
        vaporizationTempC: 2300,
        vaporizationEnergyJPerMm3: 48,
        ablationThresholdFthJPerCm2: 5.5,
        absorptionByWavelength: { nm355: 0.68, nm532: 0.42, nm1064: 0.32, nm10600: 0.05 },
      });
      expect(validB.ok).toBe(true);

      const exported = exportCustomMaterialsToJson([validA.material!, validB.material!]);
      const imported = importCustomMaterialsFromJson(exported);
      expect(imported.ok).toBe(true);
      expect(imported.rejectedCount).toBe(0);
      expect(imported.validMaterials.length).toBe(2);
      expect(imported.validMaterials[0].physics.densityKgM3).toBe(1200);
      expect(imported.validMaterials[1].physics.absorptionByWavelength.nm1064).toBeCloseTo(0.32, 1e-4);

      // Corrupted JSON syntax
      const badSyntax = importCustomMaterialsFromJson('{ invalid json :::');
      expect(badSyntax.ok).toBe(false);
      expect(badSyntax.errors.length).toBeGreaterThan(0);

      // Mixed batch containing negative & NaN entries (represented in JSON string or null/negative)
      const mixedPayload = JSON.stringify({
        schema: 'phanulab-custom-materials-v1',
        materials: [
          makeValidMaterialPayload(),
          { ...makeValidMaterialPayload(), name: 'Bad Negative', densityKgM3: -10 },
          { ...makeValidMaterialPayload(), name: 'Bad Null/NaN', heatCapacityCp: null },
        ],
      });
      const mixedResult = importCustomMaterialsFromJson(mixedPayload);
      expect(mixedResult.ok).toBe(false);
      expect(mixedResult.validMaterials.length).toBe(1);
      expect(mixedResult.rejectedCount).toBe(2);
    });

    it('C3: Persists custom materials in localStorage and filters out corrupted storage entries', () => {
      withMockLocalStorage((storageMap) => {
        const built = validateAndBuildCustomMaterial(makeValidMaterialPayload());
        expect(built.ok).toBe(true);
        saveCustomMaterialsToStorage([built.material!]);
        expect(storageMap.has(CUSTOM_MATERIALS_STORAGE_KEY)).toBe(true);

        const loaded = loadCustomMaterialsFromStorage();
        expect(loaded.length).toBe(1);
        expect(loaded[0].name).toBe('Polycarbonate Test Sheet');
        expect(loaded[0].physics.thermalConductivityWPerMK).toBeCloseTo(0.2, 1e-6);

        // Corrupt storage intentionally -> load safely returns empty list without throwing
        storageMap.set(CUSTOM_MATERIALS_STORAGE_KEY, '{corrupt json[');
        expect(loadCustomMaterialsFromStorage().length).toBe(0);
      });
    });
  });

  describe('AbsorptionCurvesChart Smooth Interpolation & Dynamic Series Update', () => {
    it('C4: PCHIP interpolation preserves exact measured 355/532/1064/10600nm points and stays within [0, 100]%', () => {
      const abs = { nm355: 0.88, nm532: 0.24, nm1064: 0.11, nm10600: 0.93 };
      expect(interpolateAbsorptionPercentAtWavelength(abs, 'Phi kim hữu cơ', 355)).toBeCloseTo(88, 0.01);
      expect(interpolateAbsorptionPercentAtWavelength(abs, 'Phi kim hữu cơ', 532)).toBeCloseTo(24, 0.01);
      expect(interpolateAbsorptionPercentAtWavelength(abs, 'Phi kim hữu cơ', 1064)).toBeCloseTo(11, 0.01);
      expect(interpolateAbsorptionPercentAtWavelength(abs, 'Phi kim hữu cơ', 10600)).toBeCloseTo(93, 0.01);

      for (const wl of [250, 420, 800, 1800, 3500, 7500, 11500]) {
        const y = interpolateAbsorptionPercentAtWavelength(abs, 'Phi kim hữu cơ', wl);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(100);
      }
    });

    it('C5: Updates AbsorptionCurvesChart series dynamically when custom materials are added or removed', () => {
      const baselineGroups = buildAbsorptionChartSeries({ customMaterials: [], curveMode: 'groups' });
      expect(baselineGroups.length).toBe(4);

      const customMat: MaterialItem = validateAndBuildCustomMaterial(makeValidMaterialPayload()).material!;
      const withCustomGroups = buildAbsorptionChartSeries({
        customMaterials: [customMat],
        curveMode: 'groups',
      });
      expect(withCustomGroups.length).toBe(5);
      const addedCurve = withCustomGroups.find((c) => c.id === customMat.id);
      expect(addedCurve).toBeDefined();
      expect(addedCurve!.isCustom).toBe(true);

      const pt10600 = addedCurve!.points.find((p) => p.wl === 10600);
      expect(pt10600).toBeDefined();
      expect(pt10600!.val).toBeCloseTo(92, 0.1);

      const fullLibrary = buildAbsorptionChartSeries({
        customMaterials: [customMat],
        curveMode: 'library',
      });
      expect(fullLibrary.length).toBe(7); // 6 built-in + 1 custom
    });
  });

  describe('Machine Calibration Profiles & Real-Time Physics Sync', () => {
    it('C6: Validates calibration bounds (rejects efficiency < 0.5, negative power, M^2 < 1, NaN, invalid ranges)', () => {
      const base = {
        machineId: 'CO2_LASER' as const,
        name: 'Test CO2 Cal',
        nominalPowerWatts: 60,
        powerEfficiencyFactor: 0.85,
        mSquared: 1.3,
        focalLengthMm: 63.5,
        workAreaMm: { xMax: 600, yMax: 400 },
        zStepMinMm: 0.1,
        speedRangeMmS: { min: 5, max: 500 },
        frequencyRangeKhz: { min: 5, max: 50 },
      };

      expect(validateAndBuildCalibrationProfile(base).ok).toBe(true);
      expect(validateAndBuildCalibrationProfile({ ...base, powerEfficiencyFactor: 0.4 }).ok).toBe(false);
      expect(validateAndBuildCalibrationProfile({ ...base, powerEfficiencyFactor: 1.05 }).ok).toBe(false);
      expect(validateAndBuildCalibrationProfile({ ...base, nominalPowerWatts: -10 }).ok).toBe(false);
      expect(validateAndBuildCalibrationProfile({ ...base, mSquared: 0.8 }).ok).toBe(false);
      expect(validateAndBuildCalibrationProfile({ ...base, zStepMinMm: NaN }).ok).toBe(false);
      expect(
        validateAndBuildCalibrationProfile({
          ...base,
          speedRangeMmS: { min: 300, max: 100 },
        }).ok
      ).toBe(false);
    });

    it('C7: Syncs calibrated effective power, M^2, and focal length f directly into laserPhysicsEngine', () => {
      const stdCo2 = BUILTIN_CALIBRATION_PROFILES.find((p) => p.id === 'co2_lab_standard')!;
      const aged60w = BUILTIN_CALIBRATION_PROFILES.find((p) => p.id === 'co2_60w_glass_aged15')!;

      const simStd = simulateLaserPhysics(60, 20, 10, 'CO2_LASER', 'WOOD', 'surface-engrave', {
        calibrationProfile: stdCo2,
      });
      const simAged = simulateLaserPhysics(60, 20, 10, 'CO2_LASER', 'WOOD', 'surface-engrave', {
        calibrationProfile: aged60w,
      });

      // Aged 60W tube with 0.85 efficiency delivers effective power P_eff = 51.0 W
      expect(simStd.effectivePowerWatts).toBeCloseTo(60, 0.01);
      expect(simAged.effectivePowerWatts).toBeCloseTo(51, 0.01);
      expect(simAged.powerEfficiencyFactor).toBeCloseTo(0.85, 1e-4);
      expect(simAged.energyDensityJPerMm).toBeCloseTo(51 / 20, 1e-3);

      // Longer focal length (63.5 vs 50.8mm) + higher M^2 (1.35 vs 1.2) produces wider beam waist w0
      const optStd = computeCalibratedBeamOptics(stdCo2);
      const optAged = computeCalibratedBeamOptics(aged60w);
      expect(optAged.beamWaistRadiusW0Mm).toBeGreaterThan(optStd.beamWaistRadiusW0Mm);
      expect(simAged.spotRadiusMm).toBeGreaterThan(simStd.spotRadiusMm);
      expect(simAged.actualDepthMm).toBeLessThan(simStd.actualDepthMm);
    });

    it('C8: Store CRUD (add/clone/update/delete custom material & selectCalibrationProfile) clamps & propagates cleanly', () => {
      withMockLocalStorage(() => {
        // Save initial store snapshot
        const prevCustomMats = useLabStore.getState().customMaterials;
        const prevSelected = useLabStore.getState().selectedMaterial;
        const prevActiveCals = { ...useLabStore.getState().activeCalibrationProfileIds };
        const prevP = useLabStore.getState().laserPowerWatts;

        const addRes = useLabStore.getState().addCustomMaterial(makeValidMaterialPayload());
        expect(addRes.ok).toBe(true);
        const createdId = addRes.material!.id;

        useLabStore.getState().setSelectedMaterial(createdId);
        expect(useLabStore.getState().selectedMaterial).toBe(createdId);

        const updRes = useLabStore.getState().updateCustomMaterial(createdId, {
          ...makeValidMaterialPayload(),
          name: 'Updated PC Sheet',
          plateThicknessMm: 4.0,
        });
        expect(updRes.ok).toBe(true);
        expect(updRes.material!.physics.plateThicknessMm).toBe(4.0);

        const cloneRes = useLabStore.getState().cloneMaterialAsCustom('WOOD');
        expect(cloneRes.ok).toBe(true);

        // Select UV 5W calibration when power was 45W -> store clamps laserPowerWatts <= 5W
        useLabStore.getState().setLaserPowerWatts(80);
        useLabStore.getState().selectCalibrationProfile('UV_LASER', 'uv_5w_ftheta_110');
        useLabStore.getState().setActiveTab('PHYSICS_PRINCIPLE');
        useLabStore.setState({ activeStationId: 'UV_LASER' });
        useLabStore.getState().selectCalibrationProfile('UV_LASER', 'uv_5w_ftheta_110');
        expect(useLabStore.getState().laserPowerWatts).toBeLessThanOrEqual(5);

        // Delete active custom material -> falls back safely to WOOD
        useLabStore.getState().setSelectedMaterial(createdId);
        useLabStore.getState().deleteCustomMaterial(createdId);
        expect(useLabStore.getState().selectedMaterial).toBe('WOOD');
        useLabStore.getState().deleteCustomMaterial(cloneRes.material!.id);

        // Restore store state cleanly for subsequent suites
        useLabStore.setState({
          customMaterials: prevCustomMats,
          selectedMaterial: prevSelected,
          activeCalibrationProfileIds: prevActiveCals,
          laserPowerWatts: prevP,
          activeStationId: null,
        });
      });
    });
  });
}

declare const process: any;
const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.replace(/\\/g, '/').endsWith('customMaterialsAndCalibration.test.ts');

if (isDirectRun) {
  import('./testHarness').then(async ({ clearSuites, runAllRegisteredSuites }) => {
    clearSuites();
    registerCustomMaterialsAndCalibrationTests();
    const results = await runAllRegisteredSuites();
    process.exit(results.success ? 0 : 1);
  });
}
