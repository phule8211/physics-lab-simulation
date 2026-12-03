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
import { BookOpen, Zap, CheckCircle2, Sparkles, Sliders, ShieldCheck } from 'lucide-react';
import { LabModalShell, MetricTile, LabAccordionItem } from './primitives/LabUI';

export function ScientificRationaleModal({ previewOpen = false }: { previewOpen?: boolean } = {}) {
  const isRationaleModalOpen = useLabStore((s) => s.isRationaleModalOpen);
  if (!previewOpen && !isRationaleModalOpen) return null;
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
  const closeModal = () => setRationaleModalOpen(false);

  return (
    <LabModalShell
      isOpen={true}
      onClose={closeModal}
      title="Cơ sở thông số"
      icon={<BookOpen className="w-4 h-4" />}
      badge={
        <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-400/30 font-mono text-[10px] font-semibold text-cyan-300 tabular-nums">
          {rec.standardScenarioCode}
        </span>
      }
      maxWidthClass="max-w-3xl"
      zIndexClass="z-[60]"
      bodyClassName="p-4 sm:p-5 space-y-3"
      ariaLabel="Cơ sở khoa học và lý do chọn thông số"
      footer={
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
            <span>Hiệu chuẩn KB-01 → KB-06</span>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={closeModal}
              className="flex-1 sm:flex-none px-4 py-1.5 rounded-xl text-xs font-medium bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 border border-white/10 transition-colors"
            >
              Đóng
            </button>
            <button
              type="button"
              onClick={() => {
                applyRecommendedParameters();
                closeModal();
              }}
              className="flex-1 sm:flex-none px-4 py-1.5 rounded-xl text-xs font-semibold bg-lab-accent hover:bg-cyan-300 text-slate-950 transition-colors flex items-center justify-center gap-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Áp dụng thông số chuẩn</span>
            </button>
          </div>
        </div>
      }
    >
      {/* Top concise metrics */}
      <div className="grid grid-cols-3 gap-2.5">
        <MetricTile
          label="Vật liệu"
          value={matConfig.name}
          subValue={`${matPhysics.plateThicknessMm} mm · ${processMode}`}
          valueClassName="text-sm text-cyan-300 truncate"
        />
        <MetricTile
          label={station.name}
          value={station.wavelength}
          subValue={`2w₀ = ${(machineOptical.beamWaferRadiusW0Mm * 2).toFixed(3)} mm`}
          valueClassName="text-sm text-amber-300"
        />
        <MetricTile
          label="Hấp thụ A(λ)"
          value={absorptivityPercent}
          unit="%"
          subValue={calibrationProfile.name}
          valueClassName="text-sm text-emerald-300"
        />
      </div>

      {/* Accordion 1: Rationale */}
      <LabAccordionItem
        title="Phân tích khuyến nghị"
        subtitle={rec.standardScenarioCode}
        icon={<Sparkles className="w-4 h-4 text-cyan-300" />}
        defaultOpen={true}
      >
        <p className="text-xs text-slate-300 leading-relaxed pt-1">{rec.scientificRationale}</p>
      </LabAccordionItem>

      {/* Accordion 2: Comparison table */}
      <LabAccordionItem
        title="Đối chiếu thông số"
        subtitle={`${laserPowerWatts.toFixed(0)}W · ${scanSpeedMmS.toFixed(0)}mm/s`}
        icon={<Sliders className="w-4 h-4 text-lab-accent" />}
        defaultOpen={true}
      >
        <div className="overflow-x-auto pt-1">
          <table className="w-full text-left font-mono text-[11px] tabular-nums">
            <thead>
              <tr className="border-b border-white/10 text-slate-400">
                <th className="py-1.5 px-2">Thông số</th>
                <th className="py-1.5 px-2 text-amber-300">Hiện tại</th>
                <th className="py-1.5 px-2 text-cyan-300">Chuẩn</th>
                <th className="py-1.5 px-2">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              <tr>
                <td className="py-1.5 px-2 text-slate-300 font-sans">Công suất (P)</td>
                <td className="py-1.5 px-2 text-amber-200">{laserPowerWatts.toFixed(1)} W</td>
                <td className="py-1.5 px-2 text-cyan-200">{rec.powerWatts.toFixed(1)} W</td>
                <td className="py-1.5 px-2 font-sans text-slate-400">
                  {laserPowerWatts < rec.powerWatts * 0.7
                    ? 'Thấp'
                    : laserPowerWatts > rec.powerWatts * 1.4
                    ? 'Dư nhiệt'
                    : 'Đạt'}
                </td>
              </tr>
              <tr>
                <td className="py-1.5 px-2 text-slate-300 font-sans">Tốc độ (v)</td>
                <td className="py-1.5 px-2 text-amber-200">{scanSpeedMmS.toFixed(1)} mm/s</td>
                <td className="py-1.5 px-2 text-cyan-200">{rec.speedMmS.toFixed(1)} mm/s</td>
                <td className="py-1.5 px-2 font-sans text-slate-400">
                  {scanSpeedMmS > rec.speedMmS * 1.5
                    ? 'Nhanh'
                    : scanSpeedMmS < rec.speedMmS * 0.6
                    ? 'Chậm'
                    : 'Đạt'}
                </td>
              </tr>
              <tr>
                <td className="py-1.5 px-2 text-slate-300 font-sans">Tần số (f)</td>
                <td className="py-1.5 px-2 text-amber-200">{pulseFrequencyKhz.toFixed(1)} kHz</td>
                <td className="py-1.5 px-2 text-cyan-200">{rec.frequencyKhz.toFixed(1)} kHz</td>
                <td className="py-1.5 px-2 font-sans text-slate-400">
                  {pulseFrequencyKhz < 15 ? 'Xung thưa' : 'Mượt'}
                </td>
              </tr>
              <tr>
                <td className="py-1.5 px-2 text-slate-300 font-sans">Năng lượng (E_line)</td>
                <td className="py-1.5 px-2 text-amber-200">{currentSim.energyDensityJPerMm.toFixed(3)} J/mm</td>
                <td className="py-1.5 px-2 text-cyan-200">{recSim.energyDensityJPerMm.toFixed(3)} J/mm</td>
                <td className="py-1.5 px-2 font-sans text-slate-400">P / v</td>
              </tr>
              <tr>
                <td className="py-1.5 px-2 text-slate-300 font-sans">Độ sâu (d_cut)</td>
                <td className={`py-1.5 px-2 ${currentSim.isCutThrough ? 'text-emerald-300' : 'text-amber-300'}`}>
                  {currentSim.actualDepthMm.toFixed(2)} mm ({currentSim.cutThroughPercentage.toFixed(0)}%)
                </td>
                <td className="py-1.5 px-2 text-cyan-200">
                  {recSim.actualDepthMm.toFixed(2)} mm ({recSim.cutThroughPercentage.toFixed(0)}%)
                </td>
                <td className="py-1.5 px-2 font-sans">
                  {currentSim.isCutThrough ? (
                    <span className="text-emerald-400 font-semibold">Đứt 100%</span>
                  ) : processMode === 'CUT' ? (
                    <span className="text-rose-400 font-semibold">Chưa đứt</span>
                  ) : (
                    <span className="text-cyan-400">Khắc mặt</span>
                  )}
                </td>
              </tr>
              <tr>
                <td className="py-1.5 px-2 text-slate-300 font-sans">Nhám (Ra)</td>
                <td className="py-1.5 px-2 text-amber-200">{currentSim.surfaceRoughnessRaUm.toFixed(2)} µm</td>
                <td className="py-1.5 px-2 text-cyan-200">{recSim.surfaceRoughnessRaUm.toFixed(2)} µm</td>
                <td className="py-1.5 px-2 font-sans text-slate-400">
                  {currentSim.surfaceRoughnessRaUm <= 0.5 ? 'Bóng mịn' : 'Tiêu chuẩn'}
                </td>
              </tr>
              <tr>
                <td className="py-1.5 px-2 text-slate-300 font-sans">Rãnh cắt (Kerf)</td>
                <td className="py-1.5 px-2 text-amber-200">{currentSim.kerfWidthMm.toFixed(3)} mm</td>
                <td className="py-1.5 px-2 text-cyan-200">{recSim.kerfWidthMm.toFixed(3)} mm</td>
                <td className="py-1.5 px-2 font-sans text-slate-400">Độ rộng vết</td>
              </tr>
            </tbody>
          </table>
        </div>
      </LabAccordionItem>

      {/* Accordion 3: Physics equations */}
      <LabAccordionItem
        title="Phương trình d_cut & η_overlap"
        subtitle={`η = ${currentSim.pulseOverlapPercent.toFixed(1)}%`}
        icon={<Zap className="w-4 h-4 text-amber-400" />}
        defaultOpen={false}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1 text-[11px] font-mono tabular-nums">
          <div className="p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.06] space-y-1.5">
            <span className="text-cyan-300 font-semibold block">d_cut = A(λ)·P / [2w₀·v·ρ·(c_p·ΔT + L_m + L_v)]</span>
            <span className="text-slate-400 block">
              Hiện tại: <strong className="text-slate-100">{currentSim.actualDepthMm.toFixed(2)} / {matPhysics.plateThicknessMm.toFixed(2)} mm</strong>
            </span>
          </div>
          <div className="p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.06] space-y-1.5">
            <span className="text-emerald-300 font-semibold block">η_overlap = [1 − v / (2w₀·f)] × 100%</span>
            <span className="text-slate-400 block">
              Hiện tại: <strong className="text-emerald-300">{currentSim.pulseOverlapPercent.toFixed(1)}%</strong> (Ra ≤ 0.8 µm khi η &gt; 75%)
            </span>
          </div>
        </div>
      </LabAccordionItem>
    </LabModalShell>
  );
}
