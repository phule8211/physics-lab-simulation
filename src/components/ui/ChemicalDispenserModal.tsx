import React, { useMemo, useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useLabStore } from '../../store/useLabStore';
import {
  REAGENT_DATABASE,
  type ReagentId,
  computeEtchKinetics,
  evaluateChemicalSafety,
} from '../../utils/chemistryEngine';
import {
  X,
  FlaskConical,
  RotateCcw,
  ShieldAlert,
  Droplets,
  Flame,
  Wind,
  Activity,
} from 'lucide-react';

const DISPENSABLE_REAGENTS: { id: ReagentId; amounts: number[]; badgeClass: string; btnClass: string }[] = [
  {
    id: 'HCl',
    amounts: [10, 25, 50, 100],
    badgeClass: 'bg-cyan-950/30 border-cyan-500/30 text-cyan-400',
    btnClass: 'hover:bg-cyan-900/60 text-cyan-200 border-cyan-500/40',
  },
  {
    id: 'HNO3',
    amounts: [10, 25, 50, 100],
    badgeClass: 'bg-amber-950/30 border-amber-500/30 text-amber-400',
    btnClass: 'hover:bg-amber-900/60 text-amber-200 border-amber-500/40',
  },
  {
    id: 'H2O2',
    amounts: [10, 25, 50, 100],
    badgeClass: 'bg-blue-950/30 border-blue-500/30 text-blue-400',
    btnClass: 'hover:bg-blue-900/60 text-blue-200 border-blue-500/40',
  },
  {
    id: 'HF_BOE',
    amounts: [10, 25, 50, 100],
    badgeClass: 'bg-purple-950/30 border-purple-500/30 text-purple-400',
    btnClass: 'hover:bg-purple-900/60 text-purple-200 border-purple-500/40',
  },
  {
    id: 'ACETONE',
    amounts: [10, 25, 50, 100],
    badgeClass: 'bg-pink-950/30 border-pink-500/30 text-pink-400',
    btnClass: 'hover:bg-pink-900/60 text-pink-200 border-pink-500/40',
  },
  {
    id: 'IPA',
    amounts: [25, 50, 100, 150],
    badgeClass: 'bg-teal-950/30 border-teal-500/30 text-teal-400',
    btnClass: 'hover:bg-teal-900/60 text-teal-200 border-teal-500/40',
  },
  {
    id: 'PHOTORESIST',
    amounts: [5, 10, 25, 50],
    badgeClass: 'bg-orange-950/30 border-orange-500/30 text-orange-400',
    btnClass: 'hover:bg-orange-900/60 text-orange-200 border-orange-500/40',
  },
  {
    id: 'WATER',
    amounts: [50, 100, 150, 200],
    badgeClass: 'bg-sky-950/30 border-sky-500/30 text-sky-300',
    btnClass: 'hover:bg-sky-900/60 text-sky-200 border-sky-500/40',
  },
];

export function ChemicalDispenserModal() {
  const {
    isChemicalModalOpen,
    chemicalBeaker,
    chemicalSafetyPpe,
    addChemicalToTestBeaker,
    resetChemicalBeaker,
    toggleChemicalPpe,
    selectedMaterial,
    customMaterials,
    etchBathTempC,
    etchTargetDurationSec,
    setEtchBathTempC,
    setEtchTargetDurationSec,
    openSinkModal,
    openWorkbenchModal,
    closeChemicalModal,
  } = useLabStore(
    useShallow((s) => ({
      isChemicalModalOpen: s.isChemicalModalOpen,
      chemicalBeaker: s.chemicalBeaker,
      chemicalSafetyPpe: s.chemicalSafetyPpe,
      addChemicalToTestBeaker: s.addChemicalToTestBeaker,
      resetChemicalBeaker: s.resetChemicalBeaker,
      toggleChemicalPpe: s.toggleChemicalPpe,
      selectedMaterial: s.selectedMaterial,
      customMaterials: s.customMaterials,
      etchBathTempC: s.etchBathTempC,
      etchTargetDurationSec: s.etchTargetDurationSec,
      setEtchBathTempC: s.setEtchBathTempC,
      setEtchTargetDurationSec: s.setEtchTargetDurationSec,
      openSinkModal: s.openSinkModal,
      openWorkbenchModal: s.openWorkbenchModal,
      closeChemicalModal: s.closeChemicalModal,
    }))
  );

  // Automatically release mouse pointer when modal opens
  useEffect(() => {
    if (isChemicalModalOpen && typeof document !== 'undefined' && document.pointerLockElement) {
      document.exitPointerLock();
    }
  }, [isChemicalModalOpen]);

  const safety = useMemo(
    () =>
      evaluateChemicalSafety(
        chemicalBeaker,
        chemicalSafetyPpe,
        chemicalBeaker.pourHistory
      ),
    [chemicalBeaker, chemicalSafetyPpe]
  );

  const kinetics = useMemo(
    () =>
      computeEtchKinetics({
        materialId: selectedMaterial,
        solutionId: safety.effectiveSolutionId,
        concentrationPercent: Math.max(0, safety.effectiveAcidConcentrationPercent),
        bathTempC: etchBathTempC,
        immersionSeconds: etchTargetDurationSec,
        customMaterials,
      }),
    [selectedMaterial, safety, etchBathTempC, etchTargetDurationSec, customMaterials]
  );

  if (!isChemicalModalOpen) return null;

  const total = safety.totalVolumeMl;
  const capacity = chemicalBeaker.capacity;
  const fillPercentage = Math.min(100, (total / capacity) * 100);

  const volumeByReagent: { id: ReagentId; ml: number; label: string }[] = [
    { id: 'HCl', ml: chemicalBeaker.hcl, label: 'HCl' },
    { id: 'HNO3', ml: chemicalBeaker.hno3, label: 'HNO₃' },
    { id: 'H2O2', ml: chemicalBeaker.h2o2, label: 'H₂O₂' },
    { id: 'HF_BOE', ml: chemicalBeaker.hfBoe ?? 0, label: 'HF/BOE' },
    { id: 'ACETONE', ml: chemicalBeaker.acetone ?? 0, label: 'Acetone' },
    { id: 'IPA', ml: chemicalBeaker.ipa ?? 0, label: 'IPA' },
    { id: 'PHOTORESIST', ml: chemicalBeaker.photoresist ?? 0, label: 'PR' },
    { id: 'WATER', ml: chemicalBeaker.water, label: 'DI H₂O' },
  ];

  return (
    <div
      data-testid="chemical-dispenser-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-slate-950/80 backdrop-blur-md animate-fadeIn select-none"
    >
      <div className="relative w-full max-w-5xl bg-slate-900/95 border border-slate-700/80 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 p-3.5 sm:p-4 border-b border-slate-800 bg-slate-950/60 flex-shrink-0">
          <div className="flex items-center space-x-2.5 sm:space-x-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 flex-shrink-0">
              <FlaskConical className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white tracking-wide">
                PHÒNG PHA HÓA CHẤT, ĐỘNG HỌC ĂN MÒN & MA TRẬN AN TOÀN SDS
              </h2>
              <p className="text-[11px] text-slate-400">
                Pha dung dịch chuẩn bán dẫn (HCl, HNO₃, H₂O₂, HF/BOE, Acetone, IPA, PR) với kiểm soát tương kỵ GHS
              </p>
            </div>
          </div>

          <button
            onClick={() => useLabStore.getState().closeActiveLabUI()}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            title="Đóng (X / ESC)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* PPE & Ventilation Compliance Bar */}
        <div className="px-4 py-2 bg-slate-950/80 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-slate-400 mr-1">Bảo hộ & Tủ hút:</span>
            {(
              [
                ['glovesChemical', 'Găng tay hóa chất'],
                ['gogglesSplash', 'Kính chống bắn'],
                ['fumeHoodActive', 'Tủ hút khí độc (Fume Hood)'],
                ['calciumGluconateReady', 'Gel Ca-Gluconate (HF)'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => toggleChemicalPpe(k)}
                className={`px-2 py-1 rounded-lg border text-[11px] transition-all flex items-center gap-1 ${
                  chemicalSafetyPpe[k]
                    ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                    : 'bg-rose-500/20 border-rose-500 text-rose-300 font-bold animate-pulse'
                }`}
              >
                {k === 'fumeHoodActive' && <Wind className="w-3 h-3" />}
                <span>{chemicalSafetyPpe[k] ? '✓' : '✕'} {label}</span>
              </button>
            ))}
          </div>

          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
              safety.overallRisk === 'CRITICAL'
                ? 'bg-rose-500/20 border-rose-500 text-rose-300 animate-pulse'
                : safety.overallRisk === 'DANGER'
                ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                : safety.overallRisk === 'WARNING'
                ? 'bg-yellow-500/20 border-yellow-500 text-yellow-300'
                : 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
            }`}
          >
            SDS STATUS: {safety.overallRisk}
          </span>
        </div>

        {/* Main Grid */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 overflow-y-auto">
          {/* LEFT: Beaker Visualizer + SDS Matrix + Etch Kinetics */}
          <div className="lg:col-span-6 flex flex-col gap-3">
            <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 flex flex-col items-center gap-3">
              <div className="w-full text-center space-y-1">
                <h3 className="text-sm font-bold text-white">{safety.detectedMixtureName}</h3>
                <p className="text-[11px] font-mono text-slate-400">
                  Thể tích: {total} / {capacity} mL • Nồng độ hoạt chất ≈ {safety.effectiveAcidConcentrationPercent}%
                </p>
              </div>

              {/* Beaker Visual Flask */}
              <div className="relative w-32 h-40 rounded-b-3xl border-4 border-t-0 border-cyan-400/40 bg-slate-900/60 overflow-hidden flex flex-col justify-end p-1 shadow-xl">
                <div className="absolute inset-y-2 right-1.5 flex flex-col justify-between text-[9px] font-mono text-slate-500 pointer-events-none">
                  <span>500</span>
                  <span>250</span>
                  <span>100</span>
                </div>
                {total > 0 && (
                  <div
                    className="w-full transition-all duration-300 rounded-b-2xl relative overflow-hidden"
                    style={{
                      height: `${fillPercentage}%`,
                      background:
                        chemicalBeaker.hno3 > 0
                          ? 'linear-gradient(to top, rgba(234,179,8,0.85), rgba(251,191,36,0.6))'
                          : (chemicalBeaker.hfBoe ?? 0) > 0
                          ? 'linear-gradient(to top, rgba(168,85,247,0.85), rgba(192,132,252,0.6))'
                          : (chemicalBeaker.acetone ?? 0) > 0
                          ? 'linear-gradient(to top, rgba(236,72,153,0.8), rgba(244,114,182,0.55))'
                          : chemicalBeaker.hcl > 0
                          ? 'linear-gradient(to top, rgba(6,182,212,0.8), rgba(56,189,248,0.6))'
                          : 'linear-gradient(to top, rgba(59,130,246,0.8), rgba(96,165,250,0.6))',
                    }}
                  />
                )}
                {total === 0 && (
                  <div className="absolute inset-0 flex items-center justify-center text-xs font-mono text-slate-600">
                    CỐC TRỐNG
                  </div>
                )}
              </div>

              {/* Breakdown Chips */}
              <div className="grid grid-cols-4 gap-1.5 w-full text-[10px] font-mono">
                {volumeByReagent.map((item) => (
                  <div
                    key={item.id}
                    className={`p-1 rounded border text-center ${
                      item.ml > 0
                        ? 'bg-slate-900 border-cyan-500/40 text-white font-bold'
                        : 'bg-slate-950 border-slate-800/80 text-slate-500'
                    }`}
                  >
                    {item.label}: {item.ml}ml
                  </div>
                ))}
              </div>
            </div>

            {/* Bath Temp & Time Kinetics Preview */}
            <div className="p-3.5 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2.5 text-xs font-mono">
              <div className="flex items-center justify-between">
                <span className="font-bold text-cyan-300 flex items-center gap-1.5">
                  <Activity className="w-4 h-4" />
                  Động học ăn mòn trên {selectedMaterial}:
                </span>
                <button
                  onClick={() => {
                    closeChemicalModal();
                    openWorkbenchModal('table_05');
                  }}
                  className="px-2 py-0.5 rounded bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 text-[10px] font-bold"
                >
                  Biểu đồ & Timer →
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400 flex items-center gap-1">
                    <Flame className="w-3 h-3 text-amber-400" /> Nhiệt độ bể: {etchBathTempC}°C
                  </span>
                  <input
                    type="range"
                    min={15}
                    max={85}
                    step={1}
                    value={etchBathTempC}
                    onChange={(e) => setEtchBathTempC(Number(e.target.value))}
                    className="w-full h-1.5 bg-slate-800 rounded-lg accent-amber-400"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400">
                    Thời gian ngâm: {etchTargetDurationSec}s
                  </span>
                  <input
                    type="range"
                    min={30}
                    max={600}
                    step={15}
                    value={etchTargetDurationSec}
                    onChange={(e) => setEtchTargetDurationSec(Number(e.target.value))}
                    className="w-full h-1.5 bg-slate-800 rounded-lg accent-emerald-400"
                  />
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1 text-[11px]">
                <div className="p-1.5 rounded bg-slate-900 border border-slate-800">
                  <span className="text-slate-400 block text-[10px]">Etch Rate:</span>
                  <b className="text-cyan-300">{kinetics.etchRateUmPerMin.toFixed(2)} µm/m</b>
                </div>
                <div className="p-1.5 rounded bg-slate-900 border border-slate-800">
                  <span className="text-slate-400 block text-[10px]">Độ sâu đứng:</span>
                  <b className="text-emerald-300">{kinetics.verticalDepthUm.toFixed(1)} µm</b>
                </div>
                <div className="p-1.5 rounded bg-slate-900 border border-slate-800">
                  <span className="text-slate-400 block text-[10px]">Undercut:</span>
                  <b className="text-amber-300">{kinetics.lateralUndercutUm.toFixed(1)} µm</b>
                </div>
              </div>
            </div>

            {/* Active SDS Alerts Box */}
            {safety.alerts.length > 0 && (
              <div data-testid="sds-alerts-container" className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {safety.alerts.map((alert) => (
                  <div
                    key={alert.id}
                    className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                      alert.severity === 'CRITICAL'
                        ? 'bg-rose-950/70 border-rose-500 text-rose-100'
                        : alert.severity === 'DANGER'
                        ? 'bg-amber-950/50 border-amber-500/70 text-amber-100'
                        : 'bg-yellow-950/40 border-yellow-500/50 text-yellow-100'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-bold flex items-center gap-1.5">
                        <ShieldAlert className="w-4 h-4 flex-shrink-0 text-rose-400" />
                        <span>{alert.title}</span>
                      </span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/40 border border-white/20 flex-shrink-0">
                        {alert.ghsCodes.join(', ')}
                      </span>
                    </div>
                    <div className="font-mono text-[10px] text-amber-200 bg-black/30 px-2 py-1 rounded">
                      {alert.reactionEquation}
                    </div>
                    <p className="text-[11px] opacity-90">{alert.mechanism}</p>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] font-semibold text-cyan-200">
                        {alert.sinkWashProtocol}
                      </span>
                      <button
                        onClick={() => {
                          closeChemicalModal();
                          openSinkModal();
                        }}
                        className="px-2.5 py-1 rounded-lg bg-cyan-400 text-slate-950 font-bold text-[10px] flex-shrink-0 flex items-center gap-1"
                      >
                        <Droplets className="w-3 h-3" />
                        <span>Rửa Tại Bồn Nước</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* RIGHT: 8 Reagent Dispensers + Actions */}
          <div className="lg:col-span-6 flex flex-col justify-between gap-3">
            <div className="space-y-2 max-h-[58vh] overflow-y-auto pr-1">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  CHỌN HÓA CHẤT RÓT VÀO CỐC (500 mL MAX)
                </h4>
                <button
                  onClick={() => addChemicalToTestBeaker('WATER', 100)}
                  disabled={total >= capacity}
                  className="text-[10px] font-mono px-2 py-0.5 rounded bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-sky-300 disabled:opacity-40"
                >
                  + Rót đệm 100mL Nước trước (Chuẩn AAA)
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {DISPENSABLE_REAGENTS.map((cfg) => {
                  const spec = REAGENT_DATABASE[cfg.id];
                  return (
                    <div key={cfg.id} className={`p-2.5 rounded-xl border space-y-1.5 ${cfg.badgeClass}`}>
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                            style={{ backgroundColor: spec.colorHex }}
                          />
                          <span className="text-xs font-bold text-white truncate">
                            {spec.formula} — {spec.name}
                          </span>
                        </div>
                        <span className="text-[9px] font-mono opacity-80 flex-shrink-0">
                          {spec.defaultConcentrationPercent}%
                        </span>
                      </div>

                      <div className="grid grid-cols-4 gap-1">
                        {cfg.amounts.map((amt) => (
                          <button
                            key={`${cfg.id}_${amt}`}
                            onClick={() => addChemicalToTestBeaker(cfg.id, amt)}
                            disabled={total >= capacity}
                            className={`py-1 rounded-lg bg-slate-900 border text-[11px] font-mono font-bold transition-all disabled:opacity-40 ${cfg.btnClass}`}
                          >
                            +{amt}mL
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Bottom Controls */}
            <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center gap-2">
              <button
                onClick={resetChemicalBeaker}
                className="flex-1 py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-rose-950/60 text-slate-300 hover:text-rose-300 border border-slate-700 text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Đổ Bỏ & Làm Sạch Cốc</span>
              </button>

              <button
                onClick={() => {
                  closeChemicalModal();
                  openSinkModal();
                }}
                className="py-2.5 px-4 rounded-xl bg-cyan-950/60 hover:bg-cyan-900/60 border border-cyan-500/40 text-cyan-300 text-xs font-bold flex items-center gap-1.5"
              >
                <Droplets className="w-4 h-4" />
                <span>Đến Bồn Rửa SDS</span>
              </button>

              <button
                onClick={() => useLabStore.getState().closeActiveLabUI()}
                className="py-2.5 px-5 rounded-xl bg-lab-cyan hover:bg-cyan-400 text-slate-950 text-xs font-bold"
              >
                Hoàn Tất [X]
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
