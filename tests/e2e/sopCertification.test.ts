/**
 * E2E Tests for Task 10: SOP Certification Engine & Fault Injection Training
 * 1. Full 7-step SOP walkthrough for CO2 & UV Laser achieving exact 100/100 certification score
 * 2. Intentional safety violations (wrong goggles wavelength/OD, open lid interlock, skipped Frame Test)
 * 3. Thermal runaway fire triggered by high power + ultra-slow speed on Wood/Acrylic & strict E-Stop flow
 * 4. All 5 Fault Injection scenarios (exhaust_failure, chiller_overheat, mirror_misalignment, thermal_runaway_fire, chemical_spill)
 * 5. Wet Chemical Etching SOP (WET_CHEMICAL_ETCH) & SopChecklistHUD render validation
 */

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from './testHarness';
import { useLabStore } from '../../src/store/useLabStore';
import { SopChecklistHUD } from '../../src/components/ui/SopChecklistHUD';
import { evaluateSopChecklist } from '../../src/utils/sopEngine';
import { buildSopHardwareSnapshot } from '../../src/store/slices/sopSlice';

export function registerSopCertificationTests(): void {
  describe('SOP Certification Engine & Fault Injection Training', () => {
    it('P1: Achieves 100/100 SOP Certification score across full 7-step CO2 and UV Laser procedures', () => {
      const store = useLabStore.getState();
      store.setAppMode('training_sop');
      store.closeActiveLabUI();

      // --- 1. CO2 LASER SOP (10.6 um, OD4+) ---
      store.enterInspection('CO2_LASER');
      store.startSopSession('CO2_LASER_CUT');
      expect(useLabStore.getState().sopScore).toBe(100);
      expect(useLabStore.getState().isSopSessionActive).toBe(true);

      // Step 1: Aptomat + CO2 Machine Power ON
      if (!useLabStore.getState().isAptomatOn) store.toggleAptomat();
      if (!useLabStore.getState().isCeilingLampsAptomatOn) store.toggleCeilingLampsAptomat();
      store.setMachinePower('CO2_LASER', true);

      // Step 2: Chiller Normal + Fume Extractor ON
      store.setChillerStatus('normal');
      store.setFumeExtractorOn(true);

      // Step 3: Exact CO2 Goggles OD4+ @ 10.6um
      store.selectGogglesPreset('10.6um', 4);

      // Step 4: Clamp workpiece & zero focal offset Z=0
      store.setWorkpieceClamped(true);
      store.setFocalOffsetMm(0);

      // Step 5: Frame Test within workpiece bounds
      store.startFraming();
      expect(useLabStore.getState().hasRunFrameTest).toBe(true);

      // Step 6: Close Lid Interlock & Run safe cut on Acrylic
      store.setLidOpen(false);
      store.setSelectedMaterial('ACRYLIC');
      store.setLaserPowerWatts(40);
      store.setScanSpeedMmS(18);
      const startedCo2 = store.startCuttingJob();
      expect(startedCo2).toBe(true);
      expect(useLabStore.getState().isCuttingJob).toBe(true);

      store.setCutProgress(100);
      expect(useLabStore.getState().isCuttingJob).toBe(false);

      // Step 7: Orderly shutdown & workstation cleanup
      store.completeSopShutdownAndCleanup();
      const finalCo2 = useLabStore.getState();
      expect(finalCo2.machinePower.CO2_LASER).toBe(false);
      expect(finalCo2.sopScore).toBe(100);
      expect(finalCo2.sopViolations.length).toBe(0);
      expect(finalCo2.sopCertified).toBe(true);
      expect(
        evaluateSopChecklist('CO2_LASER_CUT', buildSopHardwareSnapshot(finalCo2)).every(
          (s) => s.completed
        )
      ).toBe(true);

      // --- 2. UV LASER SOP (355 nm, OD6+) ---
      store.enterInspection('UV_LASER');
      store.startSopSession('UV_LASER_PROCESS');
      store.setMachinePower('UV_LASER', true);
      store.setChillerStatus('normal');
      store.setFumeExtractorOn(true);
      store.selectGogglesPreset('355nm', 6);
      store.setOperatorPPE({ glovesESD: true });
      store.setWorkpieceClamped(true);
      store.setFocalOffsetMm(0);
      store.startFraming();
      store.setLidOpen(false);
      store.setSelectedMaterial('SILICON');
      store.setLaserPowerWatts(12);
      store.setScanSpeedMmS(35);

      const startedUv = store.startCuttingJob();
      expect(startedUv).toBe(true);
      store.setCutProgress(100);
      store.completeSopShutdownAndCleanup();

      const finalUv = useLabStore.getState();
      expect(finalUv.sopScore).toBe(100);
      expect(finalUv.sopCertified).toBe(true);

      store.resetSopSession();
      store.closeActiveLabUI();
    });

    it('P2: Blocks laser and deducts SOP score on wrong goggles wavelength/OD, open lid interlock, or skipped Frame Test', () => {
      const store = useLabStore.getState();
      store.setAppMode('training_sop');
      store.enterInspection('UV_LASER');
      store.startSopSession('UV_LASER_PROCESS');

      store.setMachinePower('UV_LASER', true);
      store.setChillerStatus('normal');
      store.setFumeExtractorOn(true);
      store.setWorkpieceClamped(true);
      store.setFocalOffsetMm(0);
      store.startFraming();
      store.setSelectedMaterial('SILICON');
      store.setLaserPowerWatts(10);
      store.setScanSpeedMmS(30);

      // 1. Wrong PPE wavelength (wearing CO2 10.6um OD4 goggles for 355nm UV Laser!) + Open lid
      store.selectGogglesPreset('10.6um', 4);
      store.setLidOpen(false);
      const wrongWavelengthBlocked = store.startCuttingJob();
      expect(wrongWavelengthBlocked).toBe(false);
      expect(useLabStore.getState().isCuttingJob).toBe(false);
      expect(useLabStore.getState().interlockTriggered).toBe(true);
      expect(useLabStore.getState().sopScore).toBe(75); // -25 CRITICAL PPE
      expect(useLabStore.getState().sopViolations[0].stepKey).toBe('ppe_compliance');

      // 2. Right wavelength 355nm but insufficient Optical Density (OD2 < OD6+)
      store.selectGogglesPreset('355nm', 2);
      const lowOdBlocked = store.startCuttingJob();
      expect(lowOdBlocked).toBe(false);
      expect(useLabStore.getState().sopScore).toBe(50); // -25 CRITICAL PPE

      // 3. Equip valid OD6+ @ 355nm goggles, but intentionally FORGET closing lid (open interlock)
      store.selectGogglesPreset('355nm', 6);
      store.setLidOpen(true);
      const openLidBlocked = store.startCuttingJob();
      expect(openLidBlocked).toBe(false);
      expect(useLabStore.getState().interlockTriggered).toBe(true);
      expect(useLabStore.getState().sopScore).toBe(30); // -20 CRITICAL Interlock
      expect(useLabStore.getState().sopViolations[0].stepKey).toBe('safety_interlock');

      // 4. Fresh session skipping only Frame Test yields exact -5 MINOR penalty
      store.startSopSession('CO2_LASER_CUT');
      store.setMachinePower('CO2_LASER', true);
      store.selectGogglesPreset('10.6um', 4);
      store.setWorkpieceClamped(true);
      store.setFocalOffsetMm(0);
      store.setLidOpen(false);
      store.setSelectedMaterial('ACRYLIC');
      store.setLaserPowerWatts(35);
      store.setScanSpeedMmS(16);
      // Do NOT call startFraming()
      const cutWithoutFrame = store.startCuttingJob();
      expect(cutWithoutFrame).toBe(true);
      expect(useLabStore.getState().sopScore).toBe(95);
      expect(useLabStore.getState().sopViolations[0].severity).toBe('MINOR');

      store.resetSopSession();
      store.closeActiveLabUI();
    });

    it('P3: Triggers thermal_runaway_fire on high-power slow cut of Wood/Acrylic and enforces E-Stop before reset', () => {
      const store = useLabStore.getState();
      store.setAppMode('training_sop');
      store.enterInspection('CO2_LASER');
      store.startSopSession('CO2_LASER_CUT');

      store.setMachinePower('CO2_LASER', true);
      store.setChillerStatus('normal');
      store.setFumeExtractorOn(true);
      store.selectGogglesPreset('10.6um', 4);
      store.setWorkpieceClamped(true);
      store.setFocalOffsetMm(0);
      store.startFraming();
      store.setLidOpen(false);

      // Hazardous regime: WOOD with high power (75W) & very slow speed (3 mm/s)
      store.setSelectedMaterial('WOOD');
      store.setLaserPowerWatts(75);
      store.setScanSpeedMmS(3);

      const startedFireCut = store.startCuttingJob();
      expect(startedFireCut).toBe(false);
      const fireState = useLabStore.getState();
      expect(fireState.activeFaults.includes('thermal_runaway_fire')).toBe(true);
      expect(fireState.sampleTemperature > 95).toBe(true);
      expect(fireState.smokeDensity > 60).toBe(true);
      expect(fireState.isAlarmBuzzerActive).toBe(true);

      // Attempting to resolve or reset sensors BEFORE pressing E-Stop must fail & deduct score
      const prematureResolve = store.resolveFault('thermal_runaway_fire');
      expect(prematureResolve.ok).toBe(false);
      expect(useLabStore.getState().sopScore).toBe(80); // -20 CRITICAL violation

      store.resetSensors();
      expect(useLabStore.getState().activeFaults.includes('thermal_runaway_fire')).toBe(true);
      expect(useLabStore.getState().sopScore).toBe(60); // -20 violation

      // Correct protocol: Press E-Stop -> Keep fume extractor ON -> Resolve fault cleanly
      store.triggerEmergencyStop();
      expect(useLabStore.getState().fireEStopAcknowledged).toBe(true);
      store.setFumeExtractorOn(true);

      const properResolve = store.resolveFault('thermal_runaway_fire');
      expect(properResolve.ok).toBe(true);
      expect(useLabStore.getState().activeFaults.length).toBe(0);
      expect(useLabStore.getState().sampleTemperature < 50).toBe(true);
      expect(useLabStore.getState().smokeDensity < 20).toBe(true);

      store.resetSopSession();
      store.closeActiveLabUI();
    });

    it('P4: Simulates and remediates exhaust_failure, chiller_overheat, mirror_misalignment, and chemical_spill', () => {
      const store = useLabStore.getState();
      store.setAppMode('training_sop');
      store.enterInspection('CO2_LASER');
      store.startSopSession('CO2_LASER_CUT');

      // 1. Exhaust Failure -> soot buildup & high smoke, resolved by extractor + lens cleaning
      store.injectFault('exhaust_failure');
      expect(useLabStore.getState().isFumeExtractorOn).toBe(false);
      expect(useLabStore.getState().lensContaminationFactor > 0).toBe(true);
      expect(useLabStore.getState().smokeDensity > 60).toBe(true);
      expect(store.resolveFault('exhaust_failure').ok).toBe(true);
      expect(useLabStore.getState().isFumeExtractorOn).toBe(true);
      expect(useLabStore.getState().lensContaminationFactor).toBe(0);

      // 2. Chiller Overheat -> drops chillerFlowRate & sets overheat
      store.injectFault('chiller_overheat');
      expect(useLabStore.getState().chillerStatus).toBe('overheat');
      expect(useLabStore.getState().chillerFlowRate < 2.0).toBe(true);
      expect(store.resolveFault('chiller_overheat').ok).toBe(true);
      expect(useLabStore.getState().chillerStatus).toBe('normal');

      // 3. Mirror Misalignment -> non-zero beam dx/dy offset
      store.injectFault('mirror_misalignment');
      expect(useLabStore.getState().mirrorMisalignmentMm.dx !== 0).toBe(true);
      expect(store.resolveFault('mirror_misalignment').ok).toBe(true);
      expect(useLabStore.getState().mirrorMisalignmentMm.dx).toBe(0);
      expect(useLabStore.getState().mirrorMisalignmentMm.dy).toBe(0);

      // 4. Chemical Spill SDS + Wet Etching SOP
      store.startSopSession('WET_CHEMICAL_ETCH');
      store.injectFault('chemical_spill');
      expect(useLabStore.getState().activeFaults.includes('chemical_spill')).toBe(true);
      expect(store.resolveFault('chemical_spill').ok).toBe(true);
      expect(useLabStore.getState().activeFaults.includes('chemical_spill')).toBe(false);

      // Wrong dilution (pouring Water into concentrated H2O2/HCl/HNO3) deducts SOP score
      store.addChemicalToTestBeaker('HCl', 50);
      const scoreBeforeWrongDilution = useLabStore.getState().sopScore;
      store.addChemicalToTestBeaker('WATER', 50);
      expect(useLabStore.getState().sopScore < scoreBeforeWrongDilution).toBe(true);

      store.resetChemicalBeaker();
      store.resetSopSession();
      store.closeActiveLabUI();
    });

    it('P5: Renders SopChecklistHUD cleanly via React markup without throwing', () => {
      const store = useLabStore.getState();
      store.setAppMode('training_sop');
      store.setSopHudOpen(true);

      const html = renderToStaticMarkup(React.createElement(SopChecklistHUD));
      expect(typeof html).toBe('string');

      store.resetSopSession();
      store.setAppMode('engineering');
      store.setSopHudOpen(false);
    });
  });
}
