import {
  BUILTIN_CALIBRATION_PROFILES,
  DEFAULT_CALIBRATION_PROFILE_IDS,
  isLaserMachineId,
} from '../data/calibrationProfiles';
import type { LaserMachineId, MachineCalibrationProfile } from '../types/lab';

export const CALIBRATION_STORAGE_KEY = 'phanulab.machineCalibration.v1';

export interface CalibrationValidationResult {
  ok: boolean;
  profile?: MachineCalibrationProfile;
  errors: string[];
}

export interface PersistedCalibrationState {
  customProfiles: MachineCalibrationProfile[];
  activeProfileIds: Record<LaserMachineId, string>;
}

function checkCalRange(
  val: unknown,
  label: string,
  min: number,
  max: number,
  errors: string[],
  inclusiveMin = true
): number | null {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    errors.push(`${label} phải là số hữu hạn (không nhận NaN/Infinity).`);
    return null;
  }
  const minFail = inclusiveMin ? val < min : val <= min;
  if (minFail || val > max) {
    errors.push(
      inclusiveMin
        ? `${label} (${val}) nằm ngoài miền [${min}, ${max}].`
        : `${label} (${val}) nằm ngoài miền (${min}, ${max}].`
    );
    return null;
  }
  return val;
}

function sanitizeProfileId(name: string, preferredId?: string, occupiedIds?: ReadonlySet<string>): string {
  const source = preferredId && preferredId.trim().length > 0 ? preferredId : name;
  const slug =
    source
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'cal_profile';
  const base = slug.startsWith('custom_cal_') ? slug.slice(0, 48) : `custom_cal_${slug.slice(0, 36)}`;
  if (!occupiedIds || !occupiedIds.has(base)) return base;
  let idx = 2;
  while (occupiedIds.has(`${base}_${idx}`)) idx++;
  return `${base}_${idx}`;
}

export function validateAndBuildCalibrationProfile(
  raw: unknown,
  options?: {
    preserveIdIfCustom?: boolean;
    occupiedIds?: ReadonlySet<string>;
  }
): CalibrationValidationResult {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['Hồ sơ hiệu chuẩn phải là một object hợp lệ.'] };
  }

  const obj = raw as Record<string, unknown>;
  const machineId = obj.machineId;
  if (typeof machineId !== 'string' || !isLaserMachineId(machineId as LaserMachineId)) {
    errors.push('Mã máy laser không hợp lệ (chỉ hỗ trợ CO2_LASER, UV_LASER, FIBER_LASER).');
  }
  const safeMachineId: LaserMachineId =
    typeof machineId === 'string' && isLaserMachineId(machineId as LaserMachineId)
      ? (machineId as LaserMachineId)
      : 'CO2_LASER';

  const name = typeof obj.name === 'string' ? obj.name.trim() : '';
  if (name.length < 2) {
    errors.push('Tên hồ sơ hiệu chuẩn phải có ít nhất 2 ký tự.');
  }

  const nominalPowerWatts =
    checkCalRange(obj.nominalPowerWatts, 'Công suất danh định (W)', 0, 5000, errors, false) ?? 60;
  const powerEfficiencyFactor =
    checkCalRange(obj.powerEfficiencyFactor, 'Hệ số suy hao hiệu dụng', 0.5, 1.0, errors) ?? 1.0;
  const mSquared =
    checkCalRange(obj.mSquared, 'Hệ số chất lượng chùm M²', 1.0, 20.0, errors) ?? 1.2;
  const focalLengthMm =
    checkCalRange(obj.focalLengthMm, 'Tiêu cự thấu kính f (mm)', 10, 1000, errors) ?? 50.8;
  const zStepMinMm =
    checkCalRange(obj.zStepMinMm, 'Bước dịch chuyển trục Z (mm)', 0.001, 5, errors) ?? 0.1;

  const workAreaObj =
    obj.workAreaMm && typeof obj.workAreaMm === 'object' ? (obj.workAreaMm as Record<string, unknown>) : {};
  const xMax = checkCalRange(workAreaObj.xMax, 'Vùng làm việc X_max (mm)', 0, 5000, errors, false) ?? 400;
  const yMax = checkCalRange(workAreaObj.yMax, 'Vùng làm việc Y_max (mm)', 0, 5000, errors, false) ?? 400;

  const speedObj =
    obj.speedRangeMmS && typeof obj.speedRangeMmS === 'object'
      ? (obj.speedRangeMmS as Record<string, unknown>)
      : {};
  const speedMin = checkCalRange(speedObj.min, 'Tốc độ tối thiểu (mm/s)', 0, 10000, errors, false) ?? 5;
  const speedMax = checkCalRange(speedObj.max, 'Tốc độ tối đa (mm/s)', 0, 20000, errors, false) ?? 800;
  if (speedMax < speedMin) {
    errors.push('Tốc độ tối đa phải lớn hơn hoặc bằng tốc độ tối thiểu.');
  }

  const freqObj =
    obj.frequencyRangeKhz && typeof obj.frequencyRangeKhz === 'object'
      ? (obj.frequencyRangeKhz as Record<string, unknown>)
      : {};
  const freqMin = checkCalRange(freqObj.min, 'Tần số tối thiểu (kHz)', 0, 5000, errors, false) ?? 5;
  const freqMax = checkCalRange(freqObj.max, 'Tần số tối đa (kHz)', 0, 5000, errors, false) ?? 100;
  if (freqMax < freqMin) {
    errors.push('Tần số tối đa phải lớn hơn hoặc bằng tần số tối thiểu.');
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const defaultWavelengthByMachine: Record<LaserMachineId, number> = {
    CO2_LASER: 10600,
    UV_LASER: 355,
    FIBER_LASER: 1064,
  };
  const defaultOpMode: Record<LaserMachineId, 'CW' | 'PULSED'> = {
    CO2_LASER: 'CW',
    UV_LASER: 'PULSED',
    FIBER_LASER: 'PULSED',
  };

  const wavelengthNm =
    typeof obj.wavelengthNm === 'number' && Number.isFinite(obj.wavelengthNm) && obj.wavelengthNm >= 100
      ? obj.wavelengthNm
      : defaultWavelengthByMachine[safeMachineId];

  const operationMode: 'CW' | 'PULSED' =
    obj.operationMode === 'CW' || obj.operationMode === 'PULSED'
      ? obj.operationMode
      : defaultOpMode[safeMachineId];

  const defaultPulseWidthNs =
    operationMode === 'CW'
      ? 0
      : typeof obj.defaultPulseWidthNs === 'number' && Number.isFinite(obj.defaultPulseWidthNs) && obj.defaultPulseWidthNs >= 1
      ? obj.defaultPulseWidthNs
      : safeMachineId === 'UV_LASER'
      ? 15
      : 45;

  const builtinIds = new Set(BUILTIN_CALIBRATION_PROFILES.map((p) => p.id));
  const preferredId = typeof obj.id === 'string' ? obj.id.trim() : undefined;
  const id =
    options?.preserveIdIfCustom && preferredId && !builtinIds.has(preferredId)
      ? preferredId
      : sanitizeProfileId(name, preferredId, options?.occupiedIds);

  return {
    ok: true,
    errors: [],
    profile: {
      id,
      machineId: safeMachineId,
      name,
      sourceType:
        typeof obj.sourceType === 'string' && obj.sourceType.trim().length > 0
          ? obj.sourceType.trim()
          : `Custom ${safeMachineId} Calibration`,
      wavelengthNm,
      nominalPowerWatts,
      powerEfficiencyFactor: Number(powerEfficiencyFactor.toFixed(3)),
      mSquared: Number(mSquared.toFixed(3)),
      focalLengthMm: Number(focalLengthMm.toFixed(2)),
      workAreaMm: { xMax, yMax },
      zStepMinMm: Number(zStepMinMm.toFixed(4)),
      speedRangeMmS: { min: speedMin, max: speedMax },
      frequencyRangeKhz: { min: freqMin, max: freqMax },
      operationMode,
      defaultPulseWidthNs,
      notes: typeof obj.notes === 'string' ? obj.notes.trim() : undefined,
      isCustom: true,
      updatedAt: Date.now(),
    },
  };
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Ignore storage access failures in headless contexts
  }
  return null;
}

export function loadCalibrationStateFromStorage(): PersistedCalibrationState {
  const defaults: PersistedCalibrationState = {
    customProfiles: [],
    activeProfileIds: { ...DEFAULT_CALIBRATION_PROFILE_IDS },
  };
  const storage = getSafeStorage();
  if (!storage) return defaults;

  try {
    const raw = storage.getItem(CALIBRATION_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return defaults;

    const occupied = new Set(BUILTIN_CALIBRATION_PROFILES.map((p) => p.id));
    const customProfiles: MachineCalibrationProfile[] = [];
    if (Array.isArray(parsed.customProfiles)) {
      for (const entry of parsed.customProfiles) {
        const res = validateAndBuildCalibrationProfile(entry, {
          preserveIdIfCustom: true,
          occupiedIds: occupied,
        });
        if (res.ok && res.profile && !occupied.has(res.profile.id)) {
          occupied.add(res.profile.id);
          customProfiles.push(res.profile);
        }
      }
    }

    const activeProfileIds: Record<LaserMachineId, string> = { ...DEFAULT_CALIBRATION_PROFILE_IDS };
    if (parsed.activeProfileIds && typeof parsed.activeProfileIds === 'object') {
      const act = parsed.activeProfileIds as Record<string, unknown>;
      (['CO2_LASER', 'UV_LASER', 'FIBER_LASER'] as const).forEach((mId) => {
        const candidate = act[mId];
        if (typeof candidate === 'string' && occupied.has(candidate)) {
          activeProfileIds[mId] = candidate;
        }
      });
    }

    return { customProfiles, activeProfileIds };
  } catch {
    return defaults;
  }
}

export function saveCalibrationStateToStorage(state: PersistedCalibrationState): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.setItem(CALIBRATION_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}
