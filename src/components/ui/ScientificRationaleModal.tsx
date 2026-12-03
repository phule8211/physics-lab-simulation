import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useLabStore } from '../../store/useLabStore';
import { STATIONS } from '../../data/labConfig';
import { resolveMaterialItem } from '../../data/materialsConfig';
import { computeCalibratedBeamOptics, resolveCalibrationProfile } from '../../data/calibrationProfiles';
import {
  getRecommendedParameters,
  simulateLaserPhysics,
  MACHINE_OPTICAL_SPECS,
  resolveMaterialPhysicalSpec,
} from '../../utils/laserPhysicsEngine';
import {
  X,
  BookOpen,
  Zap,
  Gauge,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Layers,
  Thermometer,
  Sliders,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';

export function ScientificRationaleModal() {
  const isRationaleModalOpen = useLabStore((s) => s.isRationaleModalOpen);
  if (!isRationaleModalOpen) return null;
  return <ScientificRationaleModalContent />;
}

function ScientificRationaleModalContent() {
  const {
    setRationaleModalOpen,
    activeStationId,
    selectedMaterial,
    customMaterials,
    activeCalibrationProfileIds,
    customCalibrationProfiles,
    processMode,
    laserPowerWatts,
    scanSpeedMmS,
    pulseFrequencyKhz,
    focalOffsetMm,
    passes,
    applyRecommendedParameters,
  } = useLabStore(
    useShallow((s) => ({
      setRationaleModalOpen: s.setRationaleModalOpen,
      activeStationId: s.activeStationId,
      selectedMaterial: s.selectedMaterial,
      customMaterials: s.customMaterials,
      activeCalibrationProfileIds: s.activeCalibrationProfileIds,
      customCalibrationProfiles: s.customCalibrationProfiles,
      processMode: s.processMode,
      laserPowerWatts: s.laserPowerWatts,
      scanSpeedMmS: s.scanSpeedMmS,
      pulseFrequencyKhz: s.pulseFrequencyKhz,
      focalOffsetMm: s.focalOffsetMm,
      passes: s.passes,
      applyRecommendedParameters: s.applyRecommendedParameters,
    }))
  );

  const machineId = activeStationId || 'CO2_LASER';
  const station = STATIONS[machineId] || STATIONS.CO2_LASER;
  const matConfig = resolveMaterialItem(selectedMaterial, customMaterials);
  const matPhysics = resolveMaterialPhysicalSpec(selectedMaterial, customMaterials);
  const calibrationProfile = resolveCalibrationProfile(
    machineId,
    activeCalibrationProfileIds,
    customCalibrationProfiles
  );
  const calOptics = computeCalibratedBeamOptics(calibrationProfile);
  const machineOptical = {
    ...(MACHINE_OPTICAL_SPECS[machineId] || MACHINE_OPTICAL_SPECS.CO2_LASER),
    wavelengthNm: calOptics.wavelengthNm,
    beamWaferRadiusW0Mm: calOptics.beamWaistRadiusW0Mm,
    mSquared: calOptics.mSquared,
    rayleighLengthZrMm: calOptics.rayleighLengthZrMm,
  };

  const rec = getRecommendedParameters(machineId, selectedMaterial, processMode, {
    customMaterials,
    calibrationProfile,
  });
  const currentSim = simulateLaserPhysics(
    laserPowerWatts,
    scanSpeedMmS,
    pulseFrequencyKhz,
    machineId,
    selectedMaterial,
    processMode,
    { focalOffsetMm, passes, calibrationProfile, customMaterials }
  );
  const recSim = simulateLaserPhysics(
    rec.powerWatts,
    rec.speedMmS,
    rec.frequencyKhz,
    machineId,
    selectedMaterial,
    processMode,
    { calibrationProfile, customMaterials }
  );

  const absorptivityPercent = ((matPhysics.absorptivity[machineId] ?? 0.1) * 100).toFixed(0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-slate-950/80 backdrop-blur-md select-none animate-in fade-in duration-200">
      <div className="glass-panel w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-700/80 shadow-2xl bg-slate-900/95 overflow-hidden text-slate-100">
        {/* =====================================================================
            1. MODAL HEADER
           ===================================================================== */}
        <header className="p-4 md:p-5 border-b border-slate-800 bg-slate-950/80 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-400">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-base font-bold text-white tracking-wide">
                  CƠ SỞ KHOA HỌC & LÝ DO CHỌN THÔNG SỐ CÔNG NGHỆ
                </h3>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-bold">
                  {rec.standardScenarioCode}
                </span>
              </div>
              <p className="text-xs text-lab-muted">
                Dựa trên mô hình Toán lý Quang - Nhiệt & Báo cáo kỹ thuật gia công thực nghiệm
              </p>
            </div>
          </div>

          <button
            onClick={() => setRationaleModalOpen(false)}
            className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition-all border border-slate-700 hover:border-slate-500"
            aria-label="Đóng bảng cơ sở lý thuyết"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* =====================================================================
            2. MODAL BODY (SCROLLABLE)
           ===================================================================== */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5 text-xs text-slate-200">
          {/* Target Workpiece & Machine Overview Banner */}
          <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <span className="text-[10px] text-slate-400 font-mono uppercase block">Vật liệu đích:</span>
              <span className="font-bold text-sm text-cyan-300">{matConfig.name}</span>
              <span className="text-[11px] text-slate-400 block mt-0.5">
                Chiều dày phôi tiêu chuẩn: <strong className="text-white">{matPhysics.plateThicknessMm} mm</strong>
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-mono uppercase block">Thiết bị nguồn phát:</span>
              <span className="font-bold text-sm text-amber-300">
                {station.name} ({station.wavelength})
              </span>
              <span className="text-[11px] text-slate-400 block mt-0.5">
                Vệt hội tụ 2w₀: <strong className="text-white">{(machineOptical.beamWaferRadiusW0Mm * 2).toFixed(3)} mm</strong>
              </span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 font-mono uppercase block">Hệ số hấp thụ quang học A(λ):</span>
              <span className="font-bold text-sm text-emerald-300">{absorptivityPercent}%</span>
              <span className="text-[11px] text-slate-400 block mt-0.5">
                Chế độ: <strong className="text-white">{processMode === 'CUT' ? 'CẮT XUYÊN (Cut)' : 'KHẮC MẶT (Engrave)'}</strong>
              </span>
            </div>
          </div>

          {/* Scientific Rationale Detail Box */}
          <div className="p-4 rounded-xl bg-gradient-to-br from-slate-900 to-cyan-950/30 border border-cyan-500/30 space-y-2.5">
            <div className="flex items-center space-x-2 text-cyan-300 font-bold font-mono text-xs uppercase">
              <Sparkles className="w-4 h-4" />
              <span>Phân Tích Lý Do Lựa Chọn Thông Số Khuyến Nghị</span>
            </div>
            <p className="text-xs text-slate-200 leading-relaxed bg-slate-950/60 p-3 rounded-lg border border-slate-800">
              {rec.scientificRationale}
            </p>
          </div>

          {/* Physics Mathematical Equations Box */}
          <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
            <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider font-mono flex items-center space-x-2">
              <Zap className="w-4 h-4 text-amber-400" />
              <span>Hệ Phương Trình Toán Lý Quang - Nhiệt Áp Dụng</span>
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px] font-mono">
              <div className="p-3 rounded-lg bg-slate-900/80 border border-slate-800 space-y-1.5">
                <span className="text-cyan-400 font-bold block">1. Độ sâu vết cắt d_cut (Cân bằng nhiệt động):</span>
                <div className="p-2.5 rounded bg-slate-950 text-amber-200 text-center flex items-center justify-center text-xs">
                  <span>d_cut = </span>
                  <span className="inline-flex flex-col text-center align-middle mx-1.5">
                    <span className="border-b border-amber-400/50 pb-0.5 text-xs text-amber-300 font-bold px-1">A(λ) · P_avg</span>
                    <span className="pt-0.5 text-xs text-amber-100 font-bold px-1">2w₀ · v · ρ · (c_p·ΔT + L_m + L_v)</span>
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 font-sans">
                  Quyết định độ sâu bóc tách vật liệu. Hiện tại: <strong className="text-cyan-300">d = {currentSim.actualDepthMm.toFixed(2)} mm</strong> / {matPhysics.plateThicknessMm.toFixed(2)} mm ({currentSim.cutThroughPercentage.toFixed(1)}%).
                </p>
              </div>

              <div className="p-3 rounded-lg bg-slate-900/80 border border-slate-800 space-y-1.5">
                <span className="text-emerald-400 font-bold block">2. Tỷ lệ chồng lấp xung η_overlap (Độ mịn / Nhám):</span>
                <div className="p-2.5 rounded bg-slate-950 text-emerald-200 text-center flex items-center justify-center text-xs">
                  <span>η_overlap = [ 1 − </span>
                  <span className="inline-flex flex-col text-center align-middle mx-1.5">
                    <span className="border-b border-emerald-400/50 pb-0.5 text-xs text-emerald-300 font-bold px-1">v</span>
                    <span className="pt-0.5 text-xs text-emerald-100 font-bold px-1">2w₀ · f</span>
                  </span>
                  <span>] × 100% = <strong className="text-emerald-300 ml-1">{currentSim.pulseOverlapPercent.toFixed(1)}%</strong></span>
                </div>
                <p className="text-[10px] text-slate-400 font-sans">
                  Khi η &gt; 75.0% (3/4): mép cắt bóng gương mịn (Ra ≤ 0.80 µm). Khi &lt; 30.0% (3/10): hố vi mô tách rời bavia.
                </p>
              </div>
            </div>
          </div>

          {/* Comparison Table: Current User Parameters vs Recommended Parameters */}
          <div className="p-4 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
            <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider font-mono flex items-center space-x-2">
              <Sliders className="w-4 h-4 text-lab-cyan" />
              <span>Bảng Đối Chiếu: Thông Số Hiện Tại vs Thông Số Khuyến Nghị Chuẩn</span>
            </h4>

            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-[11px]">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 px-2.5">Chỉ số công nghệ</th>
                    <th className="py-2 px-2.5 text-amber-400">Bạn đang chỉnh</th>
                    <th className="py-2 px-2.5 text-cyan-400">Khuyến nghị chuẩn ({rec.standardScenarioCode})</th>
                    <th className="py-2 px-2.5">Đánh giá kỹ thuật</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  <tr>
                    <td className="py-2 px-2.5 text-slate-300 font-sans">Công suất (P):</td>
                    <td className="py-2 px-2.5 font-bold text-amber-300">{laserPowerWatts.toFixed(1)} W</td>
                    <td className="py-2 px-2.5 font-bold text-cyan-300">{rec.powerWatts.toFixed(1)} W</td>
                    <td className="py-2 px-2.5 text-slate-400 font-sans">
                      {laserPowerWatts < rec.powerWatts * 0.7
                        ? '⚠️ Hơi thấp, có thể không đứt phôi'
                        : laserPowerWatts > rec.powerWatts * 1.4
                        ? '⚠️ Quá cao, dễ gây cháy đen mép cắt'
                        : '✓ Hợp lý'}
                    </td>
                  </tr>

                  <tr>
                    <td className="py-2 px-2.5 text-slate-300 font-sans">Tốc độ quét (v):</td>
                    <td className="py-2 px-2.5 font-bold text-amber-300">{scanSpeedMmS.toFixed(1)} mm/s</td>
                    <td className="py-2 px-2.5 font-bold text-cyan-300">{rec.speedMmS.toFixed(1)} mm/s</td>
                    <td className="py-2 px-2.5 text-slate-400 font-sans">
                      {scanSpeedMmS > rec.speedMmS * 1.5
                        ? '⚠️ Quá nhanh, năng lượng không kịp truyền'
                        : scanSpeedMmS < rec.speedMmS * 0.6
                        ? '⚠️ Quá chậm, nhiệt tích tụ làm biến tính phôi'
                        : '✓ Hợp lý'}
                    </td>
                  </tr>

                  <tr>
                    <td className="py-2 px-2.5 text-slate-300 font-sans">Tần số xung (f):</td>
                    <td className="py-2 px-2.5 font-bold text-amber-300">{pulseFrequencyKhz.toFixed(1)} kHz</td>
                    <td className="py-2 px-2.5 font-bold text-cyan-300">{rec.frequencyKhz.toFixed(1)} kHz</td>
                    <td className="py-2 px-2.5 text-slate-400 font-sans">
                      {pulseFrequencyKhz < 15
                        ? 'Xung tách rời, mép cắt sần sùi'
                        : 'Mép cắt liên tục mượt mà'}
                    </td>
                  </tr>

                  <tr>
                    <td className="py-2 px-2.5 text-slate-300 font-sans">Năng lượng đường (E_line = P/v):</td>
                    <td className="py-2 px-2.5 font-bold text-amber-300">
                      {currentSim.energyDensityJPerMm.toFixed(3)} J/mm <span className="text-[10px] text-amber-400/80 font-normal">({laserPowerWatts.toFixed(1)}/{scanSpeedMmS.toFixed(1)})</span>
                    </td>
                    <td className="py-2 px-2.5 font-bold text-cyan-300">
                      {recSim.energyDensityJPerMm.toFixed(3)} J/mm <span className="text-[10px] text-cyan-400/80 font-normal">({rec.powerWatts.toFixed(1)}/{rec.speedMmS.toFixed(1)})</span>
                    </td>
                    <td className="py-2 px-2.5 text-slate-400 font-sans">
                      Mật độ năng lượng quyết định độ sâu & HAZ
                    </td>
                  </tr>

                  <tr>
                    <td className="py-2 px-2.5 text-slate-300 font-sans">Độ sâu dự kiến (d_cut):</td>
                    <td className={`py-2 px-2.5 font-bold ${currentSim.isCutThrough ? 'text-emerald-400' : 'text-amber-400'}`}>
                      {currentSim.actualDepthMm.toFixed(2)} mm ({currentSim.cutThroughPercentage.toFixed(1)}%)
                    </td>
                    <td className="py-2 px-2.5 font-bold text-cyan-300">
                      {recSim.actualDepthMm.toFixed(2)} mm ({recSim.cutThroughPercentage.toFixed(1)}%)
                    </td>
                    <td className="py-2 px-2.5 text-slate-400 font-sans">
                      {currentSim.isCutThrough ? (
                        <span className="text-emerald-400 font-bold">✓ Cắt đứt 100% phôi</span>
                      ) : processMode === 'CUT' ? (
                        <span className="text-rose-400 font-bold">❌ CHƯA ĐỨT PHÔI</span>
                      ) : (
                        <span className="text-cyan-400">Khắc rãnh bề mặt</span>
                      )}
                    </td>
                  </tr>

                  <tr>
                    <td className="py-2 px-2.5 text-slate-300 font-sans">Độ nhám rãnh cắt (Ra):</td>
                    <td className="py-2 px-2.5 font-bold text-amber-300">{currentSim.surfaceRoughnessRaUm.toFixed(2)} µm</td>
                    <td className="py-2 px-2.5 font-bold text-cyan-300">{recSim.surfaceRoughnessRaUm.toFixed(2)} µm</td>
                    <td className="py-2 px-2.5 text-slate-400 font-sans">
                      {currentSim.surfaceRoughnessRaUm <= 0.5 ? 'Bóng gương / Cực mịn' : 'Nhẵn tiêu chuẩn'}
                    </td>
                  </tr>

                  <tr>
                    <td className="py-2 px-2.5 text-slate-300 font-sans">Độ rộng rãnh cắt (Kerf):</td>
                    <td className="py-2 px-2.5 font-bold text-amber-300">{currentSim.kerfWidthMm.toFixed(3)} mm</td>
                    <td className="py-2 px-2.5 font-bold text-cyan-300">{recSim.kerfWidthMm.toFixed(3)} mm</td>
                    <td className="py-2 px-2.5 text-slate-400 font-sans">
                      Sai số đường cắt gia công
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* =====================================================================
            3. MODAL FOOTER
           ===================================================================== */}
        <footer className="p-4 border-t border-slate-800 bg-slate-950/80 flex flex-col sm:flex-row items-center justify-between gap-3 flex-shrink-0">
          <div className="flex items-center space-x-2 text-[11px] text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0" />
            <span>Thông số đã được hiệu chuẩn qua 6 kịch bản vật lý tiêu chuẩn (KB-01 đến KB-06).</span>
          </div>

          <div className="flex items-center space-x-2 w-full sm:w-auto">
            <button
              onClick={() => setRationaleModalOpen(false)}
              className="flex-1 sm:flex-none px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 transition-all border border-slate-700"
            >
              Đóng
            </button>

            <button
              onClick={() => {
                applyRecommendedParameters();
                setRationaleModalOpen(false);
              }}
              className="flex-1 sm:flex-none px-5 py-2 rounded-xl text-xs font-bold bg-cyan-500 hover:bg-cyan-400 text-slate-950 transition-all shadow-lg shadow-cyan-950/50 flex items-center justify-center space-x-1.5 active:scale-95"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>ÁP DỤNG THÔNG SỐ CHUẨN NGAY</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}

