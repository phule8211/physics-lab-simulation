/**
 * Unit & Integration Tests for Task 6:
 * 1. Reagent database & Arrhenius wet chemical etching kinetics (T, C, time, undercut)
 * 2. Spray coating dry film thickness physics & defect detection
 * 3. Chemical incompatibility matrix & SDS alerts (H2O2+Acetone, Aqua Regia, Water-into-Acid, HF/BOE, PPE)
 * 4. Store chemistry actions & emergency sink decontamination workflow
 */

import { describe, it, expect } from './testHarness';
import {
  REAGENT_DATABASE,
  buildEtchDepthTimeSeries,
  computeEtchKinetics,
  computeSprayCoatingThickness,
  evaluateChemicalSafety,
} from '../../src/utils/chemistryEngine';
import { INITIAL_CHEMICAL_BEAKER, INITIAL_CHEMICAL_SAFETY_PPE } from '../../src/store/initialState';
import { useLabStore } from '../../src/store/useLabStore';

export function registerChemistryAndSdsTests(): void {
  describe('Wet Chemical Etching Kinetics (Arrhenius & Undercut)', () => {
    it('W1: Reagent database contains all required lab chemicals with GHS metadata', () => {
      const expectedKeys = [
        'WATER',
        'HCl',
        'HNO3',
        'H2O2',
        'HF_BOE',
        'ACETONE',
        'IPA',
        'PHOTORESIST',
      ] as const;
      for (const k of expectedKeys) {
        const spec = REAGENT_DATABASE[k];
        expect(spec).toBeDefined();
        expect(spec.sinkWashProtocol.length).toBeGreaterThan(5);
      }
      expect(REAGENT_DATABASE.HF_BOE.ghsCodes).toContain('GHS06');
      expect(REAGENT_DATABASE.ACETONE.ghsCodes).toContain('GHS02');
    });

    it('W2: Etch rate increases monotonically with bath temperature (Arrhenius) and concentration', () => {
      const temps = [15, 25, 45, 70];
      const tempRates = temps.map((bathTempC) =>
        computeEtchKinetics({
          materialId: 'SILICON',
          solutionId: 'HNO3_HF',
          concentrationPercent: 50,
          bathTempC,
          immersionSeconds: 120,
        })
      );

      for (let i = 1; i < tempRates.length; i++) {
        expect(tempRates[i].arrheniusFactor).toBeGreaterThan(tempRates[i - 1].arrheniusFactor);
        expect(tempRates[i].etchRateUmPerMin).toBeGreaterThan(tempRates[i - 1].etchRateUmPerMin);
        expect(tempRates[i].verticalDepthUm).toBeGreaterThan(tempRates[i - 1].verticalDepthUm);
      }

      const concs = [0, 15, 35, 70];
      const concRates = concs.map((concentrationPercent) =>
        computeEtchKinetics({
          materialId: 'ALUMINUM',
          solutionId: 'HCl',
          concentrationPercent,
          bathTempC: 25,
          immersionSeconds: 120,
        })
      );

      expect(concRates[0].etchRateUmPerMin).toBe(0);
      expect(concRates[0].verticalDepthUm).toBe(0);
      for (let i = 1; i < concRates.length; i++) {
        expect(concRates[i].etchRateUmPerMin).toBeGreaterThan(concRates[i - 1].etchRateUmPerMin);
      }
    });

    it('W3: Computes isotropic undercut & broadened feature width accurately across immersion time', () => {
      const res = computeEtchKinetics({
        materialId: 'GLASS',
        solutionId: 'HF_BOE',
        concentrationPercent: 49,
        bathTempC: 25,
        immersionSeconds: 120,
        initialFeatureWidthUm: 100,
      });

      // Isotropic wet glass etching in HF/BOE has isotropy ratio = 1.0
      expect(res.isotropyRatio).toBeCloseTo(1.0, 1e-4);
      expect(res.verticalDepthUm).toBeGreaterThan(0);
      expect(res.lateralUndercutUm).toBeCloseTo(res.verticalDepthUm, 0.05);
      expect(res.finalFeatureWidthUm).toBeCloseTo(100 + 2 * res.lateralUndercutUm, 0.05);

      const series = buildEtchDepthTimeSeries(
        {
          materialId: 'GLASS',
          solutionId: 'HF_BOE',
          concentrationPercent: 49,
          bathTempC: 35,
          immersionSeconds: 180,
        },
        6
      );
      expect(series.length).toBe(7);
      expect(series[0].depthUm).toBe(0);
      for (let i = 1; i < series.length; i++) {
        expect(series[i].depthUm).toBeGreaterThan(series[i - 1].depthUm);
        expect(series[i].undercutUm).toBeGreaterThanOrEqual(series[i - 1].undercutUm);
      }
    });

    it('W4: Models spray coating film thickness from pressure, distance, speed & passes + defect states', () => {
      const base = computeSprayCoatingThickness({
        finishId: 'CLEAR_GLOSS',
        pressureBar: 2.5,
        nozzleDistanceCm: 20,
        scanSpeedMmS: 100,
        passes: 2,
      });
      expect(base.dryFilmThicknessUm).toBeCloseTo(35, 0.5);
      expect(base.defectStatus).toBe('optimal');

      const multiPass = computeSprayCoatingThickness({
        finishId: 'CLEAR_GLOSS',
        pressureBar: 2.5,
        nozzleDistanceCm: 20,
        scanSpeedMmS: 100,
        passes: 4,
      });
      expect(multiPass.dryFilmThicknessUm).toBeGreaterThan(base.dryFilmThicknessUm);

      const fasterScan = computeSprayCoatingThickness({
        finishId: 'CLEAR_GLOSS',
        pressureBar: 2.5,
        nozzleDistanceCm: 20,
        scanSpeedMmS: 200,
        passes: 2,
      });
      expect(fasterScan.dryFilmThicknessUm).toBeLessThan(base.dryFilmThicknessUm);

      const tooFar = computeSprayCoatingThickness({
        finishId: 'MATTE_BLACK',
        pressureBar: 2.5,
        nozzleDistanceCm: 36,
        scanSpeedMmS: 100,
        passes: 2,
      });
      expect(tooFar.dryFilmThicknessUm).toBeLessThan(base.dryFilmThicknessUm * 2);
      expect(tooFar.defectStatus).toBe('dry_spray');

      const sagging = computeSprayCoatingThickness({
        finishId: 'MATTE_BLACK',
        pressureBar: 3.5,
        nozzleDistanceCm: 10,
        scanSpeedMmS: 60,
        passes: 6,
      });
      expect(sagging.defectStatus).toBe('sagging_run');
    });
  });

  describe('Chemical Incompatibility Matrix & SDS Safety Alerts', () => {
    it('W5: Detects explosive H2O2 + Acetone mixture (TATP hazard) as CRITICAL', () => {
      const assess = evaluateChemicalSafety(
        {
          ...INITIAL_CHEMICAL_BEAKER,
          h2o2: 50,
          acetone: 50,
        },
        INITIAL_CHEMICAL_SAFETY_PPE
      );

      expect(assess.overallRisk).toBe('CRITICAL');
      expect(assess.alerts.some((a) => a.id === 'PEROXIDE_ACETONE_EXPLOSIVE')).toBe(true);
      const tatp = assess.alerts.find((a) => a.id === 'PEROXIDE_ACETONE_EXPLOSIVE')!;
      expect(tatp.ghsCodes).toContain('GHS01');
      expect(assess.requiresEmergencyWash).toBe(true);
    });

    it('W6: Detects Aqua Regia (HNO3 + HCl) gas hazard & fume-hood PPE escalation', () => {
      const beakerAqua = {
        ...INITIAL_CHEMICAL_BEAKER,
        hcl: 150,
        hno3: 50,
      };

      const withHood = evaluateChemicalSafety(beakerAqua, INITIAL_CHEMICAL_SAFETY_PPE);
      expect(withHood.detectedMixtureName).toContain('Cường Toan');
      expect(withHood.overallRisk).toBe('DANGER');
      expect(withHood.alerts.some((a) => a.id === 'AQUA_REGIA_TOXIC_GAS')).toBe(true);

      const withoutHood = evaluateChemicalSafety(beakerAqua, {
        ...INITIAL_CHEMICAL_SAFETY_PPE,
        fumeHoodActive: false,
      });
      expect(withoutHood.overallRisk).toBe('CRITICAL');
      expect(withoutHood.missingPpe.length).toBeGreaterThan(0);
    });

    it('W7: Detects wrong dilution order (Water poured into Concentrated Acid) vs safe Acid-to-Water order', () => {
      const wrongOrderBeaker = {
        ...INITIAL_CHEMICAL_BEAKER,
        hno3: 50,
        water: 100,
      };
      const wrongSeq = [
        { reagent: 'HNO3' as const, amountMl: 50, timestamp: 1 },
        { reagent: 'WATER' as const, amountMl: 100, timestamp: 2 },
      ];
      const badAssess = evaluateChemicalSafety(wrongOrderBeaker, INITIAL_CHEMICAL_SAFETY_PPE, wrongSeq);
      expect(badAssess.overallRisk).toBe('CRITICAL');
      expect(badAssess.alerts.some((a) => a.id === 'WATER_INTO_ACID_SPLASH')).toBe(true);

      const safeSeq = [
        { reagent: 'WATER' as const, amountMl: 100, timestamp: 1 },
        { reagent: 'HNO3' as const, amountMl: 50, timestamp: 2 },
      ];
      const safeAssess = evaluateChemicalSafety(wrongOrderBeaker, INITIAL_CHEMICAL_SAFETY_PPE, safeSeq);
      expect(safeAssess.alerts.some((a) => a.id === 'WATER_INTO_ACID_SPLASH')).toBe(false);
    });

    it('W8: Detects HF/BOE systemic toxicity, Oxidizer+Solvent fire, Acid+Peroxide, and Store rinse recovery', () => {
      // HF/BOE without Calcium Gluconate gel
      const hfAssess = evaluateChemicalSafety(
        { ...INITIAL_CHEMICAL_BEAKER, hfBoe: 40 },
        { ...INITIAL_CHEMICAL_SAFETY_PPE, calciumGluconateReady: false }
      );
      expect(hfAssess.overallRisk).toBe('CRITICAL');
      expect(hfAssess.alerts.some((a) => a.id === 'HF_BOE_SYSTEMIC_TOXICITY')).toBe(true);

      // HNO3 + IPA oxidizer/solvent runaway
      const oxSolv = evaluateChemicalSafety(
        { ...INITIAL_CHEMICAL_BEAKER, hno3: 30, ipa: 50 },
        INITIAL_CHEMICAL_SAFETY_PPE
      );
      expect(oxSolv.overallRisk).toBe('CRITICAL');
      expect(oxSolv.alerts.some((a) => a.id === 'OXIDIZER_SOLVENT_RUNAWAY')).toBe(true);

      // Acid + Peroxide exothermic
      const acidPerox = evaluateChemicalSafety(
        { ...INITIAL_CHEMICAL_BEAKER, hcl: 50, h2o2: 50 },
        INITIAL_CHEMICAL_SAFETY_PPE
      );
      expect(acidPerox.alerts.some((a) => a.id === 'ACID_PEROXIDE_EXOTHERMIC')).toBe(true);

      // Store workflow: pouring H2O2 + Acetone triggers error toast; WaterSink rinse clears hazard
      const prevBeaker = useLabStore.getState().chemicalBeaker;
      const prevPpe = useLabStore.getState().chemicalSafetyPpe;

      useLabStore.getState().resetChemicalBeaker();
      useLabStore.getState().addChemicalToTestBeaker('H2O2', 25);
      useLabStore.getState().addChemicalToTestBeaker('ACETONE', 25);
      expect(useLabStore.getState().actionMessage?.type).toBe('error');

      useLabStore.getState().performEmergencySinkRinse(true);
      expect(useLabStore.getState().emergencyWashProgress).toBe(100);
      expect(useLabStore.getState().sinkWaterFlowRate).toBeGreaterThanOrEqual(85);
      expect(useLabStore.getState().chemicalBeaker.h2o2).toBe(0);

      useLabStore.setState({
        chemicalBeaker: prevBeaker,
        chemicalSafetyPpe: prevPpe,
        isSinkTapRunning: false,
        emergencyWashProgress: 0,
      });
    });
  });
}

declare const process: any;
const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.replace(/\\/g, '/').endsWith('chemistryAndSds.test.ts');

if (isDirectRun) {
  import('./testHarness').then(async ({ clearSuites, runAllRegisteredSuites }) => {
    clearSuites();
    registerChemistryAndSdsTests();
    const results = await runAllRegisteredSuites();
    process.exit(results.success ? 0 : 1);
  });
}
