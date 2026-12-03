import React, { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  AlertOctagon,
  HelpCircle,
  Lightbulb,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { useLabStore } from '../../../store/useLabStore';
import type { DrawerTab } from '../MachineControlOverlay';

interface SensorStationPanelProps {
  activeTab?: DrawerTab;
  onChangeTab?: (tab: DrawerTab) => void;
  onExit?: () => void;
}

/**
 * Streamlined safety telemetry, fault injection sliders, breakers, and E-STOP controls for SENSOR_STATION.
 */
export const SensorStationPanel: React.FC<SensorStationPanelProps> = ({
  activeTab: controlledTab,
}) => {
  const [fallbackTab] = useState<DrawerTab>('live');
  const activeTab = controlledTab ?? fallbackTab;
  const [openHelpId, setOpenHelpId] = useState<string | null>(null);

  const {
    chillerFlowRate,
    sampleTemperature,
    smokeDensity,
    isAlarmBuzzerActive,
    isAptomatOn,
    isCeilingLampsAptomatOn,
    operatorPPE,
    toggleAptomat,
    toggleCeilingLampsAptomat,
    toggleGlovesESD,
    setChillerFlowRate,
    setSampleTemperature,
    setSmokeDensity,
    triggerEmergencyStop,
    resetSensors,
  } = useLabStore(
    useShallow((s) => ({
      chillerFlowRate: s.chillerFlowRate,
      sampleTemperature: s.sampleTemperature,
      smokeDensity: s.smokeDensity,
      isAlarmBuzzerActive: s.isAlarmBuzzerActive,
      isAptomatOn: s.isAptomatOn,
      isCeilingLampsAptomatOn: s.isCeilingLampsAptomatOn,
      operatorPPE: s.operatorPPE,
      toggleAptomat: s.toggleAptomat,
      toggleCeilingLampsAptomat: s.toggleCeilingLampsAptomat,
      toggleGlovesESD: s.toggleGlovesESD,
      setChillerFlowRate: s.setChillerFlowRate,
      setSampleTemperature: s.setSampleTemperature,
      setSmokeDensity: s.setSmokeDensity,
      triggerEmergencyStop: s.triggerEmergencyStop,
      resetSensors: s.resetSensors,
    }))
  );

  const isFlowTripped = chillerFlowRate < 2.0;
  const isTempTripped = sampleTemperature > 95;
  const isSmokeTripped = smokeDensity > 60;
  const hasAnyFault = isFlowTripped || isTempTripped || isSmokeTripped || isAlarmBuzzerActive;

  if (activeTab === 'design') {
    return (
      <div className="lab-glass-subtle rounded-xl p-2.5 flex flex-col gap-2">
        <button
          type="button"
          onClick={toggleAptomat}
          className={`p-2.5 rounded-xl border flex items-center justify-between text-xs transition-colors ${
            isAptomatOn
              ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
              : 'bg-white/[0.03] border-white/[0.06] text-slate-400 hover:text-white'
          }`}
        >
          <span className="flex items-center gap-2 font-medium">
            <Lightbulb className="w-3.5 h-3.5" />
            <span>CB-01 · 4 Đèn tủ</span>
          </span>
          <span className="font-mono tabular-nums font-semibold">
            {isAptomatOn ? 'ON' : 'OFF'}
          </span>
        </button>

        <button
          type="button"
          onClick={toggleCeilingLampsAptomat}
          className={`p-2.5 rounded-xl border flex items-center justify-between text-xs transition-colors ${
            isCeilingLampsAptomatOn
              ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
              : 'bg-white/[0.03] border-white/[0.06] text-slate-400 hover:text-white'
          }`}
        >
          <span className="flex items-center gap-2 font-medium">
            <Lightbulb className="w-3.5 h-3.5" />
            <span>CB-02 · 8 Đèn trần</span>
          </span>
          <span className="font-mono tabular-nums font-semibold">
            {isCeilingLampsAptomatOn ? 'ON' : 'OFF'}
          </span>
        </button>

        <button
          type="button"
          onClick={toggleGlovesESD}
          className="p-2.5 rounded-xl border bg-lab-accent/10 border-lab-accent/35 text-cyan-100 hover:bg-lab-accent/20 flex items-center justify-between text-xs transition-colors"
        >
          <span className="flex items-center gap-2 font-medium">
            <ShieldCheck className="w-3.5 h-3.5 text-lab-accent" />
            <span>Găng tay PPE</span>
          </span>
          <span className="font-mono font-semibold">
            {operatorPPE.glovesESD ? 'ESD Carbon' : 'Kevlar Nhiệt'}
          </span>
        </button>
      </div>
    );
  }

  if (activeTab === 'params') {
    const faultSliders = [
      {
        id: 'chiller',
        label: 'Lưu lượng',
        display: `${chillerFlowRate.toFixed(1)} L/min`,
        value: chillerFlowRate,
        min: 0.5,
        max: 6.0,
        step: 0.1,
        isTripped: isFlowTripped,
        normalColor: 'text-cyan-300',
        tooltip: 'Định mức an toàn ≥ 2.0 L/min. Tụt dưới ngưỡng kích hoạt Interlock bảo vệ bóng laser.',
        onChange: setChillerFlowRate,
      },
      {
        id: 'temp',
        label: 'Nhiệt phôi',
        display: `${sampleTemperature.toFixed(0)} °C`,
        value: sampleTemperature,
        min: 20,
        max: 140,
        step: 1,
        isTripped: isTempTripped,
        normalColor: 'text-amber-300',
        tooltip: 'Ngưỡng an toàn ≤ 95 °C. Vượt ngưỡng sẽ ngắt cao áp phòng cháy.',
        onChange: setSampleTemperature,
      },
      {
        id: 'smoke',
        label: 'Khói Tyndall',
        display: `${smokeDensity.toFixed(0)} ppm`,
        value: smokeDensity,
        min: 0,
        max: 100,
        step: 1,
        isTripped: isSmokeTripped,
        normalColor: 'text-violet-300',
        tooltip: 'Ngưỡng khói sạch ≤ 60 ppm. Vượt ngưỡng cảnh báo tắc ống hút khói.',
        onChange: setSmokeDensity,
      },
    ];

    return (
      <div className="flex flex-col gap-3">
        <div className="lab-glass-subtle rounded-xl p-3 flex flex-col gap-2.5">
          {faultSliders.map((s, idx) => {
            const isOpen = openHelpId === s.id;
            return (
              <div key={s.id} className="relative flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <span className="text-xs font-medium text-slate-200">{s.label}</span>
                    <button
                      type="button"
                      onClick={() => setOpenHelpId(isOpen ? null : s.id)}
                      onMouseEnter={() => setOpenHelpId(s.id)}
                      onMouseLeave={() => setOpenHelpId((cur) => (cur === s.id ? null : cur))}
                      aria-label={`Ngưỡng ${s.label}`}
                      className={`w-4 h-4 rounded-full flex items-center justify-center transition-colors ${
                        isOpen ? 'text-lab-accent' : 'text-slate-500 hover:text-slate-300'
                      }`}
                    >
                      <HelpCircle className="w-3 h-3" />
                    </button>
                  </div>
                  <span
                    className={`font-mono tabular-nums text-xs font-semibold ${
                      s.isTripped ? 'text-rose-400' : s.normalColor
                    }`}
                  >
                    {s.display}
                  </span>
                </div>

                <input
                  type="range"
                  min={s.min}
                  max={s.max}
                  step={s.step}
                  value={s.value}
                  aria-label={s.label}
                  onChange={(e) => s.onChange(parseFloat(e.target.value))}
                  className="w-full"
                />

                {isOpen && (
                  <div
                    role="tooltip"
                    className={`absolute left-0 z-50 w-56 lab-glass rounded-xl p-2 text-[11px] leading-snug text-slate-200 pointer-events-none ${
                      idx === 0 ? 'top-full mt-1' : 'bottom-full mb-1.5'
                    }`}
                  >
                    {s.tooltip}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {hasAnyFault && (
          <div className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-between gap-2 text-xs">
            <span className="text-rose-200 font-medium">Interlock đã ngắt</span>
            <button
              type="button"
              onClick={resetSensors}
              className="px-2.5 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-medium transition-colors"
            >
              Reset
            </button>
          </div>
        )}
      </div>
    );
  }

  // Default tab: 'live' (2x2 Telemetry Cards + E-STOP / Reset)
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        <div
          className={`lab-glass-subtle rounded-xl p-2.5 flex flex-col justify-between gap-1.5 border ${
            isFlowTripped ? 'border-rose-500/50 bg-rose-500/10' : 'border-white/[0.06]'
          }`}
        >
          <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium">
            Chiller
          </span>
          <span
            className={`font-mono tabular-nums text-base font-semibold ${
              isFlowTripped ? 'text-rose-400' : 'text-cyan-300'
            }`}
          >
            {chillerFlowRate.toFixed(1)} L/m
          </span>
          <div className="w-full bg-white/[0.08] rounded-full h-1 overflow-hidden">
            <div
              className={`h-full ${isFlowTripped ? 'bg-rose-500' : 'bg-lab-accent'}`}
              style={{ width: `${Math.min(100, (chillerFlowRate / 6.0) * 100)}%` }}
            />
          </div>
        </div>

        <div
          className={`lab-glass-subtle rounded-xl p-2.5 flex flex-col justify-between gap-1.5 border ${
            isTempTripped ? 'border-rose-500/50 bg-rose-500/10' : 'border-white/[0.06]'
          }`}
        >
          <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium">
            Nhiệt phôi
          </span>
          <span
            className={`font-mono tabular-nums text-base font-semibold ${
              isTempTripped ? 'text-rose-400' : 'text-amber-300'
            }`}
          >
            {sampleTemperature.toFixed(0)} °C
          </span>
          <div className="w-full bg-white/[0.08] rounded-full h-1 overflow-hidden">
            <div
              className={`h-full ${isTempTripped ? 'bg-rose-500' : 'bg-amber-400'}`}
              style={{ width: `${Math.min(100, (sampleTemperature / 140) * 100)}%` }}
            />
          </div>
        </div>

        <div
          className={`lab-glass-subtle rounded-xl p-2.5 flex flex-col justify-between gap-1.5 border ${
            isSmokeTripped ? 'border-rose-500/50 bg-rose-500/10' : 'border-white/[0.06]'
          }`}
        >
          <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium">
            Khói
          </span>
          <span
            className={`font-mono tabular-nums text-base font-semibold ${
              isSmokeTripped ? 'text-rose-400' : 'text-violet-300'
            }`}
          >
            {smokeDensity.toFixed(0)} ppm
          </span>
          <div className="w-full bg-white/[0.08] rounded-full h-1 overflow-hidden">
            <div
              className={`h-full ${isSmokeTripped ? 'bg-rose-500' : 'bg-violet-400'}`}
              style={{ width: `${Math.min(100, smokeDensity)}%` }}
            />
          </div>
        </div>

        <div
          className={`lab-glass-subtle rounded-xl p-2.5 flex flex-col justify-between gap-1.5 border ${
            hasAnyFault ? 'border-rose-500/50 bg-rose-500/10' : 'border-emerald-500/25'
          }`}
        >
          <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium">
            Interlock
          </span>
          <span
            className={`font-mono text-sm font-semibold ${
              hasAnyFault ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            {hasAnyFault ? 'NGẮT MẠCH' : 'AN TOÀN'}
          </span>
          <span className="text-[10px] text-slate-400">
            {hasAnyFault ? 'Rơ-le đã khóa' : 'Sẵn sàng'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={triggerEmergencyStop}
          className="col-span-2 py-2.5 px-3 rounded-xl bg-rose-600/85 hover:bg-rose-600 text-white font-semibold text-xs flex items-center justify-center gap-1.5 border border-rose-400/50 transition-colors"
        >
          <AlertOctagon className="w-4 h-4" />
          <span>E-STOP</span>
        </button>

        <button
          type="button"
          onClick={resetSensors}
          className="py-2.5 px-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-emerald-300 font-semibold text-xs flex items-center justify-center gap-1 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset</span>
        </button>
      </div>
    </div>
  );
};
