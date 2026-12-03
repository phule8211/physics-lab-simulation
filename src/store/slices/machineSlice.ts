import type { StateCreator } from 'zustand';
import type {
  ChillerStatus,
  LaserMachineId,
  MachineCalibrationProfile,
  MachineId,
  ProcessedJobInfo,
} from '../../types/lab';
import type { LabState } from '../useLabStore';
import { STATIONS } from '../../data/labConfig';
import { resolveMaterialItem } from '../../data/materialsConfig';
import {
  BUILTIN_CALIBRATION_PROFILES,
  DEFAULT_CALIBRATION_PROFILE_IDS,
  isLaserMachineId,
  resolveCalibrationProfile,
} from '../../data/calibrationProfiles';
import {
  loadCalibrationStateFromStorage,
  saveCalibrationStateToStorage,
  validateAndBuildCalibrationProfile,
} from '../../utils/machineCalibrationRegistry';
import {
  Point2D,
  PRESET_DESIGNS,
  autoFitToolpaths,
  computeBoundingBox,
  generateTextPaths,
} from '../../data/vectorDesigns';
import { sound } from '../../utils/audioSystem';
import { simulateLaserPhysics } from '../../utils/laserPhysicsEngine';
import {
  detectThermalRunawayCondition,
  evaluatePreFireSafetyGate,
} from '../../utils/sopEngine';
import { buildSopHardwareSnapshot } from './sopSlice';
import {
  INITIAL_LASER_PARAMETERS,
  INITIAL_MACHINE_POWER,
  INITIAL_SENSOR_TELEMETRY,
  SENSOR_SAFETY_THRESHOLDS,
  createActionToast,
} from '../initialState';

/**
 * Store slice covering power breakers, laser hardware, CAD toolpaths,
 * alignment/framing, X-ray anatomy, operating parameters, chiller, and safety sensors.
 */
export interface MachineSlice {
  // Laser operational state & interlock
  isMachineRunning: boolean;
  isLidOpen: boolean;
  isCuttingJob: boolean;
  cutProgress: number; // 0 - 100
  interlockTriggered: boolean;
  toggleMachineRunning: () => void;
  toggleLid: () => void;
  setLidOpen: (open: boolean) => void;
  startCuttingJob: () => boolean;
  stopCuttingJob: () => void;
  setCutProgress: (progress: number) => void;

  // Custom Vector CAD Design & Toolpath State
  currentDesignId: string;
  currentDesignName: string;
  currentToolpaths: Point2D[][];
  selectPresetDesign: (designId: string) => void;
  setCustomToolpaths: (paths: Point2D[][], name?: string) => void;
  setCustomTextDesign: (text: string) => void;

  // Origin, Alignment & Frame Preview State
  isFraming: boolean;
  startFraming: () => void;
  stopFraming: () => void;
  autoFitCurrentDesign: () => void;
  scaleCurrentDesign: (factor: number) => void;
  nudgeCurrentDesign: (dx: number, dy: number) => void;

  // Industrial auxiliary chiller state
  chillerStatus: ChillerStatus;
  setChillerStatus: (status: ChillerStatus) => void;
  toggleChillerStatus: () => void;

  // Laser Process Technology Tuning Parameters (P, v, f, focalOffsetMm, passes)
  laserPowerWatts: number;
  scanSpeedMmS: number;
  pulseFrequencyKhz: number;
  focalOffsetMm: number;
  passes: number;
  setLaserPowerWatts: (p: number) => void;
  setScanSpeedMmS: (v: number) => void;
  setPulseFrequencyKhz: (f: number) => void;
  setFocalOffsetMm: (dz: number) => void;
  setPasses: (n: number) => void;

  // Real Machine Calibration Profiles (efficiency, M^2, focal length, work area, axis step)
  customCalibrationProfiles: MachineCalibrationProfile[];
  activeCalibrationProfileIds: Record<LaserMachineId, string>;
  selectCalibrationProfile: (machineId: LaserMachineId, profileId: string) => void;
  addCalibrationProfile: (
    raw: unknown,
    activate?: boolean
  ) => { ok: boolean; profile?: MachineCalibrationProfile; errors: string[] };
  updateCalibrationProfile: (
    id: string,
    raw: unknown
  ) => { ok: boolean; profile?: MachineCalibrationProfile; errors: string[] };
  deleteCalibrationProfile: (id: string) => void;

  // Sensor Station Telemetry & Interactive Fault Injection
  sampleTemperature: number; // °C (Normal: 26.5, Trip: > 95)
  chillerFlowRate: number; // L/min (Normal: 4.8, Trip: < 2.0)
  smokeDensity: number; // ppm (Normal: 5, Trip: > 60)
  isAlarmBuzzerActive: boolean;
  isFumeExtractorOn: boolean;
  isWorkpieceClamped: boolean;
  hasRunFrameTest: boolean;
  lensContaminationFactor: number; // 0..1 optical loss due to soot
  mirrorMisalignmentMm: { dx: number; dy: number };
  setSampleTemperature: (temp: number) => void;
  setChillerFlowRate: (flow: number) => void;
  setSmokeDensity: (smoke: number) => void;
  setFumeExtractorOn: (on: boolean) => void;
  toggleFumeExtractor: () => void;
  setWorkpieceClamped: (clamped: boolean) => void;
  toggleWorkpieceClamped: () => void;
  cleanLensContamination: () => void;
  alignOpticsMirrors: () => void;
  triggerEmergencyStop: () => void;
  resetSensors: () => void;

  // Machine Anatomy X-Ray Mode & Bi-directional Component Highlighting
  isXRayMode: boolean;
  hoveredComponentId: string | null;
  setXRayMode: (enabled: boolean) => void;
  toggleXRayMode: () => void;
  setHoveredComponentId: (id: string | null) => void;

  // Machine Power Switch State for Floor 1 machines
  machinePower: Record<MachineId, boolean>;
  toggleMachinePower: (id: MachineId) => void;
  setMachinePower: (id: MachineId, on: boolean) => void;

  // Aptomat Circuit Breaker State (4 tube lights & 8 ceiling lamps)
  isAptomatOn: boolean;
  toggleAptomat: () => void;
  setAptomat: (on: boolean) => void;
  isCeilingLampsAptomatOn: boolean;
  toggleCeilingLampsAptomat: () => void;
  setCeilingLampsAptomat: (on: boolean) => void;
}

type SensorField = 'sampleTemperature' | 'chillerFlowRate' | 'smokeDensity';

export const createMachineSlice: StateCreator<LabState, [], [], MachineSlice> = (set, get) => {
  const applyLoadedDesign = (
    designId: string,
    designName: string,
    toolpaths: Point2D[][],
    toastText: string
  ) => {
    sound.playClick();
    set({
      currentDesignId: designId,
      currentDesignName: designName,
      currentToolpaths: toolpaths,
      cutProgress: 0,
      isCuttingJob: false,
      isPartDetached: false,
      actionMessage: createActionToast(toastText, 'success'),
    });
  };

  const applyAptomatState = (
    field: 'isAptomatOn' | 'isCeilingLampsAptomatOn',
    on: boolean
  ) => {
    sound.playRelayClick();
    const text =
      field === 'isAptomatOn'
        ? on
          ? 'ĐÃ ĐÓNG APTOMAT 4 ĐÈN DÀI (ON) — 4 cụm đèn LED tuýp xưởng đã bật nguồn!'
          : 'ĐÃ NGẮT APTOMAT 4 ĐÈN DÀI (OFF) — 4 cụm đèn LED tuýp xưởng đã ngắt điện an toàn!'
        : on
        ? 'ĐÃ ĐÓNG APTOMAT 8 ĐÈN ÂM TRẦN (ON) — 8 cụm đèn trần phòng lab đã bật sáng!'
        : 'ĐÃ NGẮT APTOMAT 8 ĐÈN ÂM TRẦN (OFF) — 8 cụm đèn trần phòng lab đã ngắt điện an toàn!';

    set({
      [field]: on,
      actionMessage: createActionToast(text, on ? 'success' : 'warning'),
    });
  };

  const applySafetySensorReading = (
    field: SensorField,
    value: number,
    isTripped: boolean,
    otherSensorsTripped: boolean,
    tripAlertText: string
  ) => {
    if (isTripped && !get().isAlarmBuzzerActive) {
      sound.startAlarmBuzzer();
    } else if (!isTripped && !otherSensorsTripped) {
      sound.stopAlarmBuzzer();
    }

    if (isTripped && get().isCuttingJob) {
      sound.playInterlockTripSound();
      sound.stopLaserHum();
      set({
        [field]: value,
        isCuttingJob: false,
        interlockTriggered: true,
        isAlarmBuzzerActive: true,
        actionMessage: createActionToast(tripAlertText, 'error'),
      });
      return;
    }

    set({
      [field]: value,
      isAlarmBuzzerActive: isTripped || otherSensorsTripped,
    });
  };

  const tripStartCuttingSensorGuard = (message: string): false => {
    sound.playInterlockTripSound();
    sound.startAlarmBuzzer();
    set({
      interlockTriggered: true,
      isAlarmBuzzerActive: true,
      actionMessage: createActionToast(message, 'error'),
    });
    return false;
  };

  const persistedCalibration = loadCalibrationStateFromStorage();

  return {
    isMachineRunning: true,
    isLidOpen: false,
    isCuttingJob: false,
    cutProgress: 0,
    interlockTriggered: false,

    // Default vector CAD design: Spur Gear
    currentDesignId: PRESET_DESIGNS[0].id,
    currentDesignName: PRESET_DESIGNS[0].name,
    currentToolpaths: PRESET_DESIGNS[0].paths,
    isFraming: false,
    chillerStatus: 'normal',

    // Laser Process Technology Tuning Parameters (P, v, f, focalOffsetMm, passes)
    laserPowerWatts: INITIAL_LASER_PARAMETERS.laserPowerWatts,
    scanSpeedMmS: INITIAL_LASER_PARAMETERS.scanSpeedMmS,
    pulseFrequencyKhz: INITIAL_LASER_PARAMETERS.pulseFrequencyKhz,
    focalOffsetMm: INITIAL_LASER_PARAMETERS.focalOffsetMm,
    passes: INITIAL_LASER_PARAMETERS.passes,

    // Machine Calibration Profiles
    customCalibrationProfiles: persistedCalibration.customProfiles,
    activeCalibrationProfileIds: persistedCalibration.activeProfileIds,

    // Sensor Station Telemetry & Interactive Fault Injection
    sampleTemperature: INITIAL_SENSOR_TELEMETRY.sampleTemperature,
    chillerFlowRate: INITIAL_SENSOR_TELEMETRY.chillerFlowRate,
    smokeDensity: INITIAL_SENSOR_TELEMETRY.smokeDensity,
    isAlarmBuzzerActive: INITIAL_SENSOR_TELEMETRY.isAlarmBuzzerActive,
    isFumeExtractorOn: true,
    isWorkpieceClamped: true,
    hasRunFrameTest: false,
    lensContaminationFactor: 0,
    mirrorMisalignmentMm: { dx: 0, dy: 0 },

    // Machine Anatomy X-Ray Mode & Bi-directional Component Highlighting
    isXRayMode: false,
    hoveredComponentId: null,

    // Power switches & Aptomat breakers
    machinePower: { ...INITIAL_MACHINE_POWER },
    isAptomatOn: true,
    isCeilingLampsAptomatOn: true,

    toggleAptomat: () => applyAptomatState('isAptomatOn', !get().isAptomatOn),
    setAptomat: (on) => applyAptomatState('isAptomatOn', on),

    toggleCeilingLampsAptomat: () =>
      applyAptomatState('isCeilingLampsAptomatOn', !get().isCeilingLampsAptomatOn),
    setCeilingLampsAptomat: (on) => applyAptomatState('isCeilingLampsAptomatOn', on),

    setXRayMode: (enabled) => set({ isXRayMode: enabled }),
    toggleXRayMode: () => {
      sound.playClick();
      set({ isXRayMode: !get().isXRayMode });
    },
    setHoveredComponentId: (id) => set({ hoveredComponentId: id }),

    toggleMachinePower: (id) => {
      sound.playRelayClick();
      const current = get().machinePower[id] ?? true;
      const next = !current;
      const machineName = STATIONS[id]?.shortName || id;

      set({
        machinePower: {
          ...get().machinePower,
          [id]: next,
        },
        actionMessage: createActionToast(
          next
            ? `Đã BẬT công tắc nguồn điện động lực cho ${machineName}.`
            : `Đã TẮT toàn bộ nguồn điện cho ${machineName}.`,
          next ? 'success' : 'warning'
        ),
      });
    },

    setMachinePower: (id, on) => {
      sound.playRelayClick();
      set({
        machinePower: {
          ...get().machinePower,
          [id]: on,
        },
      });
    },

    toggleMachineRunning: () => {
      sound.playRelayClick();
      const willBeRunning = !get().isMachineRunning;
      const activeId = get().activeStationId;

      if (willBeRunning && activeId && !get().isLidOpen) {
        sound.startLaserHum(activeId);
      } else {
        sound.stopLaserHum();
      }

      set({ isMachineRunning: willBeRunning });
    },

    toggleLid: () => {
      const willBeOpen = !get().isLidOpen;
      sound.playHingeSound(willBeOpen);

      const isRunning = get().isMachineRunning;
      const isCutting = get().isCuttingJob;

      if (willBeOpen) {
        // Opening lid while laser active trips safety interlock
        if (isRunning || isCutting) {
          sound.playInterlockTripSound();
          sound.stopLaserHum();
          set({
            isLidOpen: true,
            isCuttingJob: false,
            cutProgress: 0,
            interlockTriggered: true,
            actionMessage: createActionToast(
              'CẢNH BÁO: Khóa liên động (Safety Interlock) đã ngắt tia laser vì nắp máy đang mở!',
              'error'
            ),
          });
          return;
        }

        set({
          isLidOpen: true,
          interlockTriggered: false,
          actionMessage: createActionToast(
            'Đã mở nắp khoang máy. Bạn có thể thay đổi phôi vật liệu hoặc kiểm tra bàn gia công.',
            'info'
          ),
        });
      } else {
        const activeId = get().activeStationId;
        if (isRunning && activeId) {
          sound.startLaserHum(activeId);
        }

        set({
          isLidOpen: false,
          interlockTriggered: false,
          actionMessage: createActionToast(
            'Đã đóng nắp máy an toàn. Mạch liên động bảo vệ (Interlock) đã kích hoạt.',
            'success'
          ),
        });
      }
    },

    setLidOpen: (open) => {
      if (open !== get().isLidOpen) {
        get().toggleLid();
      }
    },

    startCuttingJob: () => {
      const {
        appMode,
        isSopSessionActive,
        sopWorkflowId,
        isLidOpen,
        activeStationId,
        selectedMaterial,
        currentDesignName,
        chillerFlowRate,
        sampleTemperature,
        smokeDensity,
        laserPowerWatts,
        scanSpeedMmS,
        activeCalibrationProfileIds,
        customCalibrationProfiles,
      } = get();

      const machineId = activeStationId || 'CO2_LASER';

      // -1. SOP Training Safety Gate (strict verification of PPE wavelength/OD, interlock, clamping, power, exhaust)
      if (appMode === 'training_sop' && isSopSessionActive) {
        const snap = buildSopHardwareSnapshot(get());
        const target =
          sopWorkflowId === 'CO2_LASER_CUT' || sopWorkflowId === 'UV_LASER_PROCESS'
            ? sopWorkflowId
            : machineId;
        const gate = evaluatePreFireSafetyGate(target, snap);

        if (!gate.allowed) {
          sound.playInterlockTripSound();
          for (const v of gate.blockingViolations) {
            get().recordSopViolation(v.stepKey, v.severity, v.pointsDeducted, v.message);
          }
          set({
            interlockTriggered: true,
            actionMessage: createActionToast(gate.blockingViolations[0].message, 'error'),
          });
          return false;
        }

        for (const w of gate.minorWarnings) {
          get().recordSopViolation(w.stepKey, w.severity, w.pointsDeducted, w.message);
        }
      }

      // -0.5. Thermal Runaway Fire Fault Trigger (high power + ultra-slow speed on organic Acrylic/Wood)
      const calProfile = resolveCalibrationProfile(
        machineId,
        activeCalibrationProfileIds,
        customCalibrationProfiles
      );
      if (
        detectThermalRunawayCondition(
          machineId,
          selectedMaterial,
          laserPowerWatts,
          scanSpeedMmS,
          calProfile.nominalPowerWatts
        )
      ) {
        get().injectFault('thermal_runaway_fire');
        return false;
      }

      // 0. Safety Sensor Threshold Checks
      if (chillerFlowRate < SENSOR_SAFETY_THRESHOLDS.minChillerFlowLMin) {
        return tripStartCuttingSensorGuard(
          `KHÔNG THỂ PHÁT TIA: Lưu lượng nước làm mát Chiller quá thấp (${chillerFlowRate.toFixed(1)} L/min < 2.0 L/min)! Cảnh báo nổ bóng laser.`
        );
      }

      if (sampleTemperature > SENSOR_SAFETY_THRESHOLDS.maxSampleTempC) {
        return tripStartCuttingSensorGuard(
          `KHÔNG THỂ PHÁT TIA: Cảm biến phát hiện phôi quá nhiệt (${sampleTemperature.toFixed(1)}°C > 95°C)! Nguy cơ cháy nổ.`
        );
      }

      if (smokeDensity > SENSOR_SAFETY_THRESHOLDS.maxSmokeDensityPpm) {
        return tripStartCuttingSensorGuard(
          `KHÔNG THỂ PHÁT TIA: Mật độ khói khoang cắt vượt ngưỡng (${smokeDensity.toFixed(0)} ppm > 60 ppm)! Kiểm tra quạt hút.`
        );
      }

      // 1. Safety Interlock check: lid must be closed
      if (isLidOpen) {
        sound.playInterlockTripSound();
        set({
          interlockTriggered: true,
          actionMessage: createActionToast(
            'KHÔNG THỂ PHÁT TIA: Khóa liên động (Interlock) đang ngắt mạch! Hãy đóng nắp máy trước khi cắt (Phím O).',
            'error'
          ),
        });
        return false;
      }

      const machineIdCheck = activeStationId || 'CO2_LASER';
      const matConfig = resolveMaterialItem(selectedMaterial, get().customMaterials);
      const interaction = matConfig?.interactions?.[machineIdCheck];

      // 2. Physical Reflectivity / Damage check
      if (interaction && interaction.status === 'BLOCKED_REFLECTIVE') {
        sound.playInterlockTripSound();
        set({
          actionMessage: createActionToast(
            `NGUY HIỂM: ${interaction.statusText}! ${interaction.effectDescription}`,
            'error'
          ),
        });
        return false;
      }

      // 3. Ineffective check
      if (interaction && interaction.status === 'INEFFECTIVE') {
        sound.playClick();
        set({
          actionMessage: createActionToast(
            `KHÔNG HIỆU QUẢ: ${interaction.statusText}. ${interaction.effectDescription}`,
            'warning'
          ),
        });
        return false;
      }

      // 4. Valid cut/engrave operation
      sound.playRelayClick();
      sound.startLaserHum(machineIdCheck);

      if (get().isSopSessionActive) {
        get().logSopEvent(
          'STEP_PASS',
          `Phát tia gia công an toàn trên ${machineIdCheck} (đã qua toàn bộ khóa liên động SOP).`
        );
      }

      set({
        isCuttingJob: true,
        isKnowledgePanelCollapsed: true,
        cutProgress: 0,
        isMachineRunning: true,
        interlockTriggered: false,
        isPartDetached: false,
        actionMessage: createActionToast(
          `Bắt đầu cắt vector "${currentDesignName}" trên ${matConfig.name}...`,
          'info'
        ),
      });

      return true;
    },

    stopCuttingJob: () => {
      sound.stopLaserHum();
      sound.playRelayClick();
      set({
        isCuttingJob: false,
        cutProgress: 0,
        actionMessage: createActionToast('Đã hủy chu trình cắt/khắc.', 'info'),
      });
    },

    setCutProgress: (progress) => {
      const prev = get().cutProgress;
      if (prev < 100 && progress >= 100) {
        const machineId = get().activeStationId || 'CO2_LASER';
        const station = STATIONS[machineId] || STATIONS.CO2_LASER;
        const {
          customMaterials,
          activeCalibrationProfileIds,
          customCalibrationProfiles,
        } = get();
        const mat = resolveMaterialItem(get().selectedMaterial, customMaterials);
        const calibrationProfile = resolveCalibrationProfile(
          machineId,
          activeCalibrationProfileIds,
          customCalibrationProfiles
        );
        const p = get().laserPowerWatts;
        const v = Math.max(1, get().scanSpeedMmS);
        const f = get().pulseFrequencyKhz;
        const focalOffsetMm = get().focalOffsetMm;
        const passes = get().passes;
        const mode = get().processMode;

        // Dynamic Quantitative Laser Physics Simulation
        const sim = simulateLaserPhysics(p, v, f, machineId, get().selectedMaterial, mode, {
          focalOffsetMm,
          passes,
          calibrationProfile,
          customMaterials,
        });

        const job: ProcessedJobInfo = {
          machineId,
          machineName: station.name,
          wavelength: station.wavelength,
          material: get().selectedMaterial,
          materialName: mat.name,
          designName: get().currentDesignName,
          processMode: mode,
          powerWatts: p,
          speedMmS: v,
          frequencyKhz: f,
          energyDensityJPerMm: sim.energyDensityJPerMm,
          kerfWidthMm: sim.kerfWidthMm,
          hazQuality: sim.hazQuality,
          actualDepthMm: sim.actualDepthMm,
          targetThicknessMm: sim.targetThicknessMm,
          isCutThrough: sim.isCutThrough,
          cutThroughPercentage: sim.cutThroughPercentage,
          pulseOverlapPercent: sim.pulseOverlapPercent,
          surfaceRoughnessRaUm: sim.surfaceRoughnessRaUm,
          contrastRatioCm: sim.contrastRatioCm,
          surfaceFinishDescription: sim.surfaceFinishDescription,
          qualityRating: sim.qualityRating,
          scientificFeedback: sim.scientificFeedback,
          timestamp: Date.now(),
          focalOffsetMm,
          passes,
          fluenceJPerCm2: sim.fluenceJPerCm2,
          hazWidthUm: sim.hazWidthUm,
          thermalRiskScore: sim.thermalRiskScore,
          edgeStatus: sim.edgeStatus,
          effectivePowerWatts: sim.effectivePowerWatts,
          powerEfficiencyFactor: sim.powerEfficiencyFactor,
          calibrationProfileId: calibrationProfile.id,
          calibrationProfileName: calibrationProfile.name,
        };

        sound.stopLaserHum();
        sound.playCutCompleteSound();

        let toastText = `HOÀN THÀNH: Đã gia công xong "${job.designName}" trên ${mat.name}! Nhấn [G] hoặc nhấp nút để lấy mẫu ra kiểm tra.`;
        let toastType: 'success' | 'warning' = 'success';

        if (mode === 'CUT' && !sim.isCutThrough) {
          toastText = `CẢNH BÁO: Đã chạy xong nhưng VẾT CẮT CHƯA ĐỨT PHÔI (độ sâu ${sim.actualDepthMm}mm / ${sim.targetThicknessMm}mm - ${sim.cutThroughPercentage}%)! Chi tiết bị dính kẹt. Nhấn [G] xem mẫu.`;
          toastType = 'warning';
        }

        set({
          cutProgress: 100,
          isCuttingJob: false,
          lastProcessedJob: job,
          actionMessage: createActionToast(toastText, toastType),
        });
        return;
      }
      set({ cutProgress: progress });
    },

    selectPresetDesign: (designId) => {
      const preset = PRESET_DESIGNS.find((d) => d.id === designId);
      if (!preset) return;
      applyLoadedDesign(
        preset.id,
        preset.name,
        preset.paths,
        `Đã nạp file thiết kế: "${preset.name}" vào bộ nhớ máy CNC laser.`
      );
    },

    setCustomToolpaths: (paths, name = 'Bản vẽ tay tự do (Custom CAD)') => {
      applyLoadedDesign(
        'CUSTOM_DRAWING',
        name,
        paths,
        `Đã biên dịch ${paths.length} đường vector và nạp vào máy laser!`
      );
    },

    setCustomTextDesign: (text) => {
      const paths = generateTextPaths(text);
      if (!paths.length) return;
      applyLoadedDesign(
        'CUSTOM_TEXT',
        `Khắc chữ "${text}"`,
        paths,
        `Đã biên dịch chữ vector "${text}" thành mã lệnh G-code!`
      );
    },

    startFraming: () => {
      sound.playClick();
      const bbox = computeBoundingBox(get().currentToolpaths);
      const mmW = Math.round(bbox.width * 100);
      const mmH = Math.round(bbox.height * 100);

      if (get().isSopSessionActive) {
        get().logSopEvent('STEP_PASS', `Đã chạy thử khung biên Frame Test (${mmW}×${mmH} mm).`);
      }

      set({
        isFraming: true,
        hasRunFrameTest: true,
        actionMessage: createActionToast(
          `Đang quét khung bao viền (Frame): ${mmW}mm × ${mmH}mm. Đầu laser dẫn hướng không phát tia cắt.`,
          'info'
        ),
      });

      // Auto-stop framing after ~4 seconds if not stopped manually
      setTimeout(() => {
        if (get().isFraming) {
          set({ isFraming: false });
        }
      }, 4200);
    },

    stopFraming: () => {
      set({ isFraming: false });
    },

    autoFitCurrentDesign: () => {
      sound.playClick();
      const fitted = autoFitToolpaths(get().currentToolpaths, 0.76);
      set({
        currentToolpaths: fitted,
        cutProgress: 0,
        actionMessage: createActionToast(
          'Đã căn chỉnh tự động: Thiết kế đã được thu phóng và đặt ngay ngắn trong lòng phôi.',
          'success'
        ),
      });
    },

    scaleCurrentDesign: (factor) => {
      sound.playClick();
      const paths = get().currentToolpaths;
      const bbox = computeBoundingBox(paths);
      const scaled: Point2D[][] = paths.map((stroke) =>
        stroke.map(
          ([x, y]) =>
            [
              bbox.centerX + (x - bbox.centerX) * factor,
              bbox.centerY + (y - bbox.centerY) * factor,
            ] as Point2D
        )
      );
      set({ currentToolpaths: scaled, cutProgress: 0 });
    },

    nudgeCurrentDesign: (dx, dy) => {
      sound.playClick();
      const paths = get().currentToolpaths;
      const nudged: Point2D[][] = paths.map((stroke) =>
        stroke.map(([x, y]) => [x + dx, y + dy] as Point2D)
      );
      set({ currentToolpaths: nudged, cutProgress: 0 });
    },

    setChillerStatus: (status) =>
      set({
        chillerStatus: status,
        actionMessage: createActionToast(
          status === 'overheat'
            ? 'CẢNH BÁO MÁY LÀM LẠNH (CHILLER): Quá nhiệt cảnh báo! Nhiệt độ nước vượt ngưỡng an toàn.'
            : 'MÁY LÀM LẠNH (CHILLER): Trạng thái hoạt động bình thường (22.4°C, 4.8 L/M).',
          status === 'overheat' ? 'warning' : 'info'
        ),
      }),

    toggleChillerStatus: () => {
      const nextStatus: ChillerStatus = get().chillerStatus === 'normal' ? 'overheat' : 'normal';
      get().setChillerStatus(nextStatus);
    },

    setLaserPowerWatts: (p) => {
      const cal = resolveCalibrationProfile(
        get().activeStationId || 'CO2_LASER',
        get().activeCalibrationProfileIds,
        get().customCalibrationProfiles
      );
      const maxP = Math.max(1, cal.nominalPowerWatts);
      set({ laserPowerWatts: Number(Math.max(0.5, Math.min(maxP, p)).toFixed(2)) });
    },
    setScanSpeedMmS: (v) => {
      const cal = resolveCalibrationProfile(
        get().activeStationId || 'CO2_LASER',
        get().activeCalibrationProfileIds,
        get().customCalibrationProfiles
      );
      const maxV = Math.max(1000, cal.speedRangeMmS.max);
      const minV = Math.min(1, cal.speedRangeMmS.min);
      set({ scanSpeedMmS: Number(Math.max(minV, Math.min(maxV, v)).toFixed(2)) });
    },
    setPulseFrequencyKhz: (f) => {
      const cal = resolveCalibrationProfile(
        get().activeStationId || 'CO2_LASER',
        get().activeCalibrationProfileIds,
        get().customCalibrationProfiles
      );
      const maxF = Math.max(100, cal.frequencyRangeKhz.max);
      const minF = Math.min(1, cal.frequencyRangeKhz.min);
      set({ pulseFrequencyKhz: Number(Math.max(minF, Math.min(maxF, f)).toFixed(2)) });
    },
    setFocalOffsetMm: (dz) => {
      const cal = resolveCalibrationProfile(
        get().activeStationId || 'CO2_LASER',
        get().activeCalibrationProfileIds,
        get().customCalibrationProfiles
      );
      const step = Math.max(0.001, cal.zStepMinMm);
      const quantized = Math.round(dz / step) * step;
      set({ focalOffsetMm: Number(Math.max(-10, Math.min(10, quantized)).toFixed(3)) });
    },
    setPasses: (n) => set({ passes: Math.max(1, Math.min(40, Math.round(n))) }),

    selectCalibrationProfile: (machineId, profileId) => {
      if (!isLaserMachineId(machineId)) return;
      const customProfiles = get().customCalibrationProfiles;
      const all = [...BUILTIN_CALIBRATION_PROFILES, ...customProfiles];
      const chosen = all.find((p) => p.id === profileId && p.machineId === machineId);
      if (!chosen) return;

      const nextActiveIds: Record<LaserMachineId, string> = {
        ...get().activeCalibrationProfileIds,
        [machineId]: chosen.id,
      };
      saveCalibrationStateToStorage({ customProfiles, activeProfileIds: nextActiveIds });
      sound.playClick();

      const nextP = Number(
        Math.max(0.5, Math.min(chosen.nominalPowerWatts, get().laserPowerWatts)).toFixed(2)
      );
      const nextV = Number(
        Math.max(chosen.speedRangeMmS.min, Math.min(chosen.speedRangeMmS.max, get().scanSpeedMmS)).toFixed(2)
      );
      const nextF = Number(
        Math.max(chosen.frequencyRangeKhz.min, Math.min(chosen.frequencyRangeKhz.max, get().pulseFrequencyKhz)).toFixed(2)
      );
      const step = Math.max(0.001, chosen.zStepMinMm);
      const nextZ = Number(
        Math.max(-10, Math.min(10, Math.round(get().focalOffsetMm / step) * step)).toFixed(3)
      );

      const maxEffPower = (chosen.nominalPowerWatts * chosen.powerEfficiencyFactor).toFixed(1);
      set({
        activeCalibrationProfileIds: nextActiveIds,
        laserPowerWatts: nextP,
        scanSpeedMmS: nextV,
        pulseFrequencyKhz: nextF,
        focalOffsetMm: nextZ,
        actionMessage: createActionToast(
          `Đã nạp hồ sơ "${chosen.name}" (P_hiệu dụng tối đa = ${maxEffPower}W/${chosen.nominalPowerWatts}W, f = ${chosen.focalLengthMm}mm, M² = ${chosen.mSquared}).`,
          'success'
        ),
      });
    },

    addCalibrationProfile: (raw, activate = true) => {
      const current = get().customCalibrationProfiles;
      const occupiedIds = new Set<string>([
        ...BUILTIN_CALIBRATION_PROFILES.map((p) => p.id),
        ...current.map((p) => p.id),
      ]);
      const res = validateAndBuildCalibrationProfile(raw, { occupiedIds });
      if (!res.ok || !res.profile) {
        return { ok: false, errors: res.errors };
      }

      const next = [...current, res.profile];
      const nextActive = activate
        ? { ...get().activeCalibrationProfileIds, [res.profile.machineId]: res.profile.id }
        : get().activeCalibrationProfileIds;
      saveCalibrationStateToStorage({
        customProfiles: next,
        activeProfileIds: nextActive,
      });

      set({
        customCalibrationProfiles: next,
        activeCalibrationProfileIds: nextActive,
      });
      if (activate) {
        get().selectCalibrationProfile(res.profile.machineId, res.profile.id);
      } else {
        set({
          actionMessage: createActionToast(
            `Đã tạo hồ sơ hiệu chuẩn "${res.profile.name}".`,
            'success'
          ),
        });
      }
      return { ok: true, profile: res.profile, errors: [] };
    },

    updateCalibrationProfile: (id, raw) => {
      const current = get().customCalibrationProfiles;
      const idx = current.findIndex((p) => p.id === id);
      if (idx < 0) {
        return { ok: false, errors: [`Không tìm thấy hồ sơ hiệu chuẩn "${id}".`] };
      }
      const rawObj =
        raw && typeof raw === 'object' && !Array.isArray(raw)
          ? { ...(raw as Record<string, unknown>), id }
          : raw;
      const res = validateAndBuildCalibrationProfile(rawObj, { preserveIdIfCustom: true });
      if (!res.ok || !res.profile) {
        return { ok: false, errors: res.errors };
      }

      const updated = { ...res.profile, id };
      const next = current.map((p, i) => (i === idx ? updated : p));
      saveCalibrationStateToStorage({
        customProfiles: next,
        activeProfileIds: get().activeCalibrationProfileIds,
      });
      sound.playClick();
      set({
        customCalibrationProfiles: next,
        actionMessage: createActionToast(`Đã cập nhật hồ sơ "${updated.name}".`, 'success'),
      });
      return { ok: true, profile: updated, errors: [] };
    },

    deleteCalibrationProfile: (id) => {
      const current = get().customCalibrationProfiles;
      const target = current.find((p) => p.id === id);
      if (!target) return;

      const next = current.filter((p) => p.id !== id);
      const activeIds = { ...get().activeCalibrationProfileIds };
      if (activeIds[target.machineId] === id) {
        activeIds[target.machineId] = DEFAULT_CALIBRATION_PROFILE_IDS[target.machineId];
      }
      saveCalibrationStateToStorage({
        customProfiles: next,
        activeProfileIds: activeIds,
      });
      sound.playClick();
      set({
        customCalibrationProfiles: next,
        activeCalibrationProfileIds: activeIds,
        actionMessage: createActionToast(`Đã xóa hồ sơ "${target.name}".`, 'info'),
      });
    },

    setSampleTemperature: (temp) =>
      applySafetySensorReading(
        'sampleTemperature',
        temp,
        temp > SENSOR_SAFETY_THRESHOLDS.maxSampleTempC,
        get().chillerFlowRate < SENSOR_SAFETY_THRESHOLDS.minChillerFlowLMin ||
          get().smokeDensity > SENSOR_SAFETY_THRESHOLDS.maxSmokeDensityPpm,
        `CẢNH BÁO NHIỆT ĐỘ: Cảm biến phát hiện phôi quá nhiệt (${temp.toFixed(1)}°C > 95°C)! Đã tự động ngắt phát tia laser.`
      ),

    setChillerFlowRate: (flow) =>
      applySafetySensorReading(
        'chillerFlowRate',
        flow,
        flow < SENSOR_SAFETY_THRESHOLDS.minChillerFlowLMin,
        get().sampleTemperature > SENSOR_SAFETY_THRESHOLDS.maxSampleTempC ||
          get().smokeDensity > SENSOR_SAFETY_THRESHOLDS.maxSmokeDensityPpm,
        `CẢNH BÁO LƯU LƯỢNG NƯỚC: Nước giải nhiệt Chiller tụt dưới 2.0 L/min (${flow.toFixed(1)} L/min)! Khóa liên động đã ngắt nguồn laser.`
      ),

    setSmokeDensity: (smoke) =>
      applySafetySensorReading(
        'smokeDensity',
        smoke,
        smoke > SENSOR_SAFETY_THRESHOLDS.maxSmokeDensityPpm,
        get().sampleTemperature > SENSOR_SAFETY_THRESHOLDS.maxSampleTempC ||
          get().chillerFlowRate < SENSOR_SAFETY_THRESHOLDS.minChillerFlowLMin,
        `CẢNH BÁO MẬT ĐỘ KHÓI: Cảm biến Tyndall phát hiện khói đậm đặc (${smoke.toFixed(0)} ppm > 60 ppm)! Đã ngắt tia laser khẩn cấp.`
      ),

    setFumeExtractorOn: (on) => {
      sound.playRelayClick();
      set({
        isFumeExtractorOn: on,
        actionMessage: createActionToast(
          on
            ? 'Đã BẬT quạt hút khói & tuần hoàn lọc khí.'
            : '⚠️ Đã TẮT quạt hút khói — nguy cơ tích tụ khói và bám muội thấu kính!',
          on ? 'info' : 'warning'
        ),
      });
    },

    toggleFumeExtractor: () => get().setFumeExtractorOn(!get().isFumeExtractorOn),

    setWorkpieceClamped: (clamped) => {
      sound.playMaterialPlaceSound();
      if (clamped && get().isSopSessionActive) {
        get().logSopEvent('STEP_PASS', 'Đã kẹp cố định phôi chuẩn xác trên bàn gia công.');
      }
      set({
        isWorkpieceClamped: clamped,
        actionMessage: createActionToast(
          clamped ? 'Đã kẹp chặt phôi trên bàn cắt.' : 'Đã nhả ngàm kẹp phôi.',
          'info'
        ),
      });
    },

    toggleWorkpieceClamped: () => get().setWorkpieceClamped(!get().isWorkpieceClamped),

    cleanLensContamination: () => {
      sound.playClick();
      set({
        lensContaminationFactor: 0,
        actionMessage: createActionToast(
          'Đã vệ sinh sạch muội bám trên thấu kính hội tụ ZnSe (Hiệu suất quang học 100%).',
          'success'
        ),
      });
    },

    alignOpticsMirrors: () => {
      sound.playClick();
      set({
        mirrorMisalignmentMm: { dx: 0, dy: 0 },
        actionMessage: createActionToast(
          'Đã cân chỉnh đồng trục 3 gương phản xạ quang học (ΔX=0, ΔY=0 mm).',
          'success'
        ),
      });
    },

    triggerEmergencyStop: () => {
      sound.playInterlockTripSound();
      sound.stopLaserHum();
      sound.startAlarmBuzzer();
      const hadFire = get().activeFaults.includes('thermal_runaway_fire');
      if (hadFire && get().isSopSessionActive) {
        get().logSopEvent(
          'STEP_PASS',
          'Đã bấm Emergency Stop (E-Stop) kịp thời khi xảy ra sự cố cháy phôi!'
        );
      }
      set({
        isMachineRunning: false,
        isCuttingJob: false,
        cutProgress: 0,
        interlockTriggered: true,
        isAlarmBuzzerActive: true,
        fireEStopAcknowledged: hadFire ? true : get().fireEStopAcknowledged,
        actionMessage: createActionToast(
          'DỪNG KHẨN CẤP (E-STOP): Đã ngắt toàn bộ nguồn cao áp, hệ thống laser và chiller!',
          'error'
        ),
      });
    },

    resetSensors: () => {
      if (
        get().activeFaults.includes('thermal_runaway_fire') &&
        !get().fireEStopAcknowledged
      ) {
        if (get().isSopSessionActive) {
          get().recordSopViolation(
            'safety_interlock',
            'CRITICAL',
            20,
            'Thử reset cảm biến cháy phôi trước khi bấm nút dừng khẩn cấp E-Stop!'
          );
        }
        sound.playInterlockTripSound();
        set({
          actionMessage: createActionToast(
            'TỪ CHỐI RESET: Phải bấm Dừng Khẩn Cấp (E-STOP) trước khi reset sự cố cháy phôi!',
            'error'
          ),
        });
        return;
      }

      sound.stopAlarmBuzzer();
      sound.playClick();
      const sensorFaultSet = new Set([
        'exhaust_failure',
        'chiller_overheat',
        'thermal_runaway_fire',
      ]);
      const remainingFaults = get().activeFaults.filter((id) => !sensorFaultSet.has(id));

      set({
        sampleTemperature: INITIAL_SENSOR_TELEMETRY.sampleTemperature,
        chillerFlowRate: INITIAL_SENSOR_TELEMETRY.chillerFlowRate,
        smokeDensity: INITIAL_SENSOR_TELEMETRY.smokeDensity,
        chillerStatus: 'normal',
        isFumeExtractorOn: true,
        isAlarmBuzzerActive: remainingFaults.length > 0,
        interlockTriggered: false,
        fireEStopAcknowledged: false,
        activeFaults: remainingFaults,
        actionMessage: createActionToast(
          'Hệ thống cảm biến đã được reset về trạng thái định mức bình thường.',
          'success'
        ),
      });
    },
  };
};
