import React, { useMemo, useState } from 'react';
import {
  Activity,
  Atom,
  CheckCircle2,
  Droplets,
  Eye,
  FlaskConical,
  RotateCcw,
  Scale,
} from 'lucide-react';
import { useLabStore } from '../../store/useLabStore';
import { LAB_TABLES } from '../../data/staircaseConfig';
import { WetEtchingKineticsPanel } from './WetEtchingKineticsPanel';
import { CompactSlider, LabModalShell, MetricTile } from './primitives/LabUI';

export function LabWorkbenchModal({
  previewOpen = false,
  previewTableId,
}: { previewOpen?: boolean; previewTableId?: string } = {}) {
  const isWorkbenchModalOpen = useLabStore((s) => s.isWorkbenchModalOpen);
  const selectedWorkbenchId = useLabStore((s) => s.selectedWorkbenchId);
  const openWorkbenchModal = useLabStore((s) => s.openWorkbenchModal);

  const resolvedTableId = previewTableId ?? selectedWorkbenchId;
  const activeTable = useMemo(
    () => LAB_TABLES.find((t) => t.id === resolvedTableId) || LAB_TABLES[0],
    [resolvedTableId]
  );

  // Table 1: Optics Prism
  const [laserColor, setLaserColor] = useState<'red' | 'green' | 'blue' | 'white'>('white');
  const [incidentAngle, setIncidentAngle] = useState<number>(38);
  const [prismMaterial, setPrismMaterial] = useState<'crown' | 'flint' | 'diamond'>('flint');

  // Table 2: Titration
  const [titrantVolume, setTitrantVolume] = useState<number>(0);
  const [isIndicatorAdded, setIsIndicatorAdded] = useState<boolean>(true);

  // Table 3: Microscope
  const [microscopeSample, setMicroscopeSample] = useState<'wafer' | 'nacl' | 'fiber' | 'coating'>('wafer');
  const [magnification, setMagnification] = useState<number>(400);
  const [focusOffset, setFocusOffset] = useState<number>(0);

  // Table 4: Analytical Scale
  const [scaleShieldClosed, setScaleShieldClosed] = useState<boolean>(true);
  const [scaleTare, setScaleTare] = useState<number>(0);
  const [scaleSamples, setScaleSamples] = useState<{ id: string; name: string; weight: number }[]>([]);

  const refractiveIndex = { crown: 1.52, flint: 1.66, diamond: 2.42 }[prismMaterial];

  const calculatePH = (vol: number) => {
    const vAcid = 50.0;
    const cAcid = 0.1;
    const cBase = 0.1;
    const molAcid = (vAcid / 1000) * cAcid;
    const molBase = (vol / 1000) * cBase;
    const totalV = (vAcid + vol) / 1000;
    if (vol < 49.9) return Math.max(1.0, -Math.log10((molAcid - molBase) / totalV));
    if (vol > 50.1) return Math.min(13.5, 14.0 - -Math.log10((molBase - molAcid) / totalV));
    return 7.0 + (vol - 50.0) * 15;
  };

  const currentPH = calculatePH(titrantVolume);
  const getFlaskLiquidColor = () => {
    if (!isIndicatorAdded) return 'rgba(224, 242, 254, 0.4)';
    if (currentPH < 8.2) return 'rgba(240, 249, 255, 0.35)';
    if (currentPH < 9.5) return 'rgba(244, 114, 182, 0.65)';
    return 'rgba(219, 39, 119, 0.88)';
  };

  const rawWeight = scaleSamples.reduce((acc, s) => acc + s.weight, 0);
  const displayedWeight = Math.max(0, rawWeight - scaleTare);

  return (
    <LabModalShell
      isOpen={previewOpen || isWorkbenchModalOpen}
      onClose={() => useLabStore.getState().closeActiveLabUI()}
      title={activeTable.name}
      icon={<FlaskConical className="w-4 h-4 text-amber-400" />}
      badge={
        <span className="font-mono tabular-nums text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-200">
          #{activeTable.tableNumber}
        </span>
      }
      maxWidthClass="max-w-5xl"
      heightClass="max-h-[92vh]"
    >
      <div className="p-4 sm:p-5 flex flex-col gap-4">
        {/* Table Quick Switcher Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs font-mono">
          {LAB_TABLES.map((t) => {
            const isCur = t.id === activeTable.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => openWorkbenchModal(t.id)}
                className={`px-2.5 py-1 rounded-xl whitespace-nowrap border transition-colors ${
                  isCur
                    ? 'bg-lab-accent/20 border-lab-accent/50 text-white font-semibold'
                    : 'bg-white/[0.03] border-white/[0.08] text-slate-400 hover:text-white'
                }`}
              >
                #{t.tableNumber} {t.name.replace('Bàn ', '')}
              </button>
            );
          })}
        </div>

        {/* TABLE 01: OPTICS PRISM */}
        {activeTable.id === 'table_01' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2 lab-glass-subtle rounded-2xl p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-lab-accent flex items-center gap-1.5">
                  <Atom className="w-4 h-4" /> Khúc xạ Snell & Tán sắc
                </span>
                <span className="font-mono tabular-nums text-slate-300">n = {refractiveIndex.toFixed(2)}</span>
              </div>

              <div className="w-full h-64 bg-lab-bg/90 rounded-xl border border-white/[0.08] flex items-center justify-center overflow-hidden">
                <svg viewBox="0 0 500 260" className="w-full h-full">
                  <defs>
                    <pattern id="wbGrid" width="20" height="20" patternUnits="userSpaceOnUse">
                      <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#1e293b" strokeWidth="0.5" />
                    </pattern>
                  </defs>
                  <rect width="500" height="260" fill="url(#wbGrid)" />
                  <rect x="30" y="210" width="440" height="12" fill="#334155" rx="3" />
                  <polygon points="250,60 190,190 310,190" fill="rgba(224,242,254,0.15)" stroke="#38bdf8" strokeWidth="2" />
                  <rect x="40" y="115" width="45" height="30" fill="#0f172a" stroke="#475569" strokeWidth="1.5" rx="2" />
                  <circle cx="85" cy="130" r="4" fill="#ef4444" />

                  {(() => {
                    const hitX = 220;
                    const hitY = 130 - (incidentAngle - 40) * 1.5;
                    const beamColor =
                      laserColor === 'red'
                        ? '#ef4444'
                        : laserColor === 'green'
                          ? '#22c55e'
                          : laserColor === 'blue'
                            ? '#3b82f6'
                            : '#ffffff';

                    return (
                      <>
                        <line x1={85} y1={130} x2={hitX} y2={hitY} stroke={beamColor} strokeWidth="3" strokeLinecap="round" />
                        {laserColor === 'white' ? (
                          <>
                            <rect x="420" y="40" width="12" height="170" fill="#0f172a" stroke="#64748b" rx="2" />
                            {[65, 82, 99, 116, 133, 150, 167].map((sy, idx) => {
                              const colors = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#a855f7'];
                              return (
                                <line
                                  key={sy}
                                  x1={270}
                                  y1={hitY - 2 + idx * 2}
                                  x2={420}
                                  y2={sy}
                                  stroke={colors[idx]}
                                  strokeWidth="2.5"
                                />
                              );
                            })}
                          </>
                        ) : (
                          <>
                            <line x1={hitX} y1={hitY} x2={270} y2={hitY + (refractiveIndex - 1.5) * 20} stroke={beamColor} strokeWidth="3" />
                            <line
                              x1={270}
                              y1={hitY + (refractiveIndex - 1.5) * 20}
                              x2={420}
                              y2={hitY + (refractiveIndex - 1.5) * 55 + (incidentAngle - 30)}
                              stroke={beamColor}
                              strokeWidth="3"
                            />
                            <rect x="420" y="40" width="12" height="170" fill="#0f172a" stroke="#64748b" rx="2" />
                            <circle cx="420" cy={hitY + (refractiveIndex - 1.5) * 55 + (incidentAngle - 30)} r="5" fill={beamColor} />
                          </>
                        )}
                      </>
                    );
                  })()}
                </svg>
              </div>
            </div>

            <div className="lab-glass-subtle rounded-2xl p-4 flex flex-col gap-3">
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 'white', label: 'Trắng', color: 'text-white' },
                  { id: 'red', label: '650nm', color: 'text-rose-400' },
                  { id: 'green', label: '532nm', color: 'text-emerald-400' },
                  { id: 'blue', label: '405nm', color: 'text-blue-400' },
                ].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setLaserColor(s.id as typeof laserColor)}
                    className={`p-2 rounded-xl border text-xs font-mono transition-colors ${
                      laserColor === s.id
                        ? 'bg-lab-accent/15 border-lab-accent/50 font-semibold'
                        : 'bg-white/[0.03] border-white/[0.08] text-slate-400'
                    }`}
                  >
                    <span className={s.color}>{s.label}</span>
                  </button>
                ))}
              </div>

              <CompactSlider label="Góc tới θ₁" value={incidentAngle} min={15} max={65} unit="°" onChange={setIncidentAngle} />

              <div className="flex flex-col gap-1.5">
                {[
                  { id: 'crown', label: 'Crown (1.52)' },
                  { id: 'flint', label: 'Flint (1.66)' },
                  { id: 'diamond', label: 'Diamond (2.42)' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPrismMaterial(m.id as typeof prismMaterial)}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-mono text-left transition-colors ${
                      prismMaterial === m.id
                        ? 'bg-lab-accent/20 border-lab-accent/50 text-white font-semibold'
                        : 'bg-white/[0.03] border-white/[0.08] text-slate-400 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TABLE 02: TITRATION */}
        {activeTable.id === 'table_02' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2 lab-glass-subtle rounded-2xl p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-lab-accent flex items-center gap-1.5">
                  <FlaskConical className="w-4 h-4" /> Chuẩn độ HCl 0.1M + NaOH 0.1M
                </span>
                <span className={`font-mono tabular-nums px-2 py-0.5 rounded-full border ${
                  currentPH > 8.2 ? 'bg-pink-500/20 border-pink-400/50 text-pink-200' : 'bg-white/[0.06] border-white/[0.1] text-slate-200'
                }`}>
                  pH {currentPH.toFixed(2)}
                </span>
              </div>

              <div className="w-full h-64 bg-lab-bg/90 rounded-xl border border-white/[0.08] flex items-center justify-around p-3">
                <div className="flex flex-col items-center">
                  <div className="w-4 h-32 rounded-t border border-cyan-400/50 bg-cyan-950/20 relative overflow-hidden flex flex-col justify-end">
                    <div className="w-full bg-cyan-400/40 transition-all" style={{ height: `${Math.max(0, 100 - (titrantVolume / 60) * 100)}%` }} />
                  </div>
                  <div className="w-20 h-20 mt-3 border-2 border-slate-400/70 rounded-b-3xl transition-colors" style={{ backgroundColor: getFlaskLiquidColor() }} />
                </div>

                <svg viewBox="0 0 200 120" className="w-56 h-36 bg-slate-950 rounded-xl border border-white/[0.08]">
                  <line x1="0" y1="60" x2="200" y2="60" stroke="#475569" strokeDasharray="3,3" />
                  <line x1="100" y1="0" x2="100" y2="120" stroke="#f43f5e" strokeDasharray="2,2" />
                  <path d="M 10 110 Q 70 105 90 90 T 100 60 T 110 30 Q 130 15 190 12" fill="none" stroke="#22b8cf" strokeWidth="2" />
                  <circle cx={Math.min(190, 10 + (titrantVolume / 60) * 180)} cy={120 - (currentPH / 14) * 120} r="4" fill="#ec4899" />
                </svg>
              </div>
            </div>

            <div className="lab-glass-subtle rounded-2xl p-4 flex flex-col justify-between gap-3">
              <div className="flex flex-col gap-2">
                <MetricTile label="V(NaOH)" value={titrantVolume.toFixed(1)} unit="mL" valueClassName="text-cyan-300" />
                <button
                  type="button"
                  onClick={() => setTitrantVolume((v) => Math.min(60, v + 0.5))}
                  className="py-2 px-3 rounded-xl bg-lab-accent hover:bg-cyan-400 text-slate-950 font-semibold text-xs flex items-center justify-center gap-1.5"
                >
                  <Droplets className="w-3.5 h-3.5" /> +0.5 mL
                </button>
                <button
                  type="button"
                  onClick={() => setTitrantVolume((v) => Math.min(60, v + 5.0))}
                  className="py-2 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-slate-200 font-medium text-xs"
                >
                  +5.0 mL
                </button>
                <button
                  type="button"
                  onClick={() => setTitrantVolume(50.0)}
                  className="py-2 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 font-medium text-xs"
                >
                  50.0 mL (Tương đương)
                </button>
                <button
                  type="button"
                  onClick={() => setIsIndicatorAdded(!isIndicatorAdded)}
                  className={`py-2 px-3 rounded-xl border text-xs font-medium ${
                    isIndicatorAdded ? 'bg-pink-500/15 border-pink-400/40 text-pink-200' : 'bg-white/[0.03] border-white/[0.08] text-slate-400'
                  }`}
                >
                  Phenolphthalein: {isIndicatorAdded ? 'ON' : 'OFF'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setTitrantVolume(0)}
                className="py-2 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-slate-300 text-xs flex items-center justify-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Đặt lại
              </button>
            </div>
          </div>
        )}

        {/* TABLE 03: MICROSCOPE */}
        {activeTable.id === 'table_03' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2 lab-glass-subtle rounded-2xl p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-lab-accent flex items-center gap-1.5">
                  <Eye className="w-4 h-4" /> Hiển vi quang học
                </span>
                <span className="font-mono tabular-nums text-amber-300">{magnification}×</span>
              </div>
              <div className="w-full h-64 bg-lab-bg/90 rounded-xl border border-white/[0.08] flex items-center justify-center relative">
                <div
                  className="w-56 h-56 rounded-full border-4 border-slate-800 bg-slate-900 relative overflow-hidden flex items-center justify-center"
                  style={{ filter: `blur(${Math.abs(focusOffset) * 0.75}px)` }}
                >
                  {microscopeSample === 'wafer' && (
                    <div className="w-full h-full bg-slate-950 flex flex-wrap p-2 gap-1.5">
                      {Array.from({ length: 36 }).map((_, i) => (
                        <div key={i} className="w-7 h-7 rounded border border-cyan-500/40 bg-cyan-950/30" />
                      ))}
                    </div>
                  )}
                  {microscopeSample === 'nacl' && (
                    <div className="w-24 h-24 rotate-45 border-2 border-emerald-400/70 bg-emerald-950/40" />
                  )}
                  {microscopeSample === 'fiber' && (
                    <div className="w-44 h-44 rounded-full border-2 border-blue-400/80 bg-blue-950/40 flex items-center justify-center">
                      <div className="w-16 h-16 rounded-full border-2 border-amber-400/90" />
                    </div>
                  )}
                  {microscopeSample === 'coating' && (
                    <div className="w-full h-full bg-gradient-to-br from-purple-950 to-slate-950 p-4 flex flex-wrap gap-2">
                      {Array.from({ length: 20 }).map((_, i) => (
                        <div key={i} className="w-6 h-6 rounded-full bg-purple-400/20 border border-purple-400/40" />
                      ))}
                    </div>
                  )}
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-40">
                    <div className="w-full h-px bg-emerald-400" />
                    <div className="h-full w-px bg-emerald-400 absolute" />
                  </div>
                </div>
              </div>
            </div>

            <div className="lab-glass-subtle rounded-2xl p-4 flex flex-col justify-between gap-3">
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'wafer', label: 'Silicon' },
                    { id: 'nacl', label: 'NaCl' },
                    { id: 'fiber', label: 'Fiber' },
                    { id: 'coating', label: 'Coating' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setMicroscopeSample(s.id as typeof microscopeSample)}
                      className={`px-2.5 py-1.5 rounded-xl border text-xs transition-colors ${
                        microscopeSample === s.id
                          ? 'bg-lab-accent/20 border-lab-accent/50 text-white font-semibold'
                          : 'bg-white/[0.03] border-white/[0.08] text-slate-400 hover:text-white'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-4 gap-1 font-mono text-xs">
                  {[40, 100, 400, 1000].map((mag) => (
                    <button
                      key={mag}
                      type="button"
                      onClick={() => setMagnification(mag)}
                      className={`py-1.5 rounded-lg border ${
                        magnification === mag
                          ? 'bg-amber-500/20 border-amber-400/50 text-amber-200 font-semibold'
                          : 'bg-white/[0.03] border-white/[0.08] text-slate-400'
                      }`}
                    >
                      {mag}×
                    </button>
                  ))}
                </div>

                <CompactSlider label="Lấy nét" value={focusOffset} min={-6} max={6} unit="µm" valueClassName={focusOffset === 0 ? 'text-emerald-300' : 'text-amber-300'} onChange={setFocusOffset} />
              </div>

              <button
                type="button"
                onClick={() => setFocusOffset(0)}
                className="py-2 px-3 rounded-xl bg-lab-accent hover:bg-cyan-400 text-slate-950 font-semibold text-xs"
              >
                Auto-Focus
              </button>
            </div>
          </div>
        )}

        {/* TABLE 04: ANALYTICAL BALANCE */}
        {activeTable.id === 'table_04' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2 lab-glass-subtle rounded-2xl p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-lab-accent flex items-center gap-1.5">
                  <Scale className="w-4 h-4" /> Cân phân tích 0.1 mg
                </span>
                <span className="font-mono text-emerald-300">ISO/IEC 17025</span>
              </div>

              <div className="w-full h-64 bg-lab-bg/90 rounded-xl border border-white/[0.08] flex flex-col items-center justify-center p-4 gap-4">
                <div className="flex items-center gap-2 flex-wrap justify-center min-h-[28px]">
                  {scaleSamples.map((s, idx) => (
                    <span key={idx} className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-200 text-[11px] font-mono">
                      {s.name}
                    </span>
                  ))}
                </div>
                <div className="font-mono tabular-nums text-4xl font-bold text-emerald-400">
                  {displayedWeight.toFixed(4)} <span className="text-lg">g</span>
                </div>
                <span className="font-mono text-[11px] text-slate-400">
                  Lồng kính: {scaleShieldClosed ? 'ĐÓNG' : 'MỞ'}
                </span>
              </div>
            </div>

            <div className="lab-glass-subtle rounded-2xl p-4 flex flex-col justify-between gap-3">
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setScaleShieldClosed(!scaleShieldClosed)}
                  className="py-2 px-3 rounded-xl bg-white/[0.05] border border-white/[0.1] text-xs font-medium text-slate-200"
                >
                  Lồng kính: {scaleShieldClosed ? 'Đang đóng' : 'Đang mở'}
                </button>
                {[
                  { id: 'wafer', name: 'Wafer Si', weight: 5.2341 },
                  { id: 'copper', name: 'Đồng Cu', weight: 12.8523 },
                  { id: 'powder', name: 'Oxit xúc tác', weight: 1.5024 },
                  { id: 'beaker', name: 'Cốc 100mL', weight: 48.7215 },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      setScaleSamples(
                        scaleSamples.some((s) => s.id === item.id)
                          ? scaleSamples.filter((s) => s.id !== item.id)
                          : [...scaleSamples, item]
                      )
                    }
                    className={`px-3 py-1.5 rounded-xl border text-xs flex items-center justify-between transition-colors ${
                      scaleSamples.some((s) => s.id === item.id)
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 font-semibold'
                        : 'bg-white/[0.03] border-white/[0.08] text-slate-300'
                    }`}
                  >
                    <span>{item.name}</span>
                    <span className="font-mono tabular-nums text-[11px]">{item.weight}g</span>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setScaleTare(rawWeight)}
                  className="py-2 rounded-xl bg-lab-accent text-slate-950 font-semibold text-xs"
                >
                  TARE
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setScaleSamples([]);
                    setScaleTare(0);
                  }}
                  className="py-2 rounded-xl bg-white/[0.05] border border-white/[0.1] text-slate-300 text-xs"
                >
                  Dọn đĩa
                </button>
              </div>
            </div>
          </div>
        )}

        {/* TABLE 05: WET ETCHING */}
        {activeTable.id === 'table_05' && <WetEtchingKineticsPanel />}

        {/* TABLES 06-10 */}
        {!['table_01', 'table_02', 'table_03', 'table_04', 'table_05'].includes(activeTable.id) && (
          <div className="lab-glass-subtle rounded-2xl p-8 flex flex-col items-center justify-center gap-3 text-center">
            <Activity className="w-8 h-8 text-lab-accent" />
            <div className="font-display text-sm font-semibold text-white">{activeTable.name}</div>
            <span className="px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-xs font-mono text-emerald-300 inline-flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" /> Sẵn sàng vận hành
            </span>
          </div>
        )}
      </div>
    </LabModalShell>
  );
}
