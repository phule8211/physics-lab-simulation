import React, { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  Activity,
  AlertTriangle,
  Droplets,
  Flame,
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

const SOLUTION_OPTIONS: { id: EtchSolutionId; label: string }[] = [
  { id: 'HF_BOE', label: 'HF / BOE 49% (SiO₂ / Kính)' },
  { id: 'HNO3_HF', label: 'HNA (HNO₃ + HF) — Ăn mòn Silicon' },
  { id: 'AQUA_REGIA', label: 'Nước Cường Toan (3 HCl : 1 HNO₃)' },
  { id: 'HCl', label: 'Axit HCl 37% (Nhôm / Oxit)' },
  { id: 'HCl_H2O2', label: 'HCl + H₂O₂ (Oxy hóa / Kim loại)' },
  { id: 'HNO3', label: 'Axit HNO₃ 68% (Thụ động Inox)' },
  { id: 'ACETONE', label: 'Acetone 99.5% (Tẩy PR / PMMA)' },
  { id: 'IPA', label: 'IPA 99.8% (Tráng sạch)' },
  { id: 'DI_WATER', label: 'Nước DI siêu tinh khiết' },
];

/**
 * Quantitative wet chemical etching simulator (Arrhenius temperature/concentration kinetics,
 * isotropic undercut calculation, live immersion timer, and depth-vs-time SVG chart).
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
    setEtchElapsedSec,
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
      setEtchElapsedSec: s.setEtchElapsedSec,
      setIsEtchTimerRunning: s.setIsEtchTimerRunning,
      resetEtchTimer: s.resetEtchTimer,
      setEtchFeatureWidthUm: s.setEtchFeatureWidthUm,
      closeWorkbenchModal: s.closeWorkbenchModal,
      openSinkModal: s.openSinkModal,
    }))
  );

  const beakerTotal = getBeakerTotalMl(chemicalBeaker);
  const safety = useMemo(
    () =>
      evaluateChemicalSafety(
        chemicalBeaker,
        chemicalSafetyPpe,
        chemicalBeaker.pourHistory
      ),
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

  // Live immersion timer tick (advances 1 simulated second per 1000ms)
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

  // SVG chart dimensions
  const w = 440;
  const h = 155;
  const pad = { top: 14, right: 16, bottom: 26, left: 42 };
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
      {/* LEFT: Kinetics Readout, Undercut Geometry & Depth vs Time Chart */}
      <div className="lg:col-span-7 rounded-2xl bg-slate-900/90 border border-slate-800 p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-lab-cyan flex items-center space-x-1.5">
            <Activity className="w-4 h-4" />
            <span>ĐỘNG HỌC ĂN MÒN ƯỚT ARRHENIUS & ĐỘ ĂN MÒN NGANG (UNDERCUT)</span>
          </span>
          <span className="text-[11px] font-mono text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded">
            R = {kinetics.etchRateUmPerMin.toFixed(2)} µm/phút
          </span>
        </div>

        {/* SDS Alert inline banner when beaker has incompatible mix or HF */}
        {(safety.alerts.length > 0 || activeSolutionId === 'HF_BOE' || activeSolutionId === 'HNO3_HF') && (
          <div
            className={`p-2.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
              safety.overallRisk === 'CRITICAL'
                ? 'bg-rose-950/60 border-rose-500 text-rose-200'
                : 'bg-amber-950/40 border-amber-500/50 text-amber-200'
            }`}
          >
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-400 flex-shrink-0" />
              <span>
                {safety.alerts[0]?.title ||
                  'Lưu ý hóa chất ăn mòn mạnh: Kiểm tra găng tay chống hóa chất, kính & bật tủ hút trước khi ngâm mẫu.'}
              </span>
            </div>
            <button
              onClick={() => {
                closeWorkbenchModal();
                openSinkModal();
              }}
              className="px-2.5 py-1 rounded-lg bg-cyan-500 text-slate-950 font-bold text-[11px] flex items-center gap-1"
            >
              <Droplets className="w-3 h-3" />
              <span>Mở Bồn Rửa SDS</span>
            </button>
          </div>
        )}

        {/* 4 Key Kinetic Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono">
          <div className="p-2 rounded-xl bg-slate-950/80 border border-slate-800">
            <span className="text-slate-400 block">Tốc độ ăn mòn R:</span>
            <span className="text-cyan-300 font-bold text-sm">
              {kinetics.etchRateUmPerMin.toFixed(2)} µm/m
            </span>
            <span className="text-[10px] text-slate-500 block">
              f_T = ×{kinetics.arrheniusFactor.toFixed(2)}
            </span>
          </div>
          <div className="p-2 rounded-xl bg-slate-950/80 border border-slate-800">
            <span className="text-slate-400 block">Độ sâu đứng (Z):</span>
            <span className="text-emerald-400 font-bold text-sm">
              {kinetics.verticalDepthUm.toFixed(1)} µm
            </span>
            <span className="text-[10px] text-slate-500 block">
              t = {effectiveTimeSec}s
            </span>
          </div>
          <div className="p-2 rounded-xl bg-slate-950/80 border border-slate-800">
            <span className="text-slate-400 block">Undercut (Mỗi mép):</span>
            <span className="text-amber-300 font-bold text-sm">
              {kinetics.lateralUndercutUm.toFixed(1)} µm
            </span>
            <span className="text-[10px] text-slate-500 block">
              Iso = {kinetics.isotropyRatio.toFixed(2)}
            </span>
          </div>
          <div className="p-2 rounded-xl bg-slate-950/80 border border-slate-800">
            <span className="text-slate-400 block">Rãnh cuối W_final:</span>
            <span className="text-purple-300 font-bold text-sm">
              {kinetics.finalFeatureWidthUm.toFixed(1)} µm
            </span>
            <span className="text-[10px] text-slate-500 block">
              Mask = {kinetics.initialFeatureWidthUm} µm
            </span>
          </div>
        </div>

        {/* Depth & Undercut vs Immersion Time SVG Chart */}
        <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="text-slate-300 font-bold">
              Biểu đồ Độ sâu ăn mòn đứng & Undercut theo thời gian ngâm
            </span>
            <div className="flex items-center gap-3 text-[10px]">
              <span className="text-cyan-300 flex items-center gap-1">
                <span className="w-2.5 h-0.5 bg-cyan-400 inline-block" /> Độ sâu (µm)
              </span>
              <span className="text-amber-300 flex items-center gap-1">
                <span className="w-2.5 h-0.5 bg-amber-400 inline-block" /> Undercut (µm)
              </span>
            </div>
          </div>

          <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-40 overflow-visible select-none">
            {[0, 0.5, 1].map((frac) => {
              const val = maxDepth * frac;
              const y = chartY(val);
              return (
                <g key={frac}>
                  <line
                    x1={pad.left}
                    y1={y}
                    x2={w - pad.right}
                    y2={y}
                    stroke="#334155"
                    strokeDasharray="3 3"
                    strokeOpacity={0.45}
                  />
                  <text
                    x={pad.left - 6}
                    y={y + 3}
                    fill="#94a3b8"
                    fontSize={9}
                    textAnchor="end"
                    fontFamily="monospace"
                  >
                    {val.toFixed(1)}
                  </text>
                </g>
              );
            })}

            <path d={depthPath} fill="none" stroke="#22d3ee" strokeWidth={2.5} strokeLinecap="round" />
            <path
              d={undercutPath}
              fill="none"
              stroke="#fbbf24"
              strokeWidth={2}
              strokeDasharray="5 3"
              strokeLinecap="round"
            />

            {/* Live timer cursor line */}
            {etchElapsedSec > 0 && (
              <g>
                <line
                  x1={chartX(etchElapsedSec)}
                  y1={pad.top}
                  x2={chartX(etchElapsedSec)}
                  y2={h - pad.bottom}
                  stroke="#34d399"
                  strokeWidth={2}
                />
                <circle
                  cx={chartX(etchElapsedSec)}
                  cy={chartY(kinetics.verticalDepthUm)}
                  r={4}
                  fill="#34d399"
                  stroke="#0f172a"
                  strokeWidth={1.5}
                />
              </g>
            )}

            <text
              x={pad.left}
              y={h - 6}
              fill="#94a3b8"
              fontSize={9}
              fontFamily="monospace"
            >
              0s
            </text>
            <text
              x={w - pad.right}
              y={h - 6}
              fill="#94a3b8"
              fontSize={9}
              textAnchor="end"
              fontFamily="monospace"
            >
              {etchTargetDurationSec}s ({(etchTargetDurationSec / 60).toFixed(1)}m)
            </text>
          </svg>

          <p className="text-[11px] text-slate-300 leading-relaxed border-t border-slate-800/80 pt-1.5">
            <b>Cơ chế phản ứng:</b> {kinetics.reactionMechanism}
          </p>
        </div>
      </div>

      {/* RIGHT: Bath Temperature, Concentration & Immersion Timer Controls */}
      <div className="lg:col-span-5 rounded-2xl bg-slate-900/80 border border-slate-800 p-4 flex flex-col justify-between gap-3">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-white uppercase font-mono">
              Thiết lập Bể Ăn Mòn & Timer
            </span>
            <div className="flex items-center p-0.5 rounded-lg bg-slate-950 border border-slate-800 text-[10px] font-mono">
              <button
                onClick={() => setSourceMode('BEAKER')}
                disabled={beakerTotal === 0}
                className={`px-2 py-0.5 rounded ${
                  sourceMode === 'BEAKER' && beakerTotal > 0
                    ? 'bg-cyan-500/20 text-cyan-300 font-bold'
                    : 'text-slate-400 disabled:opacity-40'
                }`}
              >
                Từ Cốc ({beakerTotal}ml)
              </button>
              <button
                onClick={() => setSourceMode('PRESET')}
                className={`px-2 py-0.5 rounded ${
                  sourceMode === 'PRESET' || beakerTotal === 0
                    ? 'bg-amber-500/20 text-amber-300 font-bold'
                    : 'text-slate-400'
                }`}
              >
                Mẫu Chuẩn
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 text-xs">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-slate-400">Vật liệu nền đang ngâm:</span>
              <select
                value={selectedMaterial}
                onChange={(e) => setSelectedMaterial(e.target.value as MaterialType)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-white"
              >
                {allMaterials.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.physics.plateThicknessMm}mm)
                  </option>
                ))}
              </select>
            </label>

            {(sourceMode === 'PRESET' || beakerTotal === 0) && (
              <label className="flex flex-col gap-1">
                <span className="text-[11px] text-slate-400">Dung dịch ăn mòn bể:</span>
                <select
                  value={presetSolution}
                  onChange={(e) => setPresetSolution(e.target.value as EtchSolutionId)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-amber-300"
                >
                  {SOLUTION_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {/* Sliders */}
          <div className="space-y-2.5 text-xs font-mono">
            <div>
              <div className="flex justify-between">
                <span className="text-slate-400">Nồng độ dung dịch:</span>
                <span className="text-cyan-300 font-bold">{activeConcentration.toFixed(1)}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={100}
                step={1}
                disabled={sourceMode === 'BEAKER' && beakerTotal > 0}
                value={activeConcentration}
                onChange={(e) => setEtchConcentrationPercent(Number(e.target.value))}
                className="w-full h-1.5 bg-slate-800 rounded-lg accent-cyan-400 cursor-pointer disabled:opacity-50"
              />
            </div>

            <div>
              <div className="flex justify-between">
                <span className="text-slate-400 flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-amber-400" /> Nhiệt độ bể (T_bath):
                </span>
                <span className="text-amber-300 font-bold">{etchBathTempC.toFixed(1)} °C</span>
              </div>
              <input
                type="range"
                min={15}
                max={85}
                step={1}
                value={etchBathTempC}
                onChange={(e) => setEtchBathTempC(Number(e.target.value))}
                className="w-full h-1.5 bg-slate-800 rounded-lg accent-amber-400 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between">
                <span className="text-slate-400">Thời gian ngâm mục tiêu:</span>
                <span className="text-emerald-300 font-bold">
                  {etchTargetDurationSec} s ({(etchTargetDurationSec / 60).toFixed(1)} ph)
                </span>
              </div>
              <input
                type="range"
                min={30}
                max={900}
                step={15}
                value={etchTargetDurationSec}
                onChange={(e) => setEtchTargetDurationSec(Number(e.target.value))}
                className="w-full h-1.5 bg-slate-800 rounded-lg accent-emerald-400 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between">
                <span className="text-slate-400">Bề rộng rãnh/mask đầu:</span>
                <span className="text-purple-300 font-bold">{etchFeatureWidthUm} µm</span>
              </div>
              <input
                type="range"
                min={10}
                max={500}
                step={5}
                value={etchFeatureWidthUm}
                onChange={(e) => setEtchFeatureWidthUm(Number(e.target.value))}
                className="w-full h-1.5 bg-slate-800 rounded-lg accent-purple-400 cursor-pointer"
              />
            </div>
          </div>

          {/* Live Immersion Timer */}
          <div className="p-2.5 rounded-xl bg-slate-950/90 border border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono">
              <Timer className="w-4 h-4 text-emerald-400" />
              <div>
                <span className="text-[10px] text-slate-400 block">Bộ đếm ngâm thực tế:</span>
                <span className="text-sm font-bold text-white">
                  {etchElapsedSec}s / {etchTargetDurationSec}s
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setIsEtchTimerRunning(!isEtchTimerRunning)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 ${
                  isEtchTimerRunning
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-emerald-500 text-slate-950'
                }`}
              >
                {isEtchTimerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isEtchTimerRunning ? 'Tạm dừng' : 'Bắt đầu'}</span>
              </button>
              <button
                onClick={resetEtchTimer}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
                title="Đặt lại bộ đếm"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* PPE Quick Switches */}
        <div className="p-2 rounded-xl bg-slate-950/70 border border-slate-800 flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-mono">
          <span className="text-slate-400 flex items-center gap-1">
            <AlertTriangle className="w-3 h-3 text-amber-400" /> An toàn:
          </span>
          {(
            [
              ['glovesChemical', 'Găng tay'],
              ['gogglesSplash', 'Kính bảo hộ'],
              ['fumeHoodActive', 'Tủ hút khí'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              onClick={() => toggleChemicalPpe(k)}
              className={`px-2 py-0.5 rounded border transition-all ${
                chemicalSafetyPpe[k]
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                  : 'bg-rose-500/20 border-rose-500/60 text-rose-300 font-bold'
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
