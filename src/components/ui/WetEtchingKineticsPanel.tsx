import React, { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  Activity,
  Droplets,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Timer,
} from 'lucide-react';
import { useLabStore } from '../../store/useLabStore';
import { getAllMaterialItems, type MaterialType } from '../../data/materialsConfig';
import {
  type EtchSolutionId,
  buildEtchDepthTimeSeries,
  computeEtchKinetics,
  evaluateChemicalSafety,
  getBeakerTotalMl,
} from '../../utils/chemistryEngine';
import { CompactSlider, MetricTile, SegmentedTabs } from './primitives/LabUI';

const SOLUTION_OPTIONS: { id: EtchSolutionId; label: string }[] = [
  { id: 'HF_BOE', label: 'HF / BOE 49%' },
  { id: 'HNO3_HF', label: 'HNA (HNO₃ + HF)' },
  { id: 'AQUA_REGIA', label: 'Aqua Regia (3HCl:1HNO₃)' },
  { id: 'HCl', label: 'HCl 37%' },
  { id: 'HCl_H2O2', label: 'HCl + H₂O₂' },
  { id: 'HNO3', label: 'HNO₃ 68%' },
  { id: 'ACETONE', label: 'Acetone 99.5%' },
  { id: 'IPA', label: 'IPA 99.8%' },
  { id: 'DI_WATER', label: 'DI H₂O' },
];

/**
 * Streamlined wet etching kinetics panel (Arrhenius curve, MetricTiles, timer & CompactSliders).
 */
export function WetEtchingKineticsPanel() {
  const {
    selectedMaterial,
    customMaterials,
    setSelectedMaterial,
    chemicalBeaker,
    chemicalSafetyPpe,
    toggleChemicalPpe,
    etchBathTempC,
    etchConcentrationPercent,
    etchTargetDurationSec,
    etchElapsedSec,
    isEtchTimerRunning,
    etchFeatureWidthUm,
    setEtchBathTempC,
    setEtchConcentrationPercent,
    setEtchTargetDurationSec,
    setIsEtchTimerRunning,
    resetEtchTimer,
    setEtchFeatureWidthUm,
    closeWorkbenchModal,
    openSinkModal,
  } = useLabStore(
    useShallow((s) => ({
      selectedMaterial: s.selectedMaterial,
      customMaterials: s.customMaterials,
      setSelectedMaterial: s.setSelectedMaterial,
      chemicalBeaker: s.chemicalBeaker,
      chemicalSafetyPpe: s.chemicalSafetyPpe,
      toggleChemicalPpe: s.toggleChemicalPpe,
      etchBathTempC: s.etchBathTempC,
      etchConcentrationPercent: s.etchConcentrationPercent,
      etchTargetDurationSec: s.etchTargetDurationSec,
      etchElapsedSec: s.etchElapsedSec,
      isEtchTimerRunning: s.isEtchTimerRunning,
      etchFeatureWidthUm: s.etchFeatureWidthUm,
      setEtchBathTempC: s.setEtchBathTempC,
      setEtchConcentrationPercent: s.setEtchConcentrationPercent,
      setEtchTargetDurationSec: s.setEtchTargetDurationSec,
      setIsEtchTimerRunning: s.setIsEtchTimerRunning,
      resetEtchTimer: s.resetEtchTimer,
      setEtchFeatureWidthUm: s.setEtchFeatureWidthUm,
      closeWorkbenchModal: s.closeWorkbenchModal,
      openSinkModal: s.openSinkModal,
    }))
  );

  const beakerTotal = getBeakerTotalMl(chemicalBeaker);
  const safety = useMemo(
    () => evaluateChemicalSafety(chemicalBeaker, chemicalSafetyPpe, chemicalBeaker.pourHistory),
    [chemicalBeaker, chemicalSafetyPpe]
  );

  const [sourceMode, setSourceMode] = useState<'BEAKER' | 'PRESET'>(
    beakerTotal > 0 ? 'BEAKER' : 'PRESET'
  );
  const [presetSolution, setPresetSolution] = useState<EtchSolutionId>('HF_BOE');

  const activeSolutionId: EtchSolutionId =
    sourceMode === 'BEAKER' && beakerTotal > 0 ? safety.effectiveSolutionId : presetSolution;
  const activeConcentration =
    sourceMode === 'BEAKER' && beakerTotal > 0
      ? Math.max(1, safety.effectiveAcidConcentrationPercent)
      : etchConcentrationPercent;

  useEffect(() => {
    if (!isEtchTimerRunning) return;
    const id = setInterval(() => {
      const cur = useLabStore.getState().etchElapsedSec;
      const target = useLabStore.getState().etchTargetDurationSec;
      if (cur >= target) {
        useLabStore.getState().setIsEtchTimerRunning(false);
        return;
      }
      useLabStore.getState().setEtchElapsedSec(cur + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [isEtchTimerRunning]);

  const effectiveTimeSec = etchElapsedSec > 0 ? etchElapsedSec : etchTargetDurationSec;

  const kinetics = useMemo(
    () =>
      computeEtchKinetics({
        materialId: selectedMaterial,
        solutionId: activeSolutionId,
        concentrationPercent: activeConcentration,
        bathTempC: etchBathTempC,
        immersionSeconds: effectiveTimeSec,
        initialFeatureWidthUm: etchFeatureWidthUm,
        customMaterials,
      }),
    [
      selectedMaterial,
      activeSolutionId,
      activeConcentration,
      etchBathTempC,
      effectiveTimeSec,
      etchFeatureWidthUm,
      customMaterials,
    ]
  );

  const timeSeries = useMemo(
    () =>
      buildEtchDepthTimeSeries(
        {
          materialId: selectedMaterial,
          solutionId: activeSolutionId,
          concentrationPercent: activeConcentration,
          bathTempC: etchBathTempC,
          immersionSeconds: etchTargetDurationSec,
          initialFeatureWidthUm: etchFeatureWidthUm,
          customMaterials,
        },
        12
      ),
    [
      selectedMaterial,
      activeSolutionId,
      activeConcentration,
      etchBathTempC,
      etchTargetDurationSec,
      etchFeatureWidthUm,
      customMaterials,
    ]
  );

  const allMaterials = useMemo(() => getAllMaterialItems(customMaterials), [customMaterials]);

  const w = 440;
  const h = 155;
  const pad = { top: 14, right: 16, bottom: 24, left: 40 };
  const maxDepth = Math.max(1, ...timeSeries.map((p) => p.depthUm));
  const chartX = (sec: number) =>
    pad.left + (sec / Math.max(1, etchTargetDurationSec)) * (w - pad.left - pad.right);
  const chartY = (um: number) =>
    h - pad.bottom - (um / maxDepth) * (h - pad.top - pad.bottom);

  const depthPath = timeSeries
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${chartX(p.timeSec).toFixed(1)} ${chartY(p.depthUm).toFixed(1)}`)
    .join(' ');
  const undercutPath = timeSeries
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${chartX(p.timeSec).toFixed(1)} ${chartY(p.undercutUm).toFixed(1)}`)
    .join(' ');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* LEFT: Kinetics Tiles + Chart */}
      <div className="lg:col-span-7 lab-glass-subtle rounded-2xl p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-lab-accent flex items-center gap-1.5">
            <Activity className="w-4 h-4" /> Động học Arrhenius
          </span>
          <span className="text-[11px] font-mono tabular-nums text-amber-300 bg-amber-500/10 border border-amber-400/30 px-2 py-0.5 rounded-full">
            R = {kinetics.etchRateUmPerMin.toFixed(2)} µm/phút
          </span>
        </div>

        {(safety.alerts.length > 0 || activeSolutionId === 'HF_BOE' || activeSolutionId === 'HNO3_HF') && (
          <div className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-[11px] flex items-center justify-between gap-2 text-amber-100">
            <span className="flex items-center gap-1.5 truncate">
              <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              <span className="truncate">{safety.alerts[0]?.title || 'Hóa chất ăn mòn mạnh (PPE)'}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                closeWorkbenchModal();
                openSinkModal();
              }}
              className="px-2 py-0.5 rounded-lg bg-lab-accent text-slate-950 font-semibold text-[10px] flex items-center gap-1 shrink-0"
            >
              <Droplets className="w-3 h-3" /> Rửa SDS
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <MetricTile
            label="Etch Rate"
            value={kinetics.etchRateUmPerMin.toFixed(2)}
            unit="µm/m"
            valueClassName="text-cyan-300"
            subValue={`×${kinetics.arrheniusFactor.toFixed(2)}`}
          />
          <MetricTile
            label="Depth Z"
            value={kinetics.verticalDepthUm.toFixed(1)}
            unit="µm"
            valueClassName="text-emerald-300"
            subValue={`${effectiveTimeSec}s`}
          />
          <MetricTile
            label="Undercut"
            value={kinetics.lateralUndercutUm.toFixed(1)}
            unit="µm"
            valueClassName="text-amber-300"
            subValue={`Iso ${kinetics.isotropyRatio.toFixed(2)}`}
          />
          <MetricTile
            label="W_final"
            value={kinetics.finalFeatureWidthUm.toFixed(1)}
            unit="µm"
            valueClassName="text-violet-300"
          />
        </div>

        <div className="rounded-xl bg-lab-bg/90 border border-white/[0.08] p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="text-slate-300 font-sans font-medium">Độ sâu & Undercut theo t</span>
            <div className="flex items-center gap-3 text-[10px]">
              <span className="text-cyan-300 flex items-center gap-1">
                <span className="w-2.5 h-0.5 bg-cyan-400 inline-block" /> Depth
              </span>
              <span className="text-amber-300 flex items-center gap-1">
                <span className="w-2.5 h-0.5 bg-amber-400 inline-block" /> Undercut
              </span>
            </div>
          </div>

          <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-44 overflow-visible select-none">
            {[0, 0.5, 1].map((frac) => {
              const val = maxDepth * frac;
              const y = chartY(val);
              return (
                <g key={frac}>
                  <line x1={pad.left} y1={y} x2={w - pad.right} y2={y} stroke="#1e293b" strokeDasharray="3 3" />
                  <text x={pad.left - 6} y={y + 3} fill="#94a3b8" fontSize={9} textAnchor="end" fontFamily="JetBrains Mono, monospace">
                    {val.toFixed(1)}
                  </text>
                </g>
              );
            })}

            <path d={depthPath} fill="none" stroke="#22b8cf" strokeWidth={2.4} strokeLinecap="round" />
            <path d={undercutPath} fill="none" stroke="#fbbf24" strokeWidth={2} strokeDasharray="5 3" strokeLinecap="round" />

            {etchElapsedSec > 0 && (
              <g>
                <line x1={chartX(etchElapsedSec)} y1={pad.top} x2={chartX(etchElapsedSec)} y2={h - pad.bottom} stroke="#34d399" strokeWidth={2} />
                <circle cx={chartX(etchElapsedSec)} cy={chartY(kinetics.verticalDepthUm)} r={4} fill="#34d399" />
              </g>
            )}

            <text x={pad.left} y={h - 6} fill="#94a3b8" fontSize={9} fontFamily="JetBrains Mono, monospace">
              0s
            </text>
            <text x={w - pad.right} y={h - 6} fill="#94a3b8" fontSize={9} textAnchor="end" fontFamily="JetBrains Mono, monospace">
              {etchTargetDurationSec}s
            </text>
          </svg>

          <div className="text-[11px] font-mono text-lab-muted border-t border-white/[0.06] pt-1.5 truncate" title={kinetics.reactionMechanism}>
            {kinetics.reactionMechanism}
          </div>
        </div>
      </div>

      {/* RIGHT: Bath & Timer Controls */}
      <div className="lg:col-span-5 lab-glass-subtle rounded-2xl p-4 flex flex-col justify-between gap-3">
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] uppercase tracking-wider font-medium text-lab-muted">
              Bể ăn mòn
            </span>
            <SegmentedTabs<'BEAKER' | 'PRESET'>
              tabs={[
                { id: 'BEAKER', label: `Cốc (${beakerTotal}ml)` },
                { id: 'PRESET', label: 'Mẫu' },
              ]}
              activeTab={beakerTotal > 0 ? sourceMode : 'PRESET'}
              onChange={(m) => {
                if (m === 'BEAKER' && beakerTotal === 0) return;
                setSourceMode(m);
              }}
            />
          </div>

          <div className="grid grid-cols-1 gap-2 text-xs">
            <select
              value={selectedMaterial}
              onChange={(e) => setSelectedMaterial(e.target.value as MaterialType)}
              className="px-2.5 py-1.5 rounded-xl bg-lab-bg border border-white/[0.1] text-white"
            >
              {allMaterials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.physics.plateThicknessMm}mm)
                </option>
              ))}
            </select>

            {(sourceMode === 'PRESET' || beakerTotal === 0) && (
              <select
                value={presetSolution}
                onChange={(e) => setPresetSolution(e.target.value as EtchSolutionId)}
                className="px-2.5 py-1.5 rounded-xl bg-lab-bg border border-white/[0.1] text-amber-300 font-mono"
              >
                {SOLUTION_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-col gap-2.5">
            <CompactSlider
              label="Nồng độ"
              value={activeConcentration}
              min={5}
              max={100}
              disabled={sourceMode === 'BEAKER' && beakerTotal > 0}
              unit="%"
              onChange={setEtchConcentrationPercent}
            />
            <CompactSlider
              label="Nhiệt độ"
              value={etchBathTempC}
              min={15}
              max={85}
              unit="°C"
              valueClassName="text-amber-300"
              onChange={setEtchBathTempC}
            />
            <CompactSlider
              label="Thời gian"
              value={etchTargetDurationSec}
              min={30}
              max={900}
              step={15}
              unit="s"
              valueClassName="text-emerald-300"
              onChange={setEtchTargetDurationSec}
            />
            <CompactSlider
              label="Rãnh Mask"
              value={etchFeatureWidthUm}
              min={10}
              max={500}
              step={5}
              unit="µm"
              valueClassName="text-violet-300"
              onChange={setEtchFeatureWidthUm}
            />
          </div>

          <div className="p-2.5 rounded-xl bg-lab-bg/75 border border-white/[0.08] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono tabular-nums">
              <Timer className="w-4 h-4 text-emerald-400" />
              <span className="text-sm font-semibold text-white">
                {etchElapsedSec}s / {etchTargetDurationSec}s
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsEtchTimerRunning(!isEtchTimerRunning)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 ${
                  isEtchTimerRunning ? 'bg-amber-500 text-slate-950' : 'bg-emerald-500 text-slate-950'
                }`}
              >
                {isEtchTimerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isEtchTimerRunning ? 'Dừng' : 'Chạy'}</span>
              </button>
              <button
                type="button"
                onClick={resetEtchTimer}
                className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-slate-300 border border-white/[0.08]"
                title="Đặt lại"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {(
            [
              ['glovesChemical', 'Găng'],
              ['gogglesSplash', 'Kính'],
              ['fumeHoodActive', 'Tủ hút'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => toggleChemicalPpe(k)}
              className={`px-2 py-0.5 rounded-full border transition-colors ${
                chemicalSafetyPpe[k]
                  ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                  : 'bg-rose-500/20 border-rose-500/50 text-rose-200 font-semibold'
              }`}
            >
              {chemicalSafetyPpe[k] ? '✓' : '✕'} {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
