import type { StateCreator } from 'zustand';
import type { ProcessMode } from '../../types/lab';
import type { LabState } from '../useLabStore';
import {
  BUILTIN_MATERIAL_IDS,
  MaterialItem,
  MaterialType,
  resolveMaterialItem,
} from '../../data/materialsConfig';
import { resolveCalibrationProfile } from '../../data/calibrationProfiles';
import { sound } from '../../utils/audioSystem';
import { getRecommendedParameters } from '../../utils/laserPhysicsEngine';
import {
  createDraftFromMaterial,
  exportCustomMaterialsToJson,
  importCustomMaterialsFromJson,
  loadCustomMaterialsFromStorage,
  saveCustomMaterialsToStorage,
  validateAndBuildCustomMaterial,
} from '../../utils/customMaterialRegistry';
import { createActionToast, createInitialEngravingDepthMap } from '../initialState';

export interface MaterialMutationOutcome {
  ok: boolean;
  material?: MaterialItem;
  errors: string[];
}

export interface MaterialImportOutcome {
  ok: boolean;
  importedCount: number;
  rejectedCount: number;
  errors: string[];
}

/**
 * Store slice covering active material, user-defined custom material library,
 * laser processing mode, engraving heightmap buffer, and recommended parameters lookup.
 */
export interface PhysicsSlice {
  selectedMaterial: MaterialType;
  setSelectedMaterial: (material: MaterialType) => void;

  // User-defined custom material library persisted to localStorage
  customMaterials: MaterialItem[];
  addCustomMaterial: (raw: unknown) => MaterialMutationOutcome;
  updateCustomMaterial: (id: string, raw: unknown) => MaterialMutationOutcome;
  cloneMaterialAsCustom: (sourceId: MaterialType) => MaterialMutationOutcome;
  deleteCustomMaterial: (id: string) => void;
  importCustomMaterialsJson: (
    jsonText: string,
    mode?: 'merge' | 'replace'
  ) => MaterialImportOutcome;
  exportCustomMaterialsJson: () => string;

  // Laser Processing Mode: Through Cut, Surface Engrave, Color Annealing, Relief 2.5D
  processMode: ProcessMode & any;
  setProcessMode: (mode: ProcessMode) => void;

  // Real-time engraving depth map buffer (256x256 float values)
  engravingDepthMap: Float32Array;
  setEngravingDepthMap: (depthMap: Float32Array) => void;
  resetEngravingDepthMap: () => void;

  // Apply physically optimal (P, v, f) preset for active machine + material + processMode
  applyRecommendedParameters: () => void;
}

export const createPhysicsSlice: StateCreator<LabState, [], [], PhysicsSlice> = (set, get) => ({
  selectedMaterial: 'WOOD',
  customMaterials: loadCustomMaterialsFromStorage(),
  processMode: 'through-cut',
  engravingDepthMap: createInitialEngravingDepthMap(),

  setSelectedMaterial: (material) => {
    sound.playMaterialPlaceSound();
    const { customMaterials, activeCalibrationProfileIds, customCalibrationProfiles } = get();
    const item = resolveMaterialItem(material, customMaterials);
    const machineId = get().activeStationId || 'CO2_LASER';
    const mode = get().processMode;
    const calibrationProfile = resolveCalibrationProfile(
      machineId,
      activeCalibrationProfileIds,
      customCalibrationProfiles
    );
    const rec = getRecommendedParameters(machineId, material, mode, {
      customMaterials,
      calibrationProfile,
    });

    set({
      selectedMaterial: item.id,
      cutProgress: 0,
      isCuttingJob: false,
      isPartDetached: false,
      actionMessage: createActionToast(
        `Đã nạp phôi: ${item.name}! 💡 Khuyến nghị ${rec.standardScenarioCode}: P = ${rec.powerWatts}W, v = ${rec.speedMmS}mm/s, f = ${rec.frequencyKhz}kHz.`,
        'success'
      ),
    });
  },

  addCustomMaterial: (raw) => {
    const current = get().customMaterials;
    const occupiedIds = new Set<string>([
      ...BUILTIN_MATERIAL_IDS,
      ...current.map((m) => m.id),
    ]);
    const res = validateAndBuildCustomMaterial(raw, { occupiedIds });
    if (!res.ok || !res.material) {
      return { ok: false, errors: res.errors };
    }
    const next = [...current, res.material];
    saveCustomMaterialsToStorage(next);
    sound.playClick();
    set({
      customMaterials: next,
      actionMessage: createActionToast(
        `Đã thêm vật liệu tùy chỉnh: "${res.material.name}".`,
        'success'
      ),
    });
    return { ok: true, material: res.material, errors: [] };
  },

  updateCustomMaterial: (id, raw) => {
    const current = get().customMaterials;
    const existingIdx = current.findIndex((m) => m.id === id);
    if (existingIdx < 0) {
      return { ok: false, errors: [`Không tìm thấy vật liệu tùy chỉnh "${id}".`] };
    }
    const rawObj =
      raw && typeof raw === 'object' && !Array.isArray(raw)
        ? { ...(raw as Record<string, unknown>), id }
        : raw;

    const res = validateAndBuildCustomMaterial(rawObj, { preserveIdIfCustom: true });
    if (!res.ok || !res.material) {
      return { ok: false, errors: res.errors };
    }

    const updated = { ...res.material, id };
    const next = current.map((m, idx) => (idx === existingIdx ? updated : m));
    saveCustomMaterialsToStorage(next);
    sound.playClick();
    set({
      customMaterials: next,
      actionMessage: createActionToast(
        `Đã cập nhật thông số vật liệu "${updated.name}".`,
        'success'
      ),
    });
    return { ok: true, material: updated, errors: [] };
  },

  cloneMaterialAsCustom: (sourceId) => {
    const current = get().customMaterials;
    const source = resolveMaterialItem(sourceId, current);
    const draft = createDraftFromMaterial(source, 'clone');
    const res = get().addCustomMaterial(draft);
    if (res.ok && res.material) {
      set({ selectedMaterial: res.material.id });
    }
    return res;
  },

  deleteCustomMaterial: (id) => {
    const current = get().customMaterials;
    const target = current.find((m) => m.id === id);
    if (!target) return;

    const next = current.filter((m) => m.id !== id);
    saveCustomMaterialsToStorage(next);
    sound.playClick();

    const wasSelected = get().selectedMaterial === id;
    set({
      customMaterials: next,
      selectedMaterial: wasSelected ? 'WOOD' : get().selectedMaterial,
      isPartDetached: wasSelected ? false : get().isPartDetached,
      actionMessage: createActionToast(`Đã xóa vật liệu "${target.name}".`, 'info'),
    });
  },

  importCustomMaterialsJson: (jsonText, mode = 'merge') => {
    const current = get().customMaterials;
    const existingIds = mode === 'replace' ? [] : current.map((m) => m.id);
    const res = importCustomMaterialsFromJson(jsonText, existingIds);
    if (res.validMaterials.length === 0) {
      return {
        ok: false,
        importedCount: 0,
        rejectedCount: res.rejectedCount,
        errors: res.errors,
      };
    }

    const next = mode === 'replace' ? res.validMaterials : [...current, ...res.validMaterials];
    saveCustomMaterialsToStorage(next);
    sound.playClick();
    set({
      customMaterials: next,
      selectedMaterial:
        mode === 'replace' && next.every((m) => m.id !== get().selectedMaterial)
          ? 'WOOD'
          : get().selectedMaterial,
      actionMessage: createActionToast(
        res.rejectedCount > 0
          ? `Đã nhập ${res.validMaterials.length} vật liệu (bỏ qua ${res.rejectedCount} mục lỗi schema).`
          : `Đã nhập thành công ${res.validMaterials.length} vật liệu vào thư viện!`,
        res.rejectedCount > 0 ? 'warning' : 'success'
      ),
    });

    return {
      ok: res.rejectedCount === 0,
      importedCount: res.validMaterials.length,
      rejectedCount: res.rejectedCount,
      errors: res.errors,
    };
  },

  exportCustomMaterialsJson: () => exportCustomMaterialsToJson(get().customMaterials),

  setProcessMode: (mode) => {
    sound.playClick();
    const text =
      mode === 'through-cut' || mode === 'CUT'
        ? 'Chế độ: CẮT XUYÊN PHÔI (Through Cut). Công suất cao cắt đứt rời chi tiết khỏi tấm.'
        : mode === 'color-annealing'
        ? 'Chế độ: LÊN MÀU NHIỆT (Color Annealing). Màng oxit giao thoa ánh sáng không biến dạng phôi.'
        : mode === 'relief-2.5d'
        ? 'Chế độ: KHẮC NỔI 2.5D (Relief Engrave). Ăn mòn bóc tách đa lớp theo bản đồ độ sâu.'
        : 'Chế độ: KHẮC BỀ MẶT (Surface Engrave). Công suất thấp chỉ khắc hoa văn nông trên mặt tấm.';

    set({
      processMode: mode,
      isPartDetached: false,
      actionMessage: createActionToast(text, 'info'),
    });
  },

  setEngravingDepthMap: (depthMap) => set({ engravingDepthMap: depthMap }),

  resetEngravingDepthMap: () => set({ engravingDepthMap: createInitialEngravingDepthMap() }),

  applyRecommendedParameters: () => {
    const {
      activeStationId,
      selectedMaterial,
      processMode,
      customMaterials,
      activeCalibrationProfileIds,
      customCalibrationProfiles,
    } = get();
    const machineId = activeStationId || 'CO2_LASER';
    const calibrationProfile = resolveCalibrationProfile(
      machineId,
      activeCalibrationProfileIds,
      customCalibrationProfiles
    );
    const rec = getRecommendedParameters(machineId, selectedMaterial, processMode, {
      customMaterials,
      calibrationProfile,
    });
    sound.playClick();
    set({
      laserPowerWatts: rec.powerWatts,
      scanSpeedMmS: rec.speedMmS,
      pulseFrequencyKhz: rec.frequencyKhz,
      focalOffsetMm: 0,
      passes: processMode === 'relief-2.5d' ? 10 : 1,
      actionMessage: createActionToast(
        `ĐÃ ÁP DỤNG THÔNG SỐ CHUẨN: P_đặt = ${rec.powerWatts}W (P_eff = ${(
          rec.powerWatts * calibrationProfile.powerEfficiencyFactor
        ).toFixed(1)}W), v = ${rec.speedMmS}mm/s, f = ${rec.frequencyKhz}kHz.`,
        'success'
      ),
    });
  },
});
