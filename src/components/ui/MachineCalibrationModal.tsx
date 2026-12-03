import React, { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Gauge,
  Plus,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useLabStore } from '../../store/useLabStore';
import {
  BUILTIN_CALIBRATION_PROFILES,
  computeCalibratedBeamOptics,
  isLaserMachineId,
} from '../../data/calibrationProfiles';
import type { LaserMachineId, MachineCalibrationProfile } from '../../types/lab';

type EditableCalDraft = Omit<MachineCalibrationProfile, 'id' | 'isCustom' | 'updatedAt'>;

const MACHINE_LABELS: Record<LaserMachineId, string> = {
  CO2_LASER: 'CO₂ (10.6 µm)',
  UV_LASER: 'UV DPSS (355 nm)',
  FIBER_LASER: 'Fiber (1064 nm)',
};

function makeEmptyCalibrationDraft(machineId: LaserMachineId): EditableCalDraft {
  if (machineId === 'UV_LASER') {
    return {
      machineId: 'UV_LASER',
      name: 'UV 5W Xưởng Thực Tế (Tùy chỉnh)',
      sourceType: 'UV DPSS 355nm',
      wavelengthNm: 355,
      nominalPowerWatts: 5,
      powerEfficiencyFactor: 0.9,
      mSquared: 1.15,
      focalLengthMm: 160,
      workAreaMm: { xMax: 110, yMax: 110 },
      zStepMinMm: 0.02,
      speedRangeMmS: { min: 10, max: 3000 },
      frequencyRangeKhz: { min: 20, max: 150 },
      operationMode: 'PULSED',
      defaultPulseWidthNs: 15,
    };
  }
  if (machineId === 'FIBER_LASER') {
    return {
      machineId: 'FIBER_LASER',
      name: 'Fiber 30W MOPA Xưởng (Tùy chỉnh)',
      sourceType: 'Ytterbium Fiber MOPA',
      wavelengthNm: 1064,
      nominalPowerWatts: 30,
      powerEfficiencyFactor: 0.92,
      mSquared: 1.15,
      focalLengthMm: 160,
      workAreaMm: { xMax: 110, yMax: 110 },
      zStepMinMm: 0.05,
      speedRangeMmS: { min: 10, max: 6000 },
      frequencyRangeKhz: { min: 1, max: 1000 },
      operationMode: 'PULSED',
      defaultPulseWidthNs: 50,
    };
  }
  return {
    machineId: 'CO2_LASER',
    name: 'CO₂ 60W Xưởng Ống Kính Cũ (Tùy chỉnh)',
    sourceType: 'Glass DC Tube',
    wavelengthNm: 10600,
    nominalPowerWatts: 60,
    powerEfficiencyFactor: 0.85,
    mSquared: 1.35,
    focalLengthMm: 63.5,
    workAreaMm: { xMax: 600, yMax: 400 },
    zStepMinMm: 0.2,
    speedRangeMmS: { min: 5, max: 500 },
    frequencyRangeKhz: { min: 5, max: 50 },
    operationMode: 'CW',
    defaultPulseWidthNs: 0,
  };
}

export function MachineCalibrationModal() {
  const isCalibrationModalOpen = useLabStore((s) => s.isCalibrationModalOpen);
  if (!isCalibrationModalOpen) return null;
  return <MachineCalibrationModalContent />;
}

function MachineCalibrationModalContent() {
  const {
    activeStationId,
    activeCalibrationProfileIds,
    customCalibrationProfiles,
    selectCalibrationProfile,
    addCalibrationProfile,
    updateCalibrationProfile,
    deleteCalibrationProfile,
    setCalibrationModalOpen,
  } = useLabStore(
    useShallow((s) => ({
      activeStationId: s.activeStationId,
      activeCalibrationProfileIds: s.activeCalibrationProfileIds,
      customCalibrationProfiles: s.customCalibrationProfiles,
      selectCalibrationProfile: s.selectCalibrationProfile,
      addCalibrationProfile: s.addCalibrationProfile,
      updateCalibrationProfile: s.updateCalibrationProfile,
      deleteCalibrationProfile: s.deleteCalibrationProfile,
      setCalibrationModalOpen: s.setCalibrationModalOpen,
    }))
  );

  const initialMachine: LaserMachineId =
    activeStationId && isLaserMachineId(activeStationId) ? activeStationId : 'CO2_LASER';

  const [tabMachine, setTabMachine] = useState<LaserMachineId>(initialMachine);
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [draft, setDraft] = useState<EditableCalDraft>(() =>
    makeEmptyCalibrationDraft(initialMachine)
  );
  const [errors, setErrors] = useState<string[]>([]);

  const machineProfiles = useMemo(
    () =>
      [...BUILTIN_CALIBRATION_PROFILES, ...customCalibrationProfiles].filter(
        (p) => p.machineId === tabMachine
      ),
    [tabMachine, customCalibrationProfiles]
  );

  const previewOptics = useMemo(() => {
    const safeM2 = Number.isFinite(draft.mSquared) ? draft.mSquared : 1.2;
    const safeF = Number.isFinite(draft.focalLengthMm) ? draft.focalLengthMm : 50.8;
    const safeNom = Number.isFinite(draft.nominalPowerWatts) ? draft.nominalPowerWatts : 60;
    const safeEff = Number.isFinite(draft.powerEfficiencyFactor)
      ? draft.powerEfficiencyFactor
      : 1.0;
    return {
      ...computeCalibratedBeamOptics({
        ...draft,
        mSquared: safeM2,
        focalLengthMm: safeF,
      }),
      maxEffectivePower: Number((safeNom * safeEff).toFixed(1)),
    };
  }, [draft]);

  const switchTab = (mId: LaserMachineId) => {
    setTabMachine(mId);
    setEditingProfileId(null);
    setDraft(makeEmptyCalibrationDraft(mId));
    setErrors([]);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const res = editingProfileId
      ? updateCalibrationProfile(editingProfileId, draft)
      : addCalibrationProfile(draft, true);

    if (!res.ok || !res.profile) {
      setErrors(res.errors);
      return;
    }
    setErrors([]);
    setEditingProfileId(res.profile.id);
    if (editingProfileId) {
      selectCalibrationProfile(res.profile.machineId, res.profile.id);
    }
  };

  const setNum = (field: keyof EditableCalDraft, val: string) => {
    const num = val === '' ? NaN : Number(val);
    setDraft((prev) => ({ ...prev, [field]: num }));
  };

  return (
    <div
      data-testid="machine-calibration-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-slate-950/80 backdrop-blur-md select-none"
      onClick={() => setCalibrationModalOpen(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-panel w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-700/80 shadow-2xl bg-slate-900/95 overflow-hidden text-slate-100"
      >
        <header className="p-4 border-b border-slate-800 bg-slate-950/80 flex items-center justify-between gap-2">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm md:text-base font-bold text-white tracking-wide">
                HỒ SƠ HIỆU CHUẨN MÁY THẬT (MACHINE CALIBRATION PROFILES)
              </h3>
              <p className="text-[11px] text-slate-400">
                Đồng bộ suy hao công suất ống phát, hệ số M², tiêu cự f, khổ bàn cắt và giới hạn trục
              </p>
            </div>
          </div>

          <button
            onClick={() => setCalibrationModalOpen(false)}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700"
            aria-label="Đóng hiệu chuẩn máy"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Machine Tabs */}
        <div className="px-4 pt-3 pb-2 border-b border-slate-800 flex items-center justify-between flex-wrap gap-2 bg-slate-950/40">
          <div className="flex items-center gap-1.5">
            {(['CO2_LASER', 'UV_LASER', 'FIBER_LASER'] as LaserMachineId[]).map((mId) => (
              <button
                key={mId}
                onClick={() => switchTab(mId)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold border transition-all ${
                  tabMachine === mId
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {MACHINE_LABELS[mId]}
              </button>
            ))}
          </div>
          <button
            onClick={() => {
              setEditingProfileId(null);
              setDraft(makeEmptyCalibrationDraft(tabMachine));
              setErrors([]);
            }}
            className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-amber-300 text-xs font-bold flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tạo hồ sơ mới</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* LEFT: Saved & Preset Calibration Profiles */}
          <div className="lg:col-span-5 space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-300 block mb-1">
              Hồ sơ hiệu chuẩn ({machineProfiles.length})
            </span>
            {machineProfiles.map((p) => {
              const isActive = activeCalibrationProfileIds[tabMachine] === p.id;
              const maxEff = (p.nominalPowerWatts * p.powerEfficiencyFactor).toFixed(1);
              return (
                <div
                  key={p.id}
                  className={`p-3 rounded-xl border transition-all flex flex-col gap-1.5 ${
                    isActive
                      ? 'bg-cyan-500/15 border-cyan-400 shadow-md shadow-cyan-950/30'
                      : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      onClick={() => selectCalibrationProfile(tabMachine, p.id)}
                      className="text-left flex-1 min-w-0"
                    >
                      <div className="text-xs font-bold text-white flex items-center gap-1.5">
                        {isActive && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />}
                        <span className="truncate">{p.name}</span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                        {p.sourceType}
                      </div>
                    </button>

                    {p.isCustom && (
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button
                          onClick={() => {
                            setEditingProfileId(p.id);
                            setDraft({ ...p });
                            setErrors([]);
                          }}
                          className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-300"
                          title="Sửa hồ sơ"
                        >
                          <Edit3 className="w-3 h-3" />
                        </button>
                        <button
                          onClick={() => {
                            deleteCalibrationProfile(p.id);
                            if (editingProfileId === p.id) setEditingProfileId(null);
                          }}
                          className="p-1 rounded bg-slate-800 hover:bg-rose-600/30 text-rose-400"
                          title="Xóa hồ sơ"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-1 text-[10px] font-mono bg-slate-900/70 p-1.5 rounded-lg border border-slate-800/80">
                    <div>
                      <span className="text-slate-500 block">P_hiệu dụng:</span>
                      <span className="text-amber-300 font-bold">
                        {maxEff}/{p.nominalPowerWatts}W ({(p.powerEfficiencyFactor * 100).toFixed(0)}%)
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">f / M²:</span>
                      <span className="text-cyan-300 font-bold">
                        {p.focalLengthMm}mm / {p.mSquared}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Bàn / Δz:</span>
                      <span className="text-emerald-300 font-bold">
                        {p.workAreaMm.xMax}×{p.workAreaMm.yMax} / {p.zStepMinMm}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* RIGHT: Create/Edit Form & Optical Result Preview */}
          <form onSubmit={handleSave} className="lg:col-span-7 flex flex-col gap-3">
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="text-xs font-bold uppercase text-amber-300">
                  {editingProfileId ? `Chỉnh sửa hồ sơ: ${editingProfileId}` : 'Khai báo hồ sơ hiệu chuẩn mới'}
                </span>
                <span className="text-[11px] font-mono text-cyan-300">
                  {MACHINE_LABELS[tabMachine]}
                </span>
              </div>

              {errors.length > 0 && (
                <div className="p-2.5 rounded-lg bg-rose-950/60 border border-rose-500/50 text-xs text-rose-200 space-y-1">
                  <div className="font-bold flex items-center gap-1 text-rose-300">
                    <AlertCircle className="w-4 h-4" />
                    <span>Thông số hiệu chuẩn không hợp lệ:</span>
                  </div>
                  <ul className="list-disc pl-5 text-[11px]">
                    {errors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] text-slate-400">Tên hồ sơ máy</span>
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white select-text"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] text-slate-400">Model / Loại nguồn laser</span>
                  <input
                    type="text"
                    value={draft.sourceType}
                    onChange={(e) => setDraft({ ...draft, sourceType: e.target.value })}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white select-text"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400">Công suất P_nom (W)</span>
                  <input
                    type="number"
                    step="1"
                    value={Number.isFinite(draft.nominalPowerWatts) ? draft.nominalPowerWatts : ''}
                    onChange={(e) => setNum('nominalPowerWatts', e.target.value)}
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-amber-300 select-text"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400">Hệ số suy hao [0.5–1.0]</span>
                  <input
                    type="number"
                    step="0.01"
                    min={0.5}
                    max={1}
                    value={
                      Number.isFinite(draft.powerEfficiencyFactor)
                        ? draft.powerEfficiencyFactor
                        : ''
                    }
                    onChange={(e) => setNum('powerEfficiencyFactor', e.target.value)}
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-emerald-300 select-text"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400">Chất lượng chùm M²</span>
                  <input
                    type="number"
                    step="0.05"
                    min={1}
                    value={Number.isFinite(draft.mSquared) ? draft.mSquared : ''}
                    onChange={(e) => setNum('mSquared', e.target.value)}
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white select-text"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400">Tiêu cự lens f (mm)</span>
                  <input
                    type="number"
                    step="0.5"
                    value={Number.isFinite(draft.focalLengthMm) ? draft.focalLengthMm : ''}
                    onChange={(e) => setNum('focalLengthMm', e.target.value)}
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-cyan-300 select-text"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400">Khổ X_max (mm)</span>
                  <input
                    type="number"
                    step="10"
                    value={Number.isFinite(draft.workAreaMm.xMax) ? draft.workAreaMm.xMax : ''}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        workAreaMm: { ...draft.workAreaMm, xMax: Number(e.target.value) },
                      })
                    }
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white select-text"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400">Khổ Y_max (mm)</span>
                  <input
                    type="number"
                    step="10"
                    value={Number.isFinite(draft.workAreaMm.yMax) ? draft.workAreaMm.yMax : ''}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        workAreaMm: { ...draft.workAreaMm, yMax: Number(e.target.value) },
                      })
                    }
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white select-text"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400">Bước trục Z min (mm)</span>
                  <input
                    type="number"
                    step="0.01"
                    value={Number.isFinite(draft.zStepMinMm) ? draft.zStepMinMm : ''}
                    onChange={(e) => setNum('zStepMinMm', e.target.value)}
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-purple-300 select-text"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400">Xung τ (ns)</span>
                  <input
                    type="number"
                    step="1"
                    disabled={draft.operationMode === 'CW'}
                    value={
                      draft.operationMode === 'CW'
                        ? 0
                        : Number.isFinite(draft.defaultPulseWidthNs)
                        ? draft.defaultPulseWidthNs
                        : ''
                    }
                    onChange={(e) => setNum('defaultPulseWidthNs', e.target.value)}
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white disabled:opacity-50 select-text"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400">Tốc độ v_min (mm/s)</span>
                  <input
                    type="number"
                    value={Number.isFinite(draft.speedRangeMmS.min) ? draft.speedRangeMmS.min : ''}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        speedRangeMmS: { ...draft.speedRangeMmS, min: Number(e.target.value) },
                      })
                    }
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white select-text"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400">Tốc độ v_max (mm/s)</span>
                  <input
                    type="number"
                    value={Number.isFinite(draft.speedRangeMmS.max) ? draft.speedRangeMmS.max : ''}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        speedRangeMmS: { ...draft.speedRangeMmS, max: Number(e.target.value) },
                      })
                    }
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white select-text"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400">Tần số f_min (kHz)</span>
                  <input
                    type="number"
                    value={
                      Number.isFinite(draft.frequencyRangeKhz.min) ? draft.frequencyRangeKhz.min : ''
                    }
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        frequencyRangeKhz: {
                          ...draft.frequencyRangeKhz,
                          min: Number(e.target.value),
                        },
                      })
                    }
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white select-text"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400">Tần số f_max (kHz)</span>
                  <input
                    type="number"
                    value={
                      Number.isFinite(draft.frequencyRangeKhz.max) ? draft.frequencyRangeKhz.max : ''
                    }
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        frequencyRangeKhz: {
                          ...draft.frequencyRangeKhz,
                          max: Number(e.target.value),
                        },
                      })
                    }
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white select-text"
                  />
                </label>
              </div>

              {/* Optical & Power Calibration Preview */}
              <div className="p-2.5 rounded-xl bg-slate-900/80 border border-cyan-500/30 grid grid-cols-3 gap-2 text-[11px] font-mono">
                <div>
                  <span className="text-slate-400 block">Công suất hiệu dụng max:</span>
                  <span className="text-amber-300 font-bold flex items-center gap-1">
                    <Gauge className="w-3.5 h-3.5" />
                    {previewOptics.maxEffectivePower} W
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Điểm hội tụ 2w₀:</span>
                  <span className="text-cyan-300 font-bold">
                    {(previewOptics.beamWaistRadiusW0Mm * 2000).toFixed(1)} µm
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Rayleigh z_R:</span>
                  <span className="text-purple-300 font-bold">
                    {previewOptics.rayleighLengthZrMm.toFixed(3)} mm
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCalibrationModalOpen(false)}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 font-semibold"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-cyan-500 text-slate-950 text-xs font-bold shadow-lg active:scale-95"
                >
                  {editingProfileId ? 'Lưu cập nhật & Áp dụng' : 'Tạo & Kích hoạt hồ sơ'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
