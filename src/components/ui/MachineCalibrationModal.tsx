import React, { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Plus,
  Trash2,
  Wrench,
} from 'lucide-react';
import { useLabStore } from '../../store/useLabStore';
import {
  BUILTIN_CALIBRATION_PROFILES,
  computeCalibratedBeamOptics,
  isLaserMachineId,
} from '../../data/calibrationProfiles';
import type { LaserMachineId, MachineCalibrationProfile } from '../../types/lab';
import { LabModalShell, MetricTile, SegmentedTabs } from './primitives/LabUI';

type EditableCalDraft = Omit<MachineCalibrationProfile, 'id' | 'isCustom' | 'updatedAt'>;

const MACHINE_SHORT: Record<LaserMachineId, string> = {
  CO2_LASER: 'CO₂',
  UV_LASER: 'UV',
  FIBER_LASER: 'Fiber',
};

function makeEmptyCalibrationDraft(machineId: LaserMachineId): EditableCalDraft {
  if (machineId === 'UV_LASER') {
    return {
      machineId: 'UV_LASER',
      name: 'UV 5W Xưởng Thực Tế',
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
      name: 'Fiber 30W MOPA',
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
    name: 'CO₂ 60W Xưởng',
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

interface CalUnitFieldProps {
  label: string;
  value: number;
  unit?: string;
  step?: string | number;
  min?: number;
  max?: number;
  disabled?: boolean;
  textClassName?: string;
  onChange: (raw: string) => void;
}

const CalUnitField: React.FC<CalUnitFieldProps> = ({
  label,
  value,
  unit,
  step = 'any',
  min,
  max,
  disabled,
  textClassName = 'text-white',
  onChange,
}) => (
  <label className="flex flex-col gap-1">
    <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium truncate">
      {label}
    </span>
    <div className="relative">
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={disabled ? 0 : Number.isFinite(value) ? value : ''}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full px-2.5 py-1.5 ${unit ? 'pr-12' : 'pr-2.5'} rounded-lg bg-lab-bg/85 border border-white/[0.1] font-mono tabular-nums text-xs disabled:opacity-45 select-text focus:outline-none focus:border-lab-accent ${textClassName}`}
      />
      {unit && (
        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-mono text-slate-400 pointer-events-none">
          {unit}
        </span>
      )}
    </div>
  </label>
);

export function MachineCalibrationModal({ previewOpen = false }: { previewOpen?: boolean } = {}) {
  const isCalibrationModalOpen = useLabStore((s) => s.isCalibrationModalOpen);
  if (!previewOpen && !isCalibrationModalOpen) return null;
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
    <LabModalShell
      onClose={() => setCalibrationModalOpen(false)}
      testId="machine-calibration-modal"
      title="Hiệu Chuẩn Thiết Bị"
      icon={<Wrench className="w-4 h-4 text-amber-400" />}
      headerCenter={
        <SegmentedTabs<LaserMachineId>
          tabs={(['CO2_LASER', 'UV_LASER', 'FIBER_LASER'] as LaserMachineId[]).map((mId) => ({
            id: mId,
            label: MACHINE_SHORT[mId],
          }))}
          activeTab={tabMachine}
          onChange={switchTab}
        />
      }
      headerRight={
        <button
          type="button"
          onClick={() => {
            setEditingProfileId(null);
            setDraft(makeEmptyCalibrationDraft(tabMachine));
            setErrors([]);
          }}
          className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-xs font-medium flex items-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" /> Mới
        </button>
      }
      maxWidthClass="max-w-5xl"
      heightClass="max-h-[90vh]"
    >
      <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* LEFT: Profiles List */}
        <div className="lg:col-span-5 flex flex-col gap-2">
          <span className="text-[11px] uppercase tracking-wider font-medium text-lab-muted">
            Hồ sơ {MACHINE_SHORT[tabMachine]} ({machineProfiles.length})
          </span>
          {machineProfiles.map((p) => {
            const isActive = activeCalibrationProfileIds[tabMachine] === p.id;
            const maxEff = (p.nominalPowerWatts * p.powerEfficiencyFactor).toFixed(1);
            return (
              <div
                key={p.id}
                className={`p-3 rounded-xl border transition-colors flex flex-col gap-2 ${
                  isActive
                    ? 'bg-lab-accent/15 border-lab-accent/55'
                    : 'lab-glass-subtle hover:border-white/20'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => selectCalibrationProfile(tabMachine, p.id)}
                    className="text-left flex-1 min-w-0"
                  >
                    <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                      {isActive && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                      <span className="truncate">{p.name}</span>
                    </div>
                    <div className="text-[10px] font-mono tabular-nums text-lab-muted mt-0.5">
                      {maxEff}/{p.nominalPowerWatts}W · f={p.focalLengthMm}mm · M²={p.mSquared} · {p.workAreaMm.xMax}×{p.workAreaMm.yMax}
                    </div>
                  </button>

                  {p.isCustom && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProfileId(p.id);
                          setDraft({ ...p });
                          setErrors([]);
                        }}
                        className="p-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-amber-300"
                        title="Sửa"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          deleteCalibrationProfile(p.id);
                          if (editingProfileId === p.id) setEditingProfileId(null);
                        }}
                        className="p-1 rounded-lg bg-white/[0.05] hover:bg-rose-500/20 text-rose-400"
                        title="Xóa"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* RIGHT: Clean 2-Column Form with Inline Units */}
        <form onSubmit={handleSave} className="lg:col-span-7 flex flex-col gap-3">
          <div className="lab-glass-subtle rounded-2xl p-3.5 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
              <span className="text-xs font-semibold text-amber-300">
                {editingProfileId ? `Sửa: ${editingProfileId}` : 'Hồ sơ mới'}
              </span>
              <span className="font-mono text-[11px] text-cyan-300">{MACHINE_SHORT[tabMachine]}</span>
            </div>

            {errors.length > 0 && (
              <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                <span>{errors[0]}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <label className="flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium">
                  Tên hồ sơ
                </span>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className="px-2.5 py-1.5 rounded-lg bg-lab-bg/85 border border-white/[0.1] text-white select-text focus:outline-none focus:border-lab-accent"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium">
                  Nguồn phát
                </span>
                <input
                  type="text"
                  value={draft.sourceType}
                  onChange={(e) => setDraft({ ...draft, sourceType: e.target.value })}
                  className="px-2.5 py-1.5 rounded-lg bg-lab-bg/85 border border-white/[0.1] text-white select-text focus:outline-none focus:border-lab-accent"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <CalUnitField label="Công suất" value={draft.nominalPowerWatts} unit="W" step="1" textClassName="text-amber-300" onChange={(v) => setNum('nominalPowerWatts', v)} />
              <CalUnitField label="Hiệu suất η" value={draft.powerEfficiencyFactor} unit="[0.5-1]" step="0.01" min={0.5} max={1} textClassName="text-emerald-300" onChange={(v) => setNum('powerEfficiencyFactor', v)} />
              <CalUnitField label="Chất lượng M²" value={draft.mSquared} step="0.05" min={1} onChange={(v) => setNum('mSquared', v)} />
              <CalUnitField label="Tiêu cự f" value={draft.focalLengthMm} unit="mm" step="0.5" textClassName="text-cyan-300" onChange={(v) => setNum('focalLengthMm', v)} />
              <CalUnitField
                label="Khổ X"
                value={draft.workAreaMm.xMax}
                unit="mm"
                step="10"
                onChange={(v) => setDraft({ ...draft, workAreaMm: { ...draft.workAreaMm, xMax: Number(v) } })}
              />
              <CalUnitField
                label="Khổ Y"
                value={draft.workAreaMm.yMax}
                unit="mm"
                step="10"
                onChange={(v) => setDraft({ ...draft, workAreaMm: { ...draft.workAreaMm, yMax: Number(v) } })}
              />
              <CalUnitField label="Bước Z min" value={draft.zStepMinMm} unit="mm" step="0.01" textClassName="text-violet-300" onChange={(v) => setNum('zStepMinMm', v)} />
              <CalUnitField label="Xung τ" value={draft.defaultPulseWidthNs} unit="ns" step="1" disabled={draft.operationMode === 'CW'} onChange={(v) => setNum('defaultPulseWidthNs', v)} />
              <CalUnitField
                label="v min"
                value={draft.speedRangeMmS.min}
                unit="mm/s"
                onChange={(v) => setDraft({ ...draft, speedRangeMmS: { ...draft.speedRangeMmS, min: Number(v) } })}
              />
              <CalUnitField
                label="v max"
                value={draft.speedRangeMmS.max}
                unit="mm/s"
                onChange={(v) => setDraft({ ...draft, speedRangeMmS: { ...draft.speedRangeMmS, max: Number(v) } })}
              />
              <CalUnitField
                label="f min"
                value={draft.frequencyRangeKhz.min}
                unit="kHz"
                onChange={(v) => setDraft({ ...draft, frequencyRangeKhz: { ...draft.frequencyRangeKhz, min: Number(v) } })}
              />
              <CalUnitField
                label="f max"
                value={draft.frequencyRangeKhz.max}
                unit="kHz"
                onChange={(v) => setDraft({ ...draft, frequencyRangeKhz: { ...draft.frequencyRangeKhz, max: Number(v) } })}
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <MetricTile label="P hiệu dụng" value={previewOptics.maxEffectivePower} unit="W" valueClassName="text-amber-300" />
              <MetricTile label="Điểm hội tụ" value={(previewOptics.beamWaistRadiusW0Mm * 2000).toFixed(1)} unit="µm" valueClassName="text-cyan-300" />
              <MetricTile label="Rayleigh z_R" value={previewOptics.rayleighLengthZrMm.toFixed(2)} unit="mm" valueClassName="text-violet-300" />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCalibrationModalOpen(false)}
                className="px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-xs text-slate-300"
              >
                Đóng
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors"
              >
                {editingProfileId ? 'Lưu cập nhật' : 'Tạo & Kích hoạt'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </LabModalShell>
  );
}
