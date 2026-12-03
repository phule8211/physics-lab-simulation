import React, { useEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  ArrowRight,
  BookOpen,
  Grid3X3,
  HelpCircle,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { useLabStore, MachineId } from '../../../store/useLabStore';
import { useActiveMachineCalibration, useRecommendedLaserPreset } from './hooks/useMachineTelemetry';
import { LiveTelemetryPanel } from './LiveTelemetryPanel';

interface LaserParameterPanelProps {
  targetMachineId: MachineId;
  variant?: 'guided' | 'pro';
  onPrev?: () => void;
  onNext?: () => void;
}

interface SliderConfig {
  id: 'power' | 'speed' | 'frequency' | 'defocus' | 'passes';
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  valueClass: string;
  tooltip: string;
}

function formatSliderNumber(val: number, forceDecimals?: number): string {
  if (typeof forceDecimals === 'number') {
    return val.toFixed(forceDecimals);
  }
  return Number.isInteger(val) ? String(val) : val.toFixed(1);
}

/**
 * Streamlined single-line laser process parameter sliders with tabular-nums readouts
 * and compact `?` physics popovers instead of inline formula paragraphs.
 */
export const LaserParameterPanel: React.FC<LaserParameterPanelProps> = ({
  targetMachineId,
  variant = 'guided',
  onNext,
}) => {
  const {
    applyRecommendedParameters,
    setRationaleModalOpen,
    setTestGridModalOpen,
    setCalibrationModalOpen,
  } = useLabStore(
    useShallow((s) => ({
      applyRecommendedParameters: s.applyRecommendedParameters,
      setRationaleModalOpen: s.setRationaleModalOpen,
      setTestGridModalOpen: s.setTestGridModalOpen,
      setCalibrationModalOpen: s.setCalibrationModalOpen,
    }))
  );

  const cal = useActiveMachineCalibration(targetMachineId);
  const { recSettings } = useRecommendedLaserPreset(targetMachineId);

  const {
    laserPowerWatts,
    scanSpeedMmS,
    pulseFrequencyKhz,
    focalOffsetMm,
    passes,
    setLaserPowerWatts,
    setScanSpeedMmS,
    setPulseFrequencyKhz,
    setFocalOffsetMm,
    setPasses,
  } = useLabStore(
    useShallow((s) => ({
      laserPowerWatts: s.laserPowerWatts,
      scanSpeedMmS: s.scanSpeedMmS,
      pulseFrequencyKhz: s.pulseFrequencyKhz,
      focalOffsetMm: s.focalOffsetMm,
      passes: s.passes,
      setLaserPowerWatts: s.setLaserPowerWatts,
      setScanSpeedMmS: s.setScanSpeedMmS,
      setPulseFrequencyKhz: s.setPulseFrequencyKhz,
      setFocalOffsetMm: s.setFocalOffsetMm,
      setPasses: s.setPasses,
    }))
  );

  const [openHelpId, setOpenHelpId] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openHelpId || typeof document === 'undefined') return;
    const handleOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpenHelpId(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [openHelpId]);

  const effectivePower = Math.min(cal.nominalPowerWatts, laserPowerWatts) * cal.powerEfficiencyFactor;

  const sliders: SliderConfig[] = [
    {
      id: 'power',
      label: 'Công suất',
      min: Math.min(5, cal.nominalPowerWatts >= 10 ? 1 : 0.5),
      max: cal.nominalPowerWatts,
      step: cal.nominalPowerWatts <= 15 ? 0.5 : 1,
      unit: 'W',
      valueClass: 'text-amber-300',
      tooltip: `Công suất chùm tia P (thực tế P_eff = ${effectivePower.toFixed(1)} W với hiệu suất ${(cal.powerEfficiencyFactor * 100).toFixed(0)}%).`,
    },
    {
      id: 'speed',
      label: 'Tốc độ',
      min: cal.speedRangeMmS.min,
      max: cal.speedRangeMmS.max,
      step: cal.speedRangeMmS.max > 1000 ? 10 : 5,
      unit: 'mm/s',
      valueClass: 'text-cyan-300',
      tooltip: 'Vận tốc quét v (E_line = P_eff / v). Giảm v tăng mật độ năng lượng theo mm.',
    },
    {
      id: 'frequency',
      label: 'Tần số',
      min: cal.frequencyRangeKhz.min,
      max: cal.frequencyRangeKhz.max,
      step: cal.frequencyRangeKhz.max > 300 ? 5 : 1,
      unit: 'kHz',
      valueClass: 'text-emerald-300',
      tooltip: 'Tần số xung f. Tỷ lệ chồng lấp xung η = 1 − v / (2w·f) quyết định độ mịn mép cắt.',
    },
    {
      id: 'defocus',
      label: 'Tiêu cự',
      min: -5,
      max: 5,
      step: Math.max(0.005, cal.zStepMinMm),
      unit: 'mm',
      valueClass: 'text-violet-300',
      tooltip: 'Độ lệch tiêu cự Δz (f = ' + cal.focalLengthMm + ' mm). +0.0 mm là hội tụ nhỏ nhất.',
    },
    {
      id: 'passes',
      label: 'Số lượt',
      min: 1,
      max: 20,
      step: 1,
      unit: 'pass',
      valueClass: 'text-sky-300',
      tooltip: 'Số lượt quét lặp lại giúp cắt đứt phôi dày và hạn chế cháy xém nhiệt.',
    },
  ];

  const values = [laserPowerWatts, scanSpeedMmS, pulseFrequencyKhz, focalOffsetMm, passes];
  const setters = [
    setLaserPowerWatts,
    setScanSpeedMmS,
    setPulseFrequencyKhz,
    setFocalOffsetMm,
    setPasses,
  ];

  const formatDisplayValue = (def: SliderConfig, val: number): string => {
    if (def.id === 'defocus') {
      const decimals = cal.zStepMinMm < 0.1 ? 2 : 1;
      const sign = val >= 0 ? '+' : '';
      return `${sign}${val.toFixed(decimals)} ${def.unit}`;
    }
    if (def.id === 'passes') {
      return `${Math.round(val)} ${def.unit}`;
    }
    if (def.id === 'power') {
      return `${formatSliderNumber(val, cal.nominalPowerWatts <= 15 ? 1 : undefined)} ${def.unit}`;
    }
    return `${formatSliderNumber(val)} ${def.unit}`;
  };

  return (
    <div ref={panelRef} className="flex flex-col gap-3">
      {/* Compact Preset & Calibration Bar */}
      <div className="flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={() => setCalibrationModalOpen(true)}
          title={`Hiệu chuẩn thiết bị: ${cal.name} • f=${cal.focalLengthMm}mm • M²=${cal.mSquared}`}
          className="px-2 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-[11px] font-mono tabular-nums text-slate-300 flex items-center gap-1.5 min-w-0 transition-colors"
        >
          <Wrench className="w-3 h-3 text-amber-400 shrink-0" />
          <span className="truncate">{cal.name.split('(')[0].trim()}</span>
          <span className="text-amber-300 shrink-0">
            {(cal.powerEfficiencyFactor * 100).toFixed(0)}%
          </span>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={applyRecommendedParameters}
            title={`Áp dụng thông số AI: ${recSettings.powerWatts.toFixed(0)}W · ${recSettings.speedMmS.toFixed(0)}mm/s · ${recSettings.frequencyKhz.toFixed(0)}kHz`}
            className="px-2.5 py-1 rounded-lg bg-lab-accent/20 hover:bg-lab-accent/30 border border-lab-accent/40 text-cyan-200 text-[11px] font-medium flex items-center gap-1 transition-colors"
          >
            <Sparkles className="w-3 h-3 text-lab-accent" />
            <span>Chuẩn AI</span>
          </button>

          <button
            type="button"
            onClick={() => setTestGridModalOpen(true)}
            title="Mở ma trận thử thông số (Material Test Grid)"
            aria-label="Mở bảng thử thông số"
            className="w-7 h-7 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-emerald-300 flex items-center justify-center transition-colors"
          >
            <Grid3X3 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setRationaleModalOpen(true)}
            title="Cơ sở khoa học chọn thông số"
            aria-label="Xem cơ sở khoa học"
            className="w-7 h-7 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-slate-300 hover:text-lab-accent flex items-center justify-center transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Minimalist 1-Row-Header + Slim-Slider Stack */}
      <div className="lab-glass-subtle rounded-xl p-3 flex flex-col gap-2.5">
        {sliders.map((def, idx) => {
          const val = Math.min(def.max, Math.max(def.min, values[idx]));
          const onChange = setters[idx];
          const isHelpOpen = openHelpId === def.id;

          return (
            <div key={def.id} className="relative flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <span className="text-xs font-medium text-slate-200">{def.label}</span>
                  <button
                    type="button"
                    onClick={() => setOpenHelpId(isHelpOpen ? null : def.id)}
                    onMouseEnter={() => setOpenHelpId(def.id)}
                    onMouseLeave={() => setOpenHelpId((cur) => (cur === def.id ? null : cur))}
                    aria-label={`Giải thích ${def.label}`}
                    className={`w-4 h-4 rounded-full flex items-center justify-center transition-colors ${
                      isHelpOpen ? 'text-lab-accent' : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    <HelpCircle className="w-3 h-3" />
                  </button>
                </div>

                <span className={`font-mono tabular-nums text-xs font-semibold ${def.valueClass}`}>
                  {formatDisplayValue(def, val)}
                </span>
              </div>

              <input
                type="range"
                min={def.min}
                max={def.max}
                step={def.step}
                value={val}
                aria-label={def.label}
                onChange={(e) => onChange(parseFloat(e.target.value))}
                className="w-full"
              />

              {isHelpOpen && (
                <div
                  role="tooltip"
                  className={`absolute left-0 z-50 w-60 lab-glass rounded-xl p-2.5 text-[11px] leading-snug text-slate-200 pointer-events-none ${
                    idx < 2 ? 'top-full mt-1' : 'bottom-full mb-1.5'
                  }`}
                >
                  {def.tooltip}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {variant === 'pro' && <LiveTelemetryPanel targetMachineId={targetMachineId} variant="pro" />}

      {onNext && (
        <button
          type="button"
          onClick={onNext}
          className="w-full py-2 px-3 rounded-xl bg-lab-accent/20 hover:bg-lab-accent/30 border border-lab-accent/40 text-cyan-100 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
        >
          <span>Trực tiếp & Chạy máy</span>
          <ArrowRight className="w-3.5 h-3.5 text-lab-accent" />
        </button>
      )}
    </div>
  );
};
