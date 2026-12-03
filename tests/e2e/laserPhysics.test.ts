/**
 * Unit Tests for Quantitative Gaussian & Thermal Laser Physics Engine
 * Verifies:
 * 1. Gaussian beam optics (Rayleigh length z_R, defocused beam waist w(z))
 * 2. Monotonicity under defocus (Delta z -> wider kerf, lower irradiance/fluence)
 * 3. Ablation threshold cutoff (F_abs < F_th -> depth = 0, insufficient_energy)
 * 4. Multi-pass accumulation with aspect-ratio & Rayleigh saturation
 * 5. CW vs Pulsed irradiance/fluence, wavelength absorptivity & edge states
 * 6. Unit consistency (mm, um, W, mm/s, J/cm^2) & bridge to engraving/shader
 */

import { describe, it, expect } from './testHarness';
import {
  MACHINE_OPTICAL_SPECS,
  MATERIAL_PHYSICAL_SPECS,
  computeRayleighLengthMm,
  computeGaussianSpotRadiusMm,
  computeThermalDiffusivityMm2PerS,
  simulateLaserPhysics,
} from '../../src/utils/laserPhysicsEngine';
import {
  EngravingDepthMapManager,
  deriveEngravingParamsFromPhysics,
} from '../../src/utils/engravingEngine';
import {
  buildShaderUniformOverridesFromPhysics,
  createEngravingShaderMaterial,
} from '../../src/components/3d/visual-effects/EngravingSurfaceShader';

export function registerLaserPhysicsTests(): void {
  describe('Quantitative Laser Physics: Gaussian Beam & Unit Consistency', () => {
    it('P1: Computes Rayleigh length z_R = pi * w0^2 / (M^2 * lambda) and w(z) accurately', () => {
      const w0 = 0.05; // mm
      const lambdaNm = 1064; // Fiber 1.064 um -> 0.001064 mm
      const m2 = 1.1;
      const expectedZr = (Math.PI * w0 * w0) / (m2 * (lambdaNm * 1e-6));
      const zr = computeRayleighLengthMm(w0, lambdaNm, m2);

      expect(zr).toBeCloseTo(expectedZr, 1e-6);
      expect(computeGaussianSpotRadiusMm(w0, 0, zr)).toBeCloseTo(w0, 1e-9);
      expect(computeGaussianSpotRadiusMm(w0, zr, zr)).toBeCloseTo(w0 * Math.SQRT2, 1e-6);
      expect(computeGaussianSpotRadiusMm(w0, -2.5, zr)).toBeCloseTo(
        computeGaussianSpotRadiusMm(w0, 2.5, zr),
        1e-9
      );
    });

    it('P2: Distinguishes CW (CO2) vs Pulsed (UV/Fiber) specs and physical units', () => {
      expect(MACHINE_OPTICAL_SPECS.CO2_LASER.operationMode).toBe('CW');
      expect(MACHINE_OPTICAL_SPECS.UV_LASER.operationMode).toBe('PULSED');
      expect(MACHINE_OPTICAL_SPECS.FIBER_LASER.operationMode).toBe('PULSED');

      // Check machine spec z_R internal consistency
      for (const spec of Object.values(MACHINE_OPTICAL_SPECS)) {
        const expectedZr = computeRayleighLengthMm(
          spec.beamWaferRadiusW0Mm,
          spec.wavelengthNm,
          spec.mSquared
        );
        expect(spec.rayleighLengthZrMm).toBeCloseTo(expectedZr, 0.01);
      }

      // Check thermal diffusivity alpha = k / (rho * cp) converted to mm^2/s (* 1e6)
      const steel = MATERIAL_PHYSICAL_SPECS.STEEL;
      const expectedAlphaMm2S = (steel.thermalConductivityWPerMK / (steel.densityKgM3 * steel.heatCapacityCp)) * 1e6;
      const computedAlpha = computeThermalDiffusivityMm2PerS(
        steel.thermalConductivityWPerMK,
        steel.densityKgM3,
        steel.heatCapacityCp
      );
      expect(computedAlpha).toBeCloseTo(expectedAlphaMm2S, 1e-6);

      // Check linear energy E_L = P / v and interaction time t_int = 2w(z) / v (in ms)
      const sim = simulateLaserPhysics(40, 20, 10, 'CO2_LASER', 'WOOD', 'surface-engrave', {
        focalOffsetMm: 1.5,
        passes: 1,
      });
      expect(sim.energyDensityJPerMm).toBeCloseTo(40 / 20, 1e-6);
      expect(sim.spotDiameterMm).toBeCloseTo(2 * sim.spotRadiusMm, 1e-4);
      expect(sim.interactionTimeMs).toBeCloseTo((sim.spotDiameterMm / 20) * 1000, 0.01);
    });
  });

  describe('Quantitative Laser Physics: Defocus Monotonicity & Ablation Threshold', () => {
    it('P3: Increasing focal offset |Delta z| strictly increases kerfWidth and decreases I0 & fluence (CW CO2)', () => {
      const offsets = [0, 1.0, 2.5, 5.0];
      const results = offsets.map((dz) =>
        simulateLaserPhysics(45, 25, 10, 'CO2_LASER', 'WOOD', 'through-cut', {
          focalOffsetMm: dz,
          passes: 1,
        })
      );

      for (let i = 1; i < results.length; i++) {
        const prev = results[i - 1];
        const curr = results[i];
        expect(curr.spotRadiusMm).toBeGreaterThan(prev.spotRadiusMm);
        expect(curr.kerfWidthMm).toBeGreaterThan(prev.kerfWidthMm);
        expect(curr.peakPowerDensityWPerCm2).toBeLessThan(prev.peakPowerDensityWPerCm2);
        expect(curr.fluenceJPerCm2).toBeLessThan(prev.fluenceJPerCm2);
        expect(curr.absorbedFluenceJPerCm2).toBeLessThan(prev.absorbedFluenceJPerCm2);
      }
    });

    it('P4: Increasing focal offset |Delta z| strictly increases kerfWidth and decreases I0 & fluence (Pulsed Fiber/UV)', () => {
      const fiberFocused = simulateLaserPhysics(35, 40, 50, 'FIBER_LASER', 'STEEL', 'surface-engrave', {
        focalOffsetMm: 0,
      });
      const fiberDefocused = simulateLaserPhysics(35, 40, 50, 'FIBER_LASER', 'STEEL', 'surface-engrave', {
        focalOffsetMm: 3.0,
      });

      expect(fiberDefocused.spotRadiusMm).toBeGreaterThan(fiberFocused.spotRadiusMm);
      expect(fiberDefocused.kerfWidthMm).toBeGreaterThan(fiberFocused.kerfWidthMm);
      expect(fiberDefocused.peakPowerDensityWPerCm2).toBeLessThan(fiberFocused.peakPowerDensityWPerCm2);
      expect(fiberDefocused.fluenceJPerCm2).toBeLessThan(fiberFocused.fluenceJPerCm2);

      const uvFocused = simulateLaserPhysics(5, 150, 40, 'UV_LASER', 'SILICON', 'surface-engrave', {
        focalOffsetMm: 0,
      });
      const uvDefocused = simulateLaserPhysics(5, 150, 40, 'UV_LASER', 'SILICON', 'surface-engrave', {
        focalOffsetMm: 2.0,
      });
      expect(uvDefocused.kerfWidthMm).toBeGreaterThan(uvFocused.kerfWidthMm);
      expect(uvDefocused.fluenceJPerCm2).toBeLessThan(uvFocused.fluenceJPerCm2);
    });

    it('P5: Sub-threshold fluence (F_abs < F_th) yields zero depth and insufficient_energy status', () => {
      // Zero / ultra-low power CO2 on Glass (high F_th = 4.2 J/cm^2) at fast speed
      const zeroPower = simulateLaserPhysics(0, 50, 10, 'CO2_LASER', 'WOOD', 'surface-engrave');
      expect(zeroPower.isAboveAblationThreshold).toBe(false);
      expect(zeroPower.actualDepthMm).toBe(0);
      expect(zeroPower.depthPerPassMm).toBe(0);
      expect(zeroPower.edgeStatus).toBe('insufficient_energy');
      expect(zeroPower.qualityRating).toBe('FAILED_UNCUT');

      // Low absorbed fluence below threshold on Acrylic via fast scan + severe defocus
      const subThreshold = simulateLaserPhysics(1.5, 450, 10, 'CO2_LASER', 'ACRYLIC', 'surface-engrave', {
        focalOffsetMm: 4.5,
      });
      expect(subThreshold.absorbedFluenceJPerCm2).toBeLessThan(subThreshold.ablationThresholdFthJPerCm2);
      expect(subThreshold.isAboveAblationThreshold).toBe(false);
      expect(subThreshold.actualDepthMm).toBe(0);
      expect(subThreshold.edgeStatus).toBe('insufficient_energy');
    });
  });

  describe('Quantitative Laser Physics: Multi-Pass Attenuation & Thermal Regimes', () => {
    it('P6: Increasing passes increases total depth monotonically with saturation attenuation', () => {
      const passCounts = [1, 2, 5, 10];
      const sims = passCounts.map((passes) =>
        simulateLaserPhysics(45, 35, 10, 'CO2_LASER', 'WOOD', 'through-cut', {
          passes,
          focalOffsetMm: 0,
        })
      );

      expect(sims[0].passAttenuationEfficiency).toBeCloseTo(1.0, 1e-6);

      for (let i = 1; i < sims.length; i++) {
        expect(sims[i].actualDepthMm).toBeGreaterThan(sims[i - 1].actualDepthMm);
        expect(sims[i].passAttenuationEfficiency).toBeLessThan(sims[i - 1].passAttenuationEfficiency);
        // Cumulative depth must be strictly less than linear N * singlePassDepth
        expect(sims[i].actualDepthMm).toBeLessThan(passCounts[i] * sims[0].actualDepthMm);
      }
    });

    it('P7: Reflectivity/transmission blocking (CO2 on Steel, Fiber on Glass) vs cold UV ablation vs thermal damage', () => {
      // CO2 10.6 um reflects strongly off bare Stainless Steel (A = 0.04) -> effectively no cut
      const co2Steel = simulateLaserPhysics(60, 20, 10, 'CO2_LASER', 'STEEL', 'through-cut');
      expect(co2Steel.actualDepthMm).toBe(0);
      expect(co2Steel.edgeStatus).toBe('insufficient_energy');
      expect(co2Steel.qualityRating).toBe('FAILED_UNCUT');

      // Fiber 1.064 um passes transparently through Borosilicate Glass (A = 0.02) -> no ablation
      const fiberGlass = simulateLaserPhysics(50, 15, 40, 'FIBER_LASER', 'GLASS', 'through-cut');
      expect(fiberGlass.actualDepthMm).toBe(0);
      expect(fiberGlass.edgeStatus).toBe('insufficient_energy');

      // UV 355 nm photochemical ablation on Silicon: ultra-low HAZ and clean edges
      const uvSilicon = simulateLaserPhysics(6, 120, 50, 'UV_LASER', 'SILICON', 'surface-engrave');
      expect(uvSilicon.isAboveAblationThreshold).toBe(true);
      expect(uvSilicon.actualDepthMm).toBeGreaterThan(0);
      expect(uvSilicon.hazWidthUm).toBeLessThanOrEqual(25);
      expect(uvSilicon.edgeStatus).toBe('clean');

      // Excessive slow high-power CO2 on Wood -> charring & elevated thermalRiskScore
      const burntWood = simulateLaserPhysics(90, 4, 10, 'CO2_LASER', 'WOOD', 'through-cut');
      expect(burntWood.thermalRiskScore).toBeGreaterThan(60);
      expect(burntWood.edgeStatus).toBe('charring');

      // High-heat CO2 shock on brittle Glass -> micro-cracking risk
      const crackedGlass = simulateLaserPhysics(75, 5, 10, 'CO2_LASER', 'GLASS', 'through-cut');
      expect(crackedGlass.edgeStatus).toBe('cracking');
      expect(crackedGlass.thermalRiskScore).toBeGreaterThan(45);
    });
  });

  describe('Quantitative Bridge: laserPhysicsEngine -> engravingEngine -> EngravingSurfaceShader', () => {
    it('P8: EngravingDepthMapManager skips sub-threshold strokes and widens defocused strokes', () => {
      const subSim = simulateLaserPhysics(0.5, 400, 10, 'CO2_LASER', 'ACRYLIC', 'surface-engrave', {
        focalOffsetMm: 4.0,
      });
      const bridgeSub = deriveEngravingParamsFromPhysics(subSim, 100);
      expect(bridgeSub.isBelowThreshold).toBe(true);
      expect(bridgeSub.cumulativeDepthMm).toBe(0);

      const mapSub = new EngravingDepthMapManager(64, 2.0);
      mapSub.stampPhysicsStroke(0.2, 0.5, 0.8, 0.5, subSim, 100);
      expect(mapSub.getDepthAt(0.5, 0.5)).toBe(0);

      const focusedSim = simulateLaserPhysics(40, 25, 10, 'CO2_LASER', 'WOOD', 'surface-engrave', {
        focalOffsetMm: 0,
      });
      const defocusedSim = simulateLaserPhysics(40, 25, 10, 'CO2_LASER', 'WOOD', 'surface-engrave', {
        focalOffsetMm: 5.0,
      });

      const bridgeFocused = deriveEngravingParamsFromPhysics(focusedSim, 10);
      const bridgeDefocused = deriveEngravingParamsFromPhysics(defocusedSim, 10);
      expect(bridgeDefocused.spotRadiusNorm).toBeGreaterThan(bridgeFocused.spotRadiusNorm);
      expect(bridgeDefocused.defocusBlur).toBeGreaterThan(bridgeFocused.defocusBlur);

      const res = 256;
      const focusedMap = new EngravingDepthMapManager(res, 3.0);
      focusedMap.stampPhysicsStroke(0.1, 0.5, 0.9, 0.5, focusedSim, 10);
      const defocusedMap = new EngravingDepthMapManager(res, 3.0);
      defocusedMap.stampPhysicsStroke(0.1, 0.5, 0.9, 0.5, defocusedSim, 10);

      // Count non-zero pixels along cross-section at u = 0.5 -> defocused beam affects wider groove
      const countMarkedRows = (mgr: EngravingDepthMapManager): number => {
        let count = 0;
        for (let i = 0; i < res; i++) {
          if (mgr.getDepthAt(0.5, i / (res - 1)) > 0) count++;
        }
        return count;
      };
      expect(focusedMap.getDepthAt(0.5, 0.5)).toBeGreaterThan(0);
      expect(countMarkedRows(defocusedMap)).toBeGreaterThan(countMarkedRows(focusedMap));
    });

    it('P9: buildShaderUniformOverridesFromPhysics & ShaderMaterial reflect defocusBlur and HAZ', () => {
      const focused = simulateLaserPhysics(40, 30, 10, 'CO2_LASER', 'WOOD', 'surface-engrave', {
        focalOffsetMm: 0,
      });
      const defocused = simulateLaserPhysics(40, 30, 10, 'CO2_LASER', 'WOOD', 'surface-engrave', {
        focalOffsetMm: 4.5,
      });

      const uFocused = buildShaderUniformOverridesFromPhysics(focused, 100);
      const uDefocused = buildShaderUniformOverridesFromPhysics(defocused, 100);

      expect(uFocused.defocusBlur).toBeCloseTo(0, 1e-6);
      expect(uDefocused.defocusBlur).toBeGreaterThan(0);
      expect(uDefocused.spotRadius).toBeGreaterThan(uFocused.spotRadius);
      expect(uFocused.hazWidth).toBeGreaterThan(0);
      expect(uFocused.hazIntensity).toBeGreaterThan(0);

      const mat = createEngravingShaderMaterial({
        uDefocusBlur: { value: uDefocused.defocusBlur },
        uHazIntensity: { value: uDefocused.hazIntensity },
      });
      expect(mat.uniforms.uDefocusBlur.value).toBeCloseTo(uDefocused.defocusBlur, 1e-6);
      expect(mat.uniforms.uHazIntensity.value).toBeCloseTo(uDefocused.hazIntensity, 1e-6);
      expect(mat.fragmentShader).toContain('uDefocusBlur');
      expect(mat.fragmentShader).toContain('uHazIntensity');
      mat.dispose();
    });
  });
}

// Standalone direct execution entrypoint
const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.replace(/\\/g, '/').endsWith('laserPhysics.test.ts');

if (isDirectRun) {
  import('./testHarness').then(async ({ clearSuites, runAllRegisteredSuites }) => {
    clearSuites();
    registerLaserPhysicsTests();
    const results = await runAllRegisteredSuites();
    process.exit(results.success ? 0 : 1);
  });
}
