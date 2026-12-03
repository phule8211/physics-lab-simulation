import type { StateCreator } from 'zustand';
import type { LabState } from '../useLabStore';
import { sound } from '../../utils/audioSystem';
import { evaluateChemicalSafety, getBeakerTotalMl } from '../../utils/chemistryEngine';
import {
  FAULT_SCENARIOS,
  type FaultId,
  SOP_WORKFLOWS,
  type SopAuditEntry,
  type SopHardwareStateSnapshot,
  type SopStepKey,
  type SopViolation,
  type SopViolationSeverity,
  type SopWorkflowId,
} from '../../utils/sopEngine';
import { INITIAL_SENSOR_TELEMETRY, createActionToast } from '../initialState';

let sopEventCounter = 0;
function nextSopId(prefix: string): string {
  return `${prefix}-${Date.now()}-${++sopEventCounter}`;
}

/**
 * Extracts live hardware, PPE, sensor, and chemistry state into a pure SopHardwareStateSnapshot.
 */
export function buildSopHardwareSnapshot(s: LabState): SopHardwareStateSnapshot {
  const targetMachineId =
    s.sopWorkflowId === 'UV_LASER_PROCESS'
      ? 'UV_LASER'
      : s.sopWorkflowId === 'CO2_LASER_CUT'
        ? 'CO2_LASER'
        : s.activeStationId || 'CO2_LASER';

  const chemAssess = evaluateChemicalSafety(
    s.chemicalBeaker,
    s.chemicalSafetyPpe,
    s.chemicalBeaker.pourHistory
  );

  return {
    machineId: targetMachineId,
    isAptomatOn: s.isAptomatOn,
    isCeilingLampsAptomatOn: s.isCeilingLampsAptomatOn,
    machinePowerOn: Boolean(s.machinePower[targetMachineId]),
    isMachineRunning: s.isMachineRunning,
    isCuttingJob: s.isCuttingJob,
    chillerStatus: s.chillerStatus,
    chillerFlowRate: s.chillerFlowRate,
    isFumeExtractorOn: s.isFumeExtractorOn,
    smokeDensity: s.smokeDensity,
    sampleTemperature: s.sampleTemperature,
    operatorPPE: s.operatorPPE,
    chemicalSafetyPpe: s.chemicalSafetyPpe,
    isWorkpieceClamped: s.isWorkpieceClamped,
    focalOffsetMm: s.focalOffsetMm,
    hasRunFrameTest: s.hasRunFrameTest,
    isLidOpen: s.isLidOpen,
    interlockTriggered: s.interlockTriggered,
    workstationCleaned: s.workstationCleaned,
    lensContaminationFactor: s.lensContaminationFactor,
    mirrorMisalignmentMm: s.mirrorMisalignmentMm,
    activeFaults: s.activeFaults,
    chemicalHasCriticalAlert: chemAssess.overallRisk === 'CRITICAL',
    chemicalTotalMl: getBeakerTotalMl(s.chemicalBeaker),
    etchBathTempC: s.etchBathTempC,
    emergencyWashCompleted: s.emergencyWashProgress >= 100,
  };
}

export interface SopSlice {
  sopWorkflowId: SopWorkflowId;
  isSopSessionActive: boolean;
  sopScore: number; // 0 - 100
  sopCertified: boolean;
  sopViolations: SopViolation[];
  sopAuditLog: SopAuditEntry[];
  activeFaults: FaultId[];
  fireEStopAcknowledged: boolean;
  workstationCleaned: boolean;
  isSopHudOpen: boolean;
  isSopHudCollapsed: boolean;

  setSopWorkflowId: (id: SopWorkflowId) => void;
  startSopSession: (id?: SopWorkflowId) => void;
  resetSopSession: () => void;
  setSopHudOpen: (open: boolean) => void;
  setSopHudCollapsed: (collapsed: boolean) => void;

  recordSopViolation: (
    stepKey: SopStepKey,
    severity: SopViolationSeverity,
    pointsDeducted: number,
    message: string
  ) => void;
  logSopEvent: (kind: SopAuditEntry['kind'], message: string) => void;

  injectFault: (faultId: FaultId) => void;
  injectRandomFault: () => FaultId;
  resolveFault: (faultId: FaultId) => { ok: boolean; message: string };

  selectGogglesPreset: (wavelength: string, odRating: number) => void;
  completeSopShutdownAndCleanup: () => void;
}

export const createSopSlice: StateCreator<LabState, [], [], SopSlice> = (set, get) => ({
  sopWorkflowId: 'CO2_LASER_CUT',
  isSopSessionActive: false,
  sopScore: 100,
  sopCertified: false,
  sopViolations: [],
  sopAuditLog: [],
  activeFaults: [],
  fireEStopAcknowledged: false,
  workstationCleaned: false,
  isSopHudOpen: false,
  isSopHudCollapsed: false,

  setSopWorkflowId: (id) => {
    sound.playClick();
    set({ sopWorkflowId: id });
  },

  startSopSession: (id) => {
    const workflowId = id ?? get().sopWorkflowId;
    const wf = SOP_WORKFLOWS[workflowId];
    sound.playRelayClick();
    sound.stopAlarmBuzzer();

    const targetStation = wf.stationId === 'chemical_rack' ? null : wf.stationId;
    const nextPower = { ...get().machinePower };
    if (targetStation) {
      nextPower[targetStation] = false; // Trainee must explicitly confirm & turn ON power
    }

    const startEntry: SopAuditEntry = {
      id: nextSopId('audit'),
      kind: 'INFO',
      message: `Bắt đầu phiên sát hạch ${wf.title} (Điểm ban đầu: 100).`,
      scoreAfter: 100,
      timestamp: Date.now(),
    };

    set({
      sopWorkflowId: workflowId,
      isSopSessionActive: true,
      sopScore: 100,
      sopCertified: false,
      sopViolations: [],
      sopAuditLog: [startEntry],
      activeFaults: [],
      fireEStopAcknowledged: false,
      workstationCleaned: false,
      hasRunFrameTest: false,
      isWorkpieceClamped: false,
      isLidOpen: true, // Trainee must close lid interlock before laser fire
      isFumeExtractorOn: true,
      lensContaminationFactor: 0,
      mirrorMisalignmentMm: { dx: 0, dy: 0 },
      isCuttingJob: false,
      cutProgress: 0,
      interlockTriggered: false,
      machinePower: nextPower,
      chillerStatus: 'normal',
      sampleTemperature: INITIAL_SENSOR_TELEMETRY.sampleTemperature,
      chillerFlowRate: INITIAL_SENSOR_TELEMETRY.chillerFlowRate,
      smokeDensity: INITIAL_SENSOR_TELEMETRY.smokeDensity,
      isAlarmBuzzerActive: false,
      isSopHudOpen: true,
      isSopHudCollapsed: false,
      actionMessage: createActionToast(
        `Đã khởi tạo bài sát hạch ${wf.shortTitle} (100 điểm). Thực hiện đúng trình tự 7 bước SOP!`,
        'info'
      ),
    });
  },

  resetSopSession: () => {
    sound.stopAlarmBuzzer();
    set({
      isSopSessionActive: false,
      sopScore: 100,
      sopCertified: false,
      sopViolations: [],
      sopAuditLog: [],
      activeFaults: [],
      fireEStopAcknowledged: false,
      workstationCleaned: false,
      lensContaminationFactor: 0,
      mirrorMisalignmentMm: { dx: 0, dy: 0 },
    });
  },

  setSopHudOpen: (open) => set({ isSopHudOpen: open }),
  setSopHudCollapsed: (collapsed) => set({ isSopHudCollapsed: collapsed }),

  recordSopViolation: (stepKey, severity, pointsDeducted, message) => {
    const prevScore = get().sopScore;
    const nextScore = Math.max(0, prevScore - Math.max(0, pointsDeducted));
    const ts = Date.now();

    const violation: SopViolation = {
      id: nextSopId('viol'),
      stepKey,
      severity,
      pointsDeducted,
      message,
      timestamp: ts,
    };
    const entry: SopAuditEntry = {
      id: nextSopId('audit'),
      kind: 'VIOLATION',
      message: `[${severity} -${pointsDeducted}đ] ${message}`,
      scoreAfter: nextScore,
      timestamp: ts,
    };

    set((state) => ({
      sopScore: nextScore,
      sopCertified: false,
      sopViolations: [violation, ...state.sopViolations],
      sopAuditLog: [entry, ...state.sopAuditLog],
    }));
  },

  logSopEvent: (kind, message) => {
    const entry: SopAuditEntry = {
      id: nextSopId('audit'),
      kind,
      message,
      scoreAfter: get().sopScore,
      timestamp: Date.now(),
    };
    set((state) => ({
      sopAuditLog: [entry, ...state.sopAuditLog],
    }));
  },

  injectFault: (faultId) => {
    const def = FAULT_SCENARIOS[faultId];
    const alreadyActive = get().activeFaults.includes(faultId);
    const nextFaults = alreadyActive ? get().activeFaults : [...get().activeFaults, faultId];

    const entry: SopAuditEntry = {
      id: nextSopId('audit'),
      kind: 'FAULT_INJECTED',
      message: `KÍCH HOẠT SỰ CỐ: ${def.title}`,
      scoreAfter: get().sopScore,
      timestamp: Date.now(),
    };

    if (faultId === 'exhaust_failure') {
      sound.startAlarmBuzzer();
      set((state) => ({
        activeFaults: nextFaults,
        isFumeExtractorOn: false,
        smokeDensity: 78,
        lensContaminationFactor: 0.35,
        isAlarmBuzzerActive: true,
        isCuttingJob: false,
        sopAuditLog: [entry, ...state.sopAuditLog],
        actionMessage: createActionToast(`⚠️ ${def.title}`, 'warning'),
      }));
      return;
    }

    if (faultId === 'chiller_overheat') {
      sound.playInterlockTripSound();
      sound.startAlarmBuzzer();
      sound.stopLaserHum();
      set((state) => ({
        activeFaults: nextFaults,
        chillerStatus: 'overheat',
        chillerFlowRate: 1.4,
        isAlarmBuzzerActive: true,
        isCuttingJob: false,
        interlockTriggered: true,
        sopAuditLog: [entry, ...state.sopAuditLog],
        actionMessage: createActionToast(`🚨 ${def.title}`, 'error'),
      }));
      return;
    }

    if (faultId === 'mirror_misalignment') {
      sound.playInterlockTripSound();
      set((state) => ({
        activeFaults: nextFaults,
        mirrorMisalignmentMm: { dx: 2.8, dy: -1.9 },
        isCuttingJob: false,
        sopAuditLog: [entry, ...state.sopAuditLog],
        actionMessage: createActionToast(`⚠️ ${def.title}`, 'warning'),
      }));
      return;
    }

    if (faultId === 'thermal_runaway_fire') {
      sound.playInterlockTripSound();
      sound.startAlarmBuzzer();
      sound.stopLaserHum();
      set((state) => ({
        activeFaults: nextFaults,
        sampleTemperature: 215,
        smokeDensity: 92,
        isAlarmBuzzerActive: true,
        isCuttingJob: false,
        interlockTriggered: true,
        fireEStopAcknowledged: false,
        sopAuditLog: [entry, ...state.sopAuditLog],
        actionMessage: createActionToast(
          `🔥 CHÁY PHÔI KHẨN CẤP! Bấm EMERGENCY STOP [E-Stop] ngay lập tức!`,
          'error'
        ),
      }));
      return;
    }

    if (faultId === 'chemical_spill') {
      sound.playInterlockTripSound();
      sound.startAlarmBuzzer();
      set((state) => ({
        activeFaults: nextFaults,
        emergencyWashProgress: 0,
        isAlarmBuzzerActive: true,
        sopAuditLog: [entry, ...state.sopAuditLog],
        actionMessage: createActionToast(
          `🧪 CẢNH BÁO TRÀN HÓA CHẤT SDS! Kiểm tra PPE & nhấn Xả Rửa Trung Hòa DI.`,
          'error'
        ),
      }));
    }
  },

  injectRandomFault: () => {
    const allIds = Object.keys(FAULT_SCENARIOS) as FaultId[];
    const inactive = allIds.filter((id) => !get().activeFaults.includes(id));
    const pool = inactive.length > 0 ? inactive : allIds;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    get().injectFault(chosen);
    return chosen;
  },

  resolveFault: (faultId) => {
    const s = get();
    if (!s.activeFaults.includes(faultId)) {
      return { ok: true, message: 'Sự cố đã được xử lý trước đó.' };
    }

    if (faultId === 'thermal_runaway_fire') {
      if (!s.fireEStopAcknowledged) {
        s.recordSopViolation(
          'safety_interlock',
          'CRITICAL',
          20,
          'Sai quy trình xử lý cháy phôi: Chưa bấm Emergency Stop trước khi reset/dọn buồng cắt!'
        );
        return {
          ok: false,
          message: 'BẮT BUỘC bấm Emergency Stop (E-Stop) trước khi xử lý dập lửa & reset!',
        };
      }
      if (!s.isFumeExtractorOn) {
        return {
          ok: false,
          message: 'Cần bật Quạt hút khói trước khi reset cảm biến cháy phôi.',
        };
      }
      set({
        sampleTemperature: INITIAL_SENSOR_TELEMETRY.sampleTemperature,
        smokeDensity: INITIAL_SENSOR_TELEMETRY.smokeDensity,
        fireEStopAcknowledged: false,
      });
    } else if (faultId === 'exhaust_failure') {
      set({
        isFumeExtractorOn: true,
        lensContaminationFactor: 0,
        smokeDensity: INITIAL_SENSOR_TELEMETRY.smokeDensity,
      });
    } else if (faultId === 'chiller_overheat') {
      set({
        chillerStatus: 'normal',
        chillerFlowRate: INITIAL_SENSOR_TELEMETRY.chillerFlowRate,
      });
    } else if (faultId === 'mirror_misalignment') {
      set({
        mirrorMisalignmentMm: { dx: 0, dy: 0 },
      });
    } else if (faultId === 'chemical_spill') {
      const ppe = s.chemicalSafetyPpe;
      if (!ppe.fumeHoodActive || !ppe.glovesChemical || !ppe.gogglesSplash) {
        s.recordSopViolation(
          'ppe_compliance',
          'MAJOR',
          15,
          'Xử lý tràn hóa chất khi thiếu tủ hút khí độc hoặc PPE chống hóa chất!'
        );
        return {
          ok: false,
          message: 'Cần bật Tủ hút & mang đủ Găng + Kính hóa chất trước khi xả rửa SDS.',
        };
      }
      s.performEmergencySinkRinse(true);
    }

    const remainingFaults = get().activeFaults.filter((f) => f !== faultId);
    const hasRemainingCritical = remainingFaults.length > 0;
    if (!hasRemainingCritical) {
      sound.stopAlarmBuzzer();
    }

    const resolvedEntry: SopAuditEntry = {
      id: nextSopId('audit'),
      kind: 'FAULT_RESOLVED',
      message: `Đã xử lý thành công sự cố: ${FAULT_SCENARIOS[faultId].shortTitle}.`,
      scoreAfter: get().sopScore,
      timestamp: Date.now(),
    };

    set((state) => ({
      activeFaults: remainingFaults,
      interlockTriggered: hasRemainingCritical ? state.interlockTriggered : false,
      isAlarmBuzzerActive: hasRemainingCritical,
      sopAuditLog: [resolvedEntry, ...state.sopAuditLog],
      actionMessage: createActionToast(
        `Đã khắc phục an toàn: ${FAULT_SCENARIOS[faultId].shortTitle}.`,
        'success'
      ),
    }));

    return { ok: true, message: `Đã khắc phục ${FAULT_SCENARIOS[faultId].shortTitle}.` };
  },

  selectGogglesPreset: (wavelength, odRating) => {
    sound.playClick();
    set((state) => ({
      operatorPPE: {
        ...state.operatorPPE,
        gogglesWavelength: wavelength,
        gogglesODRating: odRating,
      },
      actionMessage: createActionToast(
        `Đã trang bị kính bảo hộ ${wavelength} (OD${odRating}+).`,
        'info'
      ),
    }));
  },

  completeSopShutdownAndCleanup: () => {
    const s = get();
    const wf = SOP_WORKFLOWS[s.sopWorkflowId];

    if (s.activeFaults.length > 0) {
      s.recordSopViolation(
        'shutdown_cleanup',
        'MAJOR',
        15,
        'Kết thúc quy trình khi vẫn còn sự cố chưa khắc phục!'
      );
      return;
    }

    if (s.sopWorkflowId === 'WET_CHEMICAL_ETCH') {
      if (getBeakerTotalMl(s.chemicalBeaker) > 0 && s.emergencyWashProgress < 100) {
        s.performEmergencySinkRinse(true);
      }
    } else {
      const targetMachine = wf.stationId === 'UV_LASER' ? 'UV_LASER' : 'CO2_LASER';
      if (s.isCuttingJob) {
        s.recordSopViolation(
          'shutdown_cleanup',
          'MAJOR',
          15,
          'Cố tắt máy / kết thúc SOP trong khi chu trình laser vẫn đang phát tia!'
        );
        return;
      }
      if (s.machinePower[targetMachine]) {
        s.setMachinePower(targetMachine, false);
      }
    }

    sound.playCutCompleteSound();
    const finalScore = get().sopScore;
    const passed = finalScore >= 80;
    const certEntry: SopAuditEntry = {
      id: nextSopId('audit'),
      kind: 'CERTIFIED',
      message: passed
        ? `HOÀN TẤT & ĐẠT CHỨNG NHẬN SOP (${finalScore}/100 điểm)!`
        : `HOÀN TẤT QUY TRÌNH SOP NHƯNG CHƯA ĐẠT (${finalScore}/100 < 80 điểm).`,
      scoreAfter: finalScore,
      timestamp: Date.now(),
    };

    set((state) => ({
      workstationCleaned: true,
      lensContaminationFactor: 0,
      mirrorMisalignmentMm: { dx: 0, dy: 0 },
      sopCertified: passed,
      sopAuditLog: [certEntry, ...state.sopAuditLog],
      actionMessage: createActionToast(
        passed
          ? `🎓 ĐẠT CHỨNG NHẬN SOP (${finalScore}/100 điểm) — Quy trình hoàn hảo!`
          : `⚠️ Hoàn tất SOP với ${finalScore}/100 điểm (< 80 điểm yêu cầu). Cần thực hành lại!`,
        passed ? 'success' : 'warning'
      ),
    }));
  },
});
