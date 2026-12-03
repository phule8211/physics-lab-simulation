import React, { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  Activity,
  Droplets,
  FlaskConical,
  HelpCircle,
  RotateCcw,
  ShieldAlert,
  Wind,
} from 'lucide-react';
import { useLabStore } from '../../store/useLabStore';
import {
  REAGENT_DATABASE,
  type ReagentId,
  computeEtchKinetics,
  evaluateChemicalSafety,
} from '../../utils/chemistryEngine';
import { CompactSlider, LabModalShell, MetricTile } from './primitives/LabUI';

const DISPENSABLE_REAGENTS: {
  id: ReagentId;
  formulaBig: string;
  shortName: string;
  amounts: number[];
  ringClass: string;
}[] = [
  { id: 'HCl', formulaBig: 'HCl', shortName: 'Axit Clohidric', amounts: [10, 25, 50, 100], ringClass: 'border-cyan-500/30 hover:border-cyan-400/50' },
  { id: 'HNO3', formulaBig: 'HNO₃', shortName: 'Axit Nitric', amounts: [10, 25, 50, 100], ringClass: 'border-amber-500/30 hover:border-amber-400/50' },
  { id: 'H2O2', formulaBig: 'H₂O₂', shortName: 'Oxy già 30%', amounts: [10, 25, 50, 100], ringClass: 'border-blue-500/30 hover:border-blue-400/50' },
  { id: 'HF_BOE', formulaBig: 'HF / BOE', shortName: 'Axit Flohidric', amounts: [10, 25, 50, 100], ringClass: 'border-violet-500/30 hover:border-violet-400/50' },
  { id: 'ACETONE', formulaBig: 'C₃H₆O', shortName: 'Acetone', amounts: [10, 25, 50, 100], ringClass: 'border-pink-500/30 hover:border-pink-400/50' },
  { id: 'IPA', formulaBig: 'IPA', shortName: 'Isopropanol', amounts: [25, 50, 100, 150], ringClass: 'border-teal-500/30 hover:border-teal-400/50' },
  { id: 'PHOTORESIST', formulaBig: 'PR', shortName: 'Photoresist', amounts: [5, 10, 25, 50], ringClass: 'border-orange-500/30 hover:border-orange-400/50' },
  { id: 'WATER', formulaBig: 'H₂O', shortName: 'Nước DI', amounts: [50, 100, 150, 200], ringClass: 'border-sky-500/30 hover:border-sky-400/50' },
];

export function ChemicalDispenserModal({ previewOpen = false }: { previewOpen?: boolean } = {}) {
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

  const [expandedAlertId, setExpandedAlertId] = useState<string | null>(null);

  const safety = useMemo(
    () => evaluateChemicalSafety(chemicalBeaker, chemicalSafetyPpe, chemicalBeaker.pourHistory),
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

  const total = safety.totalVolumeMl;
  const capacity = chemicalBeaker.capacity;
  const fillPercentage = Math.min(100, (total / capacity) * 100);

  const volumeByReagent: { id: ReagentId; ml: number; label: string }[] = [
    { id: 'HCl', ml: chemicalBeaker.hcl, label: 'HCl' },
    { id: 'HNO3', ml: chemicalBeaker.hno3, label: 'HNO₃' },
    { id: 'H2O2', ml: chemicalBeaker.h2o2, label: 'H₂O₂' },
    { id: 'HF_BOE', ml: chemicalBeaker.hfBoe ?? 0, label: 'HF' },
    { id: 'ACETONE', ml: chemicalBeaker.acetone ?? 0, label: 'Acetone' },
    { id: 'IPA', ml: chemicalBeaker.ipa ?? 0, label: 'IPA' },
    { id: 'PHOTORESIST', ml: chemicalBeaker.photoresist ?? 0, label: 'PR' },
    { id: 'WATER', ml: chemicalBeaker.water, label: 'H₂O' },
  ];

  const sdsColor =
    safety.overallRisk === 'CRITICAL'
      ? 'bg-rose-500/20 border-rose-500/50 text-rose-200'
      : safety.overallRisk === 'DANGER'
        ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
        : safety.overallRisk === 'WARNING'
          ? 'bg-yellow-500/15 border-yellow-500/40 text-yellow-200'
          : 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200';

  return (
    <LabModalShell
      isOpen={previewOpen || isChemicalModalOpen}
      onClose={() => useLabStore.getState().closeActiveLabUI()}
      testId="chemical-dispenser-modal"
      title="Pha Hóa Chất & An Toàn"
      icon={<FlaskConical className="w-4 h-4 text-amber-400" />}
      badge={
        <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border font-semibold ${sdsColor}`}>
          SDS: {safety.overallRisk}
        </span>
      }
      headerRight={
        <button
          type="button"
          onClick={() => {
            closeChemicalModal();
            openSinkModal();
          }}
          className="px-2.5 py-1 rounded-xl bg-lab-accent/15 hover:bg-lab-accent/25 border border-lab-accent/35 text-cyan-200 text-[11px] font-medium flex items-center gap-1"
        >
          <Droplets className="w-3.5 h-3.5 text-lab-accent" />
          <span className="hidden sm:inline">Bồn rửa</span>
        </button>
      }
      maxWidthClass="max-w-5xl"
      heightClass="max-h-[92vh]"
      footer={
        <>
          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
            {(
              [
                ['glovesChemical', 'Găng'],
                ['gogglesSplash', 'Kính'],
                ['fumeHoodActive', 'Tủ hút'],
                ['calciumGluconateReady', 'Ca-Gel'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => toggleChemicalPpe(k)}
                className={`px-2 py-1 rounded-full border text-[11px] flex items-center gap-1 transition-colors ${
                  chemicalSafetyPpe[k]
                    ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                    : 'bg-rose-500/20 border-rose-500/50 text-rose-200 font-semibold'
                }`}
              >
                {k === 'fumeHoodActive' ? (
                  <Wind className="w-3 h-3" />
                ) : (
                  <span className={`w-1.5 h-1.5 rounded-full ${chemicalSafetyPpe[k] ? 'bg-emerald-400' : 'bg-rose-400'}`} />
                )}
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={resetChemicalBeaker}
              className="px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-rose-500/20 border border-white/[0.1] hover:border-rose-500/40 text-slate-300 hover:text-rose-200 font-medium flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Làm sạch</span>
            </button>
            <button
              type="button"
              onClick={() => useLabStore.getState().closeActiveLabUI()}
              className="px-4 py-1.5 rounded-xl bg-lab-accent hover:bg-cyan-400 text-slate-950 font-semibold transition-colors"
            >
              Xong
            </button>
          </div>
        </>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 sm:p-5">
        {/* LEFT: Beaker Visual + Etch Metrics + Compact GHS Badges */}
        <div className="lg:col-span-5 flex flex-col gap-3">
          <div className="lab-glass-subtle rounded-2xl p-4 flex flex-col items-center gap-3">
            <div className="w-full flex items-center justify-between text-xs">
              <span className="font-medium text-white truncate">{safety.detectedMixtureName}</span>
              <span className="font-mono tabular-nums text-cyan-300 shrink-0">
                {total}/{capacity} mL
              </span>
            </div>

            <div className="relative w-28 h-36 rounded-b-3xl border-2 border-t-0 border-cyan-400/45 bg-lab-bg/70 overflow-hidden flex flex-col justify-end p-1">
              {total > 0 ? (
                <div
                  className="w-full transition-all duration-300 rounded-b-2xl"
                  style={{
                    height: `${fillPercentage}%`,
                    background:
                      chemicalBeaker.hno3 > 0
                        ? 'linear-gradient(to top, rgba(234,179,8,0.85), rgba(251,191,36,0.55))'
                        : (chemicalBeaker.hfBoe ?? 0) > 0
                          ? 'linear-gradient(to top, rgba(168,85,247,0.85), rgba(192,132,252,0.55))'
                          : (chemicalBeaker.acetone ?? 0) > 0
                            ? 'linear-gradient(to top, rgba(236,72,153,0.8), rgba(244,114,182,0.5))'
                            : chemicalBeaker.hcl > 0
                              ? 'linear-gradient(to top, rgba(6,182,212,0.8), rgba(56,189,248,0.55))'
                              : 'linear-gradient(to top, rgba(59,130,246,0.8), rgba(96,165,250,0.5))',
                  }}
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center text-[11px] font-mono text-slate-600">
                  0 mL
                </div>
              )}
            </div>

            <div className="grid grid-cols-4 gap-1.5 w-full text-[10px] font-mono tabular-nums">
              {volumeByReagent.map((item) => (
                <div
                  key={item.id}
                  className={`py-1 px-1 rounded-lg border text-center ${
                    item.ml > 0
                      ? 'bg-lab-accent/10 border-lab-accent/35 text-white font-semibold'
                      : 'bg-white/[0.02] border-white/[0.05] text-slate-500'
                  }`}
                >
                  {item.label} {item.ml}
                </div>
              ))}
            </div>
          </div>

          <div className="lab-glass-subtle rounded-2xl p-3 flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-cyan-200 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-lab-accent" /> Động học ({selectedMaterial})
              </span>
              <button
                type="button"
                onClick={() => {
                  closeChemicalModal();
                  openWorkbenchModal('table_05');
                }}
                className="text-[11px] font-mono text-lab-accent hover:underline"
              >
                Biểu đồ →
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <CompactSlider label="Nhiệt độ" value={etchBathTempC} min={15} max={85} unit="°C" valueClassName="text-amber-300" onChange={setEtchBathTempC} />
              <CompactSlider label="Thời gian" value={etchTargetDurationSec} min={30} max={600} step={15} unit="s" valueClassName="text-emerald-300" onChange={setEtchTargetDurationSec} />
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <MetricTile label="Etch" value={kinetics.etchRateUmPerMin.toFixed(1)} unit="µm/m" valueClassName="text-cyan-300" />
              <MetricTile label="Depth" value={kinetics.verticalDepthUm.toFixed(1)} unit="µm" valueClassName="text-emerald-300" />
              <MetricTile label="Undercut" value={kinetics.lateralUndercutUm.toFixed(1)} unit="µm" valueClassName="text-amber-300" />
            </div>
          </div>

          {/* Concise GHS Badges & Alerts */}
          <div data-testid="sds-alerts-container" className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
            {safety.alerts.length === 0 ? (
              <div className="px-3 py-2 rounded-xl bg-emerald-500/[0.08] border border-emerald-400/25 text-[11px] font-mono text-emerald-300 flex items-center justify-between">
                <span>An toàn SDS</span>
                <span className="text-emerald-200/80">Chưa phát hiện tương kỵ</span>
              </div>
            ) : (
              safety.alerts.map((alert) => {
                const isExpanded = expandedAlertId === alert.id;
                return (
                  <div
                    key={alert.id}
                    className={`px-3 py-2 rounded-xl border text-xs flex flex-col gap-1.5 ${
                      alert.severity === 'CRITICAL'
                        ? 'bg-rose-500/15 border-rose-500/50 text-rose-100'
                        : alert.severity === 'DANGER'
                          ? 'bg-amber-500/15 border-amber-500/45 text-amber-100'
                          : 'bg-yellow-500/10 border-yellow-500/40 text-yellow-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold flex items-center gap-1.5 truncate">
                        <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        <span className="truncate">{alert.title}</span>
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        {alert.ghsCodes.map((code) => (
                          <span
                            key={code}
                            className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/40 border border-white/15"
                          >
                            {code}
                          </span>
                        ))}
                        <button
                          type="button"
                          onClick={() => setExpandedAlertId(isExpanded ? null : alert.id)}
                          className="text-slate-300 hover:text-white"
                          aria-label="Chi tiết phản ứng"
                        >
                          <HelpCircle className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="font-mono text-[10px] text-amber-200 truncate">
                      {alert.reactionEquation}
                    </div>

                    {isExpanded && (
                      <div className="text-[11px] text-slate-200/90 pt-1 border-t border-white/10">
                        {alert.mechanism} · {alert.sinkWashProtocol}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT: Bold Formula Chemical Cards */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider font-medium text-lab-muted">
              Hóa chất tinh khiết
            </span>
            <button
              type="button"
              onClick={() => addChemicalToTestBeaker('WATER', 100)}
              disabled={total >= capacity}
              className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-200 disabled:opacity-40 transition-colors"
            >
              +100mL H₂O đệm (AAA)
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {DISPENSABLE_REAGENTS.map((cfg) => {
              const spec = REAGENT_DATABASE[cfg.id];
              return (
                <div
                  key={cfg.id}
                  className={`lab-glass-subtle rounded-2xl p-3 border flex flex-col justify-between gap-2.5 transition-colors ${cfg.ringClass}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: spec.colorHex }}
                        />
                        <span className="font-mono text-base font-bold text-white tracking-tight">
                          {cfg.formulaBig}
                        </span>
                      </div>
                      <span className="text-[11px] text-lab-muted truncate block mt-0.5">
                        {cfg.shortName}
                      </span>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span className="font-mono tabular-nums text-[10px] px-1.5 py-0.5 rounded bg-white/[0.06] text-slate-200">
                        {spec.defaultConcentrationPercent}%
                      </span>
                      {spec.ghsCodes?.slice(0, 2).map((code) => (
                        <span
                          key={code}
                          className="font-mono text-[9px] px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-300 border border-amber-400/25"
                        >
                          {code}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-1">
                    {cfg.amounts.map((amt) => (
                      <button
                        key={`${cfg.id}_${amt}`}
                        type="button"
                        onClick={() => addChemicalToTestBeaker(cfg.id, amt)}
                        disabled={total >= capacity}
                        className="py-1.5 rounded-lg bg-white/[0.05] hover:bg-lab-accent/20 border border-white/[0.08] hover:border-lab-accent/45 text-[11px] font-mono tabular-nums font-semibold text-slate-100 disabled:opacity-40 transition-colors"
                      >
                        +{amt}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </LabModalShell>
  );
}
