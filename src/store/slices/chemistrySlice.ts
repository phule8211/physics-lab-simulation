import type { StateCreator } from 'zustand';
import type { CoatingFinishId } from '../../types/lab';
import type { LabState } from '../useLabStore';
import { COATING_FINISHES } from '../../data/coatingFinishes';
import { sound } from '../../utils/audioSystem';
import {
  type ChemicalSafetyPpeState,
  type PourSequenceItem,
  type ReagentId,
  evaluateChemicalSafety,
  getBeakerTotalMl,
} from '../../utils/chemistryEngine';
import {
  ChemicalBeakerState,
  CollectedEquipmentState,
  INITIAL_CHEMICAL_BEAKER,
  INITIAL_CHEMICAL_SAFETY_PPE,
  INITIAL_COLLECTED_EQUIPMENT,
  INITIAL_SPRAY_PARAMETERS,
  createActionToast,
} from '../initialState';

export interface SprayCoatingProcessParams {
  pressureBar: number;
  nozzleDistanceCm: number;
  scanSpeedMmS: number;
  passes: number;
}

/**
 * Store slice managing chemical reagents, SDS safety/PPE, wet etching parameters,
 * glassware rack, laboratory sink/faucet, and quantitative spray coating parameters.
 */
export interface ChemistrySlice {
  // Chemical Reagent Station & Beaker Mixing
  chemicalBeaker: ChemicalBeakerState;
  chemicalSafetyPpe: ChemicalSafetyPpeState;
  addChemicalToTestBeaker: (type: ReagentId, amount: number) => void;
  resetChemicalBeaker: () => void;
  setChemicalSafetyPpe: (partial: Partial<ChemicalSafetyPpeState>) => void;
  toggleChemicalPpe: (key: keyof ChemicalSafetyPpeState) => void;

  // Wet Chemical Etching Parameters & Timer
  etchBathTempC: number;
  etchConcentrationPercent: number;
  etchTargetDurationSec: number;
  etchElapsedSec: number;
  isEtchTimerRunning: boolean;
  etchFeatureWidthUm: number;
  setEtchBathTempC: (tempC: number) => void;
  setEtchConcentrationPercent: (conc: number) => void;
  setEtchTargetDurationSec: (sec: number) => void;
  setEtchElapsedSec: (sec: number) => void;
  setIsEtchTimerRunning: (running: boolean) => void;
  resetEtchTimer: () => void;
  setEtchFeatureWidthUm: (widthUm: number) => void;

  // Lab Glassware & Equipment Rack
  collectedEquipment: CollectedEquipmentState;
  takeEquipmentItem: (type: 'BEAKER' | 'TEST_TUBE' | 'PIPETTE') => void;

  // Laboratory Water Sink & Emergency SDS Decontamination Rinse
  sinkWaterFlowRate: number; // 0 - 100%
  isSinkTapRunning: boolean;
  emergencyWashProgress: number; // 0 - 100%
  setSinkWaterFlowRate: (rate: number) => void;
  toggleSinkTap: () => void;
  dispenseWaterIntoBeaker: (amount: number) => void;
  performEmergencySinkRinse: (clearBeakerAfterRinse?: boolean) => void;

  // Spray Coating & Quantitative Film Thickness State
  selectedCoatingFinish: CoatingFinishId;
  sprayParams: SprayCoatingProcessParams;
  coatingCoverage: number; // 0 - 100%
  curingProgress: number; // 0 - 100%
  isSpraying: boolean;
  isCuring: boolean;
  isTurntableRotating: boolean;
  setSelectedCoatingFinish: (finish: CoatingFinishId) => void;
  setSprayParams: (partial: Partial<SprayCoatingProcessParams>) => void;
  startSpraying: () => void;
  stopSpraying: () => void;
  setCoatingCoverage: (cov: number) => void;
  startCuring: () => void;
  stopCuring: () => void;
  setCuringProgress: (prog: number) => void;
  resetCoating: () => void;
  toggleTurntable: () => void;
}

export const createChemistrySlice: StateCreator<LabState, [], [], ChemistrySlice> = (set, get) => ({
  chemicalBeaker: { ...INITIAL_CHEMICAL_BEAKER, pourHistory: [] },
  chemicalSafetyPpe: { ...INITIAL_CHEMICAL_SAFETY_PPE },

  etchBathTempC: 25,
  etchConcentrationPercent: 50,
  etchTargetDurationSec: 180,
  etchElapsedSec: 0,
  isEtchTimerRunning: false,
  etchFeatureWidthUm: 120,

  collectedEquipment: { ...INITIAL_COLLECTED_EQUIPMENT },

  sinkWaterFlowRate: 50,
  isSinkTapRunning: false,
  emergencyWashProgress: 0,

  selectedCoatingFinish: 'CLEAR_GLOSS',
  sprayParams: { ...INITIAL_SPRAY_PARAMETERS },
  coatingCoverage: 0,
  curingProgress: 0,
  isSpraying: false,
  isCuring: false,
  isTurntableRotating: true,

  addChemicalToTestBeaker: (type, amount) => {
    const beaker = get().chemicalBeaker;
    const currentTotal = getBeakerTotalMl(beaker);
    const allowed = Math.min(Math.max(0, amount), beaker.capacity - currentTotal);
    if (allowed <= 0) return;

    sound.playLiquidPour();
    const prevHistory: PourSequenceItem[] = beaker.pourHistory ? [...beaker.pourHistory] : [];
    const nextHistory: PourSequenceItem[] = [
      ...prevHistory,
      { reagent: type, amountMl: allowed, timestamp: Date.now() },
    ];

    const updated: ChemicalBeakerState = {
      ...beaker,
      pourHistory: nextHistory,
    };

    if (type === 'HCl') updated.hcl += allowed;
    else if (type === 'HNO3') updated.hno3 += allowed;
    else if (type === 'H2O2') updated.h2o2 += allowed;
    else if (type === 'WATER') updated.water += allowed;
    else if (type === 'HF_BOE') updated.hfBoe = (updated.hfBoe ?? 0) + allowed;
    else if (type === 'ACETONE') updated.acetone = (updated.acetone ?? 0) + allowed;
    else if (type === 'IPA') updated.ipa = (updated.ipa ?? 0) + allowed;
    else if (type === 'PHOTORESIST') updated.photoresist = (updated.photoresist ?? 0) + allowed;

    const assessment = evaluateChemicalSafety(updated, get().chemicalSafetyPpe, nextHistory);

    const topAlert = assessment.alerts[0];
    if (get().isSopSessionActive && assessment.overallRisk === 'CRITICAL' && topAlert) {
      get().recordSopViolation(
        'frame_test',
        'CRITICAL',
        20,
        `Vi phạm an toàn SDS (${topAlert.ghsCodes.join('/')}): ${topAlert.title}`
      );
    }

    set({
      chemicalBeaker: updated,
      emergencyWashProgress: 0,
      ...(assessment.overallRisk === 'CRITICAL' && topAlert
        ? {
            actionMessage: createActionToast(
              `🚨 CẢNH BÁO SDS (${topAlert.ghsCodes.join('/')}): ${topAlert.title}`,
              'error'
            ),
          }
        : {}),
    });

    if (assessment.overallRisk === 'CRITICAL') {
      sound.playInterlockTripSound();
    }
  },

  resetChemicalBeaker: () => {
    sound.playClick();
    set({
      chemicalBeaker: { ...INITIAL_CHEMICAL_BEAKER, pourHistory: [] },
      emergencyWashProgress: 0,
    });
  },

  setChemicalSafetyPpe: (partial) =>
    set((state) => ({
      chemicalSafetyPpe: { ...state.chemicalSafetyPpe, ...partial },
    })),

  toggleChemicalPpe: (key) => {
    sound.playClick();
    set((state) => ({
      chemicalSafetyPpe: {
        ...state.chemicalSafetyPpe,
        [key]: !state.chemicalSafetyPpe[key],
      },
    }));
  },

  setEtchBathTempC: (tempC) =>
    set({ etchBathTempC: Math.max(5, Math.min(100, Number(tempC.toFixed(1)))) }),

  setEtchConcentrationPercent: (conc) =>
    set({ etchConcentrationPercent: Math.max(0, Math.min(100, Number(conc.toFixed(1)))) }),

  setEtchTargetDurationSec: (sec) =>
    set({ etchTargetDurationSec: Math.max(10, Math.min(3600, Math.round(sec))) }),

  setEtchElapsedSec: (sec) =>
    set({ etchElapsedSec: Math.max(0, Math.min(3600, Math.round(sec))) }),

  setIsEtchTimerRunning: (running) => set({ isEtchTimerRunning: running }),

  resetEtchTimer: () => set({ isEtchTimerRunning: false, etchElapsedSec: 0 }),

  setEtchFeatureWidthUm: (widthUm) =>
    set({ etchFeatureWidthUm: Math.max(5, Math.min(2000, Math.round(widthUm))) }),

  takeEquipmentItem: (type) => {
    sound.playGlassClink();
    const current = get().collectedEquipment;
    if (type === 'BEAKER') {
      set({ collectedEquipment: { ...current, beakers: current.beakers + 1 }, heldItem: 'BEAKER' });
    } else if (type === 'TEST_TUBE') {
      set({
        collectedEquipment: { ...current, testTubes: current.testTubes + 1 },
        heldItem: 'TEST_TUBE',
      });
    } else if (type === 'PIPETTE') {
      set({
        collectedEquipment: { ...current, pipettes: current.pipettes + 1 },
        heldItem: 'PIPETTE',
      });
    }
  },

  setSinkWaterFlowRate: (rate) => {
    set({ sinkWaterFlowRate: Math.max(0, Math.min(100, rate)) });
    if (get().isSinkTapRunning) {
      sound.stopWaterFlow();
      sound.startWaterFlow(rate / 100);
    }
  },

  toggleSinkTap: () => {
    const willBeRunning = !get().isSinkTapRunning;
    if (willBeRunning) {
      sound.startWaterFlow(get().sinkWaterFlowRate / 100);
    } else {
      sound.stopWaterFlow();
    }
    set({ isSinkTapRunning: willBeRunning });
  },

  dispenseWaterIntoBeaker: (amount) => {
    sound.startWaterFlow(get().sinkWaterFlowRate / 100);
    setTimeout(() => {
      sound.stopWaterFlow();
      get().addChemicalToTestBeaker('WATER', amount);
    }, 600);
  },

  performEmergencySinkRinse: (clearBeakerAfterRinse = true) => {
    const assessment = evaluateChemicalSafety(
      get().chemicalBeaker,
      get().chemicalSafetyPpe,
      get().chemicalBeaker.pourHistory
    );
    const targetFlow = Math.max(85, assessment.recommendedSinkFlowPercent);
    sound.startWaterFlow(targetFlow / 100);
    setTimeout(() => {
      sound.stopWaterFlow();
    }, 800);

    const remainingAfterChem = get().activeFaults.filter((f) => f !== 'chemical_spill');
    if (remainingAfterChem.length === 0) {
      sound.stopAlarmBuzzer();
    }

    set({
      sinkWaterFlowRate: targetFlow,
      isSinkTapRunning: true,
      emergencyWashProgress: 100,
      activeFaults: remainingAfterChem,
      isAlarmBuzzerActive: remainingAfterChem.length > 0,
      ...(clearBeakerAfterRinse
        ? { chemicalBeaker: { ...INITIAL_CHEMICAL_BEAKER, pourHistory: [] } }
        : {}),
      actionMessage: createActionToast(
        clearBeakerAfterRinse
          ? `XẢ RỬA KHẨN CẤP HOÀN TẤT (Lưu lượng DI ${targetFlow}%): Đã pha loãng an toàn & thu hồi hóa chất cốc.`
          : `ĐANG XẢ RỬA AN TOÀN (Lưu lượng DI ${targetFlow}%): Thực hiện theo quy trình SDS.`,
        'success'
      ),
    });
  },

  setSelectedCoatingFinish: (finish) => {
    sound.playClick();
    const conf = COATING_FINISHES[finish];
    set({
      selectedCoatingFinish: finish,
      curingProgress: 0,
      actionMessage: createActionToast(
        `Đã nạp sơn vào bình: ${conf.name} (${conf.glossUnit})`,
        'info'
      ),
    });
  },

  setSprayParams: (partial) =>
    set((state) => ({
      sprayParams: {
        pressureBar:
          partial.pressureBar !== undefined
            ? Math.max(0.8, Math.min(5.5, Number(partial.pressureBar.toFixed(1))))
            : state.sprayParams.pressureBar,
        nozzleDistanceCm:
          partial.nozzleDistanceCm !== undefined
            ? Math.max(8, Math.min(45, Math.round(partial.nozzleDistanceCm)))
            : state.sprayParams.nozzleDistanceCm,
        scanSpeedMmS:
          partial.scanSpeedMmS !== undefined
            ? Math.max(20, Math.min(400, Math.round(partial.scanSpeedMmS)))
            : state.sprayParams.scanSpeedMmS,
        passes:
          partial.passes !== undefined
            ? Math.max(1, Math.min(12, Math.round(partial.passes)))
            : state.sprayParams.passes,
      },
    })),

  startSpraying: () => {
    sound.startSpraySound();
    set({ isSpraying: true, isKnowledgePanelCollapsed: true });
  },

  stopSpraying: () => {
    sound.stopSpraySound();
    set({ isSpraying: false });
  },

  setCoatingCoverage: (cov) => {
    const prev = get().coatingCoverage;
    const clamped = Math.min(100, Math.max(0, cov));
    if (prev < 100 && clamped >= 100) {
      sound.playCutCompleteSound();
      set({
        coatingCoverage: 100,
        isSpraying: false,
        actionMessage: createActionToast(
          'HOÀN THÀNH PHỦ SƠN: Màng sơn đã phủ đều 100% bề mặt! Hãy bật sấy quang hóa UV/Hồng ngoại.',
          'success'
        ),
      });
      sound.stopSpraySound();
      return;
    }
    set({ coatingCoverage: clamped });
  },

  startCuring: () => {
    sound.playRelayClick();
    set({
      isCuring: true,
      isKnowledgePanelCollapsed: true,
      actionMessage: createActionToast(
        'Đang kích hoạt dàn đèn sấy quang hóa UV (395nm) & Hồng ngoại sấy khô bề mặt...',
        'info'
      ),
    });
  },

  stopCuring: () => {
    set({ isCuring: false });
  },

  setCuringProgress: (prog) => {
    const prev = get().curingProgress;
    const clamped = Math.min(100, Math.max(0, prog));
    if (prev < 100 && clamped >= 100) {
      sound.playCutCompleteSound();
      set({
        curingProgress: 100,
        isCuring: false,
        actionMessage: createActionToast(
          'SẤY HOÀN TẤT: Màng sơn đã polyme hóa đóng rắn 100% đạt độ bóng và độ cứng tối đa!',
          'success'
        ),
      });
      return;
    }
    set({ curingProgress: clamped });
  },

  resetCoating: () => {
    sound.playClick();
    set({
      coatingCoverage: 0,
      curingProgress: 0,
      isSpraying: false,
      isCuring: false,
      actionMessage: createActionToast(
        'Đã tẩy sạch lớp sơn, đưa mẫu vật trở về trạng thái phôi nguyên bản.',
        'info'
      ),
    });
  },

  toggleTurntable: () => {
    sound.playClick();
    set({ isTurntableRotating: !get().isTurntableRotating });
  },
});
