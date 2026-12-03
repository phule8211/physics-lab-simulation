import React, { useEffect, useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useLabStore } from '../../store/useLabStore';
import { evaluateChemicalSafety } from '../../utils/chemistryEngine';
import {
  X,
  Droplets,
  Waves,
  Sliders,
  Play,
  Square,
  Check,
  ShieldAlert,
  CheckCircle2,
} from 'lucide-react';

export function WaterSinkModal() {
  const {
    isSinkModalOpen,
    closeSinkModal,
    sinkWaterFlowRate,
    setSinkWaterFlowRate,
    isSinkTapRunning,
    toggleSinkTap,
    dispenseWaterIntoBeaker,
    performEmergencySinkRinse,
    emergencyWashProgress,
    chemicalBeaker,
    chemicalSafetyPpe,
  } = useLabStore(
    useShallow((s) => ({
      isSinkModalOpen: s.isSinkModalOpen,
      closeSinkModal: s.closeSinkModal,
      sinkWaterFlowRate: s.sinkWaterFlowRate,
      setSinkWaterFlowRate: s.setSinkWaterFlowRate,
      isSinkTapRunning: s.isSinkTapRunning,
      toggleSinkTap: s.toggleSinkTap,
      dispenseWaterIntoBeaker: s.dispenseWaterIntoBeaker,
      performEmergencySinkRinse: s.performEmergencySinkRinse,
      emergencyWashProgress: s.emergencyWashProgress,
      chemicalBeaker: s.chemicalBeaker,
      chemicalSafetyPpe: s.chemicalSafetyPpe,
    }))
  );

  // Automatically release mouse pointer when modal opens
  useEffect(() => {
    if (isSinkModalOpen && typeof document !== 'undefined' && document.pointerLockElement) {
      document.exitPointerLock();
    }
  }, [isSinkModalOpen]);

  const safety = useMemo(
    () =>
      evaluateChemicalSafety(
        chemicalBeaker,
        chemicalSafetyPpe,
        chemicalBeaker.pourHistory
      ),
    [chemicalBeaker, chemicalSafetyPpe]
  );

  if (!isSinkModalOpen) return null;

  return (
    <div
      data-testid="water-sink-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-fadeIn select-none"
    >
      <div className="relative w-full max-w-2xl bg-slate-900/95 border border-slate-700/80 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-slate-800 bg-slate-950/50">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-400">
              <Droplets className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white tracking-wide">
                BỒN NƯỚC DI & TRẠM XẢ RỬA KHẨN CẤP (SDS WASH STATION)
              </h2>
              <p className="text-xs text-slate-400">
                Điều chỉnh van DI Water, tráng rửa mẫu sau ăn mòn & xử lý sự cố hóa chất theo SDS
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

        {/* Modal Body */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Emergency SDS Decontamination Section when beaker has hazards */}
          {(safety.alerts.length > 0 || safety.totalVolumeMl > 0 || emergencyWashProgress >= 100) && (
            <div
              className={`p-4 rounded-2xl border space-y-2.5 ${
                safety.overallRisk === 'CRITICAL'
                  ? 'bg-rose-950/60 border-rose-500'
                  : safety.overallRisk === 'DANGER'
                  ? 'bg-amber-950/40 border-amber-500/60'
                  : 'bg-emerald-950/30 border-emerald-500/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  {emergencyWashProgress >= 100 && safety.totalVolumeMl === 0 ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-rose-400" />
                  )}
                  <span>
                    {safety.totalVolumeMl === 0 && emergencyWashProgress >= 100
                      ? 'ĐÃ RỬA TRÔI & KHỬ NHIỄM HOÀN TẤT (AN TOÀN)'
                      : `Dung dịch trong cốc: ${safety.detectedMixtureName} (${safety.totalVolumeMl}mL)`}
                  </span>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-black/40 text-cyan-300 border border-white/10">
                  Lưu lượng SDS đề xuất: {safety.recommendedSinkFlowPercent}%
                </span>
              </div>

              {safety.alerts.length > 0 && (
                <div className="space-y-1.5 text-[11px]">
                  {safety.alerts.slice(0, 2).map((al) => (
                    <div key={al.id} className="p-2 rounded-lg bg-black/30 border border-white/10">
                      <div className="font-bold text-amber-200">
                        [{al.ghsCodes.join('/')}] {al.title}
                      </div>
                      <div className="text-cyan-200 mt-0.5">{al.sinkWashProtocol}</div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] font-mono text-slate-300">
                  Nguyên tắc: Luôn pha loãng từ từ lượng nước dư lớn; bật vòi &ge; {safety.recommendedSinkFlowPercent}% khi xả.
                </span>
                <button
                  onClick={() => performEmergencySinkRinse(true)}
                  className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-slate-950 font-bold text-xs flex-shrink-0 shadow-md"
                >
                  Xả Rửa Khẩn Cấp & Trung Hòa Cốc
                </button>
              </div>
            </div>
          )}

          {/* 1. Tap Status & Live Stream Indicator */}
          <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center border transition-all duration-300 ${
                  isSinkTapRunning
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 shadow-lg shadow-cyan-500/30'
                    : 'bg-slate-800/60 border-slate-700 text-slate-400'
                }`}
              >
                <Waves className={`w-6 h-6 ${isSinkTapRunning ? 'animate-bounce' : ''}`} />
              </div>
              <div>
                <div className="flex items-center space-x-2">
                  <span className="text-sm font-bold text-white">Trạng thái vòi:</span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-mono text-xs font-bold border ${
                      isSinkTapRunning
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40 animate-pulse'
                        : 'bg-slate-800 text-slate-400 border-slate-700'
                    }`}
                  >
                    {isSinkTapRunning ? 'ĐANG CHẢY NƯỚC' : 'ĐANG ĐÓNG VAN'}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Nguồn nước: Khử ion siêu tinh khiết (DI Water - Điện trở suất &gt; 18.2 MΩ·cm)
                </p>
              </div>
            </div>

            <button
              onClick={toggleSinkTap}
              className={`px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center space-x-2 transition-all ${
                isSinkTapRunning
                  ? 'bg-rose-500 hover:bg-rose-600 text-white shadow-lg shadow-rose-500/30'
                  : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 shadow-lg shadow-cyan-500/30'
              }`}
            >
              {isSinkTapRunning ? (
                <>
                  <Square className="w-4 h-4 fill-current" />
                  <span>Khóa Vòi Nước</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>Mở Vòi Nước</span>
                </>
              )}
            </button>
          </div>

          {/* 2. Adjustable Water Flow Rate Slider */}
          <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-3">
            <div className="flex justify-between items-center">
              <div className="flex items-center space-x-2 text-xs font-bold text-slate-300">
                <Sliders className="w-4 h-4 text-cyan-400" />
                <span>ĐIỀU CHỈNH LƯU LƯỢNG VAN NƯỚC (FLOW RATE)</span>
              </div>
              <span className="text-sm font-mono font-bold text-cyan-300">
                {sinkWaterFlowRate}% ({((sinkWaterFlowRate * 1.8) / 100).toFixed(2)} L/phút)
              </span>
            </div>

            <input
              type="range"
              min="10"
              max="100"
              step="5"
              value={sinkWaterFlowRate}
              onChange={(e) => setSinkWaterFlowRate(Number(e.target.value))}
              className="w-full h-2.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-cyan-400"
            />

            <div className="flex justify-between text-[10px] font-mono text-slate-500">
              <span>Chảy nhỏ giọt (10%)</span>
              <span>Lưu lượng vừa (50%)</span>
              <span>Xả khẩn cấp tối đa (100%)</span>
            </div>
          </div>

          {/* 3. Quick Dispense Presets into Large Beaker */}
          <div className="p-4 rounded-2xl bg-cyan-950/30 border border-cyan-500/30 space-y-3">
            <div className="flex justify-between items-center">
              <div className="flex items-center space-x-2 text-xs font-bold text-white">
                <Droplets className="w-4 h-4 text-cyan-300" />
                <span>RÓT NƯỚC TRỰC TIẾP VÀO CỐC THÍ NGHIỆM TO (500mL)</span>
              </div>
              <span className="text-[11px] font-mono text-cyan-300">
                Cốc hiện có: {chemicalBeaker.water}mL nước
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[50, 100, 200, 300].map((amt) => (
                <button
                  key={`dispense_${amt}`}
                  onClick={() => dispenseWaterIntoBeaker(amt)}
                  className="py-2 px-3 rounded-xl bg-slate-900 hover:bg-cyan-900/60 border border-cyan-500/40 text-cyan-200 text-xs font-mono font-bold transition-all flex flex-col items-center justify-center"
                >
                  <span className="text-white text-sm font-bold">+{amt} mL</span>
                  <span className="text-[10px] text-cyan-400 font-normal">Nước DI</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950/50 flex justify-end">
          <button
            onClick={() => {
              closeSinkModal();
              if (useLabStore.getState().appMode === 'sandbox') {
                document.querySelector('canvas')?.requestPointerLock();
              }
            }}
            className="px-6 py-2.5 rounded-2xl bg-lab-cyan hover:bg-cyan-400 text-slate-950 text-xs font-bold transition-all shadow-lg shadow-lab-cyan/30 flex items-center space-x-2"
          >
            <Check className="w-4 h-4" />
            <span>Xong & Đóng Bồn Nước</span>
          </button>
        </div>
      </div>
    </div>
  );
}
