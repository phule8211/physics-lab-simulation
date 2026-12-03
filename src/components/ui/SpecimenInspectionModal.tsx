import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Download,
  FileText,
  Flame,
  Layers,
  Maximize2,
  Microscope,
  PackageCheck,
  RotateCcw,
  Scissors,
  Sparkles,
  Thermometer,
  X,
} from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { STATIONS } from '../../data/labConfig';
import { MaterialType, resolveMaterialItem } from '../../data/materialsConfig';
import { resolveCalibrationProfile } from '../../data/calibrationProfiles';
import { useLabStore } from '../../store/useLabStore';
import { simulateLaserPhysics } from '../../utils/laserPhysicsEngine';
import {
  CaliperMeasurement,
  computeLaserCrossSectionMetrics,
} from '../../utils/metrologyMath';
import {
  LabReportSnapshot,
  estimateEnergyAndCost,
} from '../../utils/reportExporter';
import { Specimen3DViewer, downloadSpecimenSvg } from './inspection/Specimen3DViewer';
import { OpticalMicroscopePanel } from './inspection/OpticalMicroscopePanel';
import { CrossSectionProfiler } from './inspection/CrossSectionProfiler';
import { LabReportExportPanel } from './inspection/LabReportExportPanel';

type ViewportTab = '3D' | 'MICROSCOPE' | 'PROFILER';
type RightPanelTab = 'METRICS' | 'EXPORT';

export function SpecimenInspectionModal() {
  const isSpecimenModalOpen = useLabStore((s) => s.isSpecimenModalOpen);
  if (!isSpecimenModalOpen) return null;
  return <SpecimenInspectionModalContent />;
}

function SpecimenInspectionModalContent() {
  const [viewportTab, setViewportTab] = useState<ViewportTab>('3D');
  const [rightTab, setRightTab] = useState<RightPanelTab>('METRICS');
  const [caliperMeasurements, setCaliperMeasurements] = useState<CaliperMeasurement[]>([]);

  const state = useLabStore(
    useShallow((s) => ({
      appMode: s.appMode,
      closeSpecimenModal: s.closeSpecimenModal,
      resetWorkpiece: s.resetWorkpiece,
      selectedMaterial: s.selectedMaterial,
      customMaterials: s.customMaterials,
      activeStationId: s.activeStationId,
      currentDesignName: s.currentDesignName,
      currentToolpaths: s.currentToolpaths,
      processMode: s.processMode,
      setProcessMode: s.setProcessMode,
      isPartDetached: s.isPartDetached,
      togglePartDetached: s.togglePartDetached,
      lastProcessedJob: s.lastProcessedJob,
      laserPowerWatts: s.laserPowerWatts,
      scanSpeedMmS: s.scanSpeedMmS,
      pulseFrequencyKhz: s.pulseFrequencyKhz,
      focalOffsetMm: s.focalOffsetMm,
      passes: s.passes,
      activeCalibrationProfileIds: s.activeCalibrationProfileIds,
      customCalibrationProfiles: s.customCalibrationProfiles,
      sopWorkflowId: s.sopWorkflowId,
      sopScore: s.sopScore,
      sopCertified: s.sopCertified,
      activeFaults: s.activeFaults,
      sopViolations: s.sopViolations,
      sopAuditLog: s.sopAuditLog,
    }))
  );

  const job = state.lastProcessedJob;
  const machineId = job ? job.machineId : state.activeStationId || 'CO2_LASER';
  const currentStation = STATIONS[machineId] || STATIONS.CO2_LASER;
  const effectiveMaterial = (job ? job.material : state.selectedMaterial) as MaterialType;
  const matConfig = resolveMaterialItem(effectiveMaterial, state.customMaterials);
  const effectiveProcessMode = job ? job.processMode : state.processMode;
  const effectiveDesignName = job ? job.designName : state.currentDesignName;
  const isCut = effectiveProcessMode === 'CUT' || effectiveProcessMode === 'through-cut';

  const power = job ? job.powerWatts : state.laserPowerWatts;
  const speed = job ? job.speedMmS : state.scanSpeedMmS;
  const frequency = job ? job.frequencyKhz : state.pulseFrequencyKhz;
  const focalOffset = job?.focalOffsetMm ?? state.focalOffsetMm;
  const passes = job?.passes ?? state.passes;

  const calibrationProfile = useMemo(
    () =>
      resolveCalibrationProfile(
        machineId,
        state.activeCalibrationProfileIds,
        state.customCalibrationProfiles
      ),
    [machineId, state.activeCalibrationProfileIds, state.customCalibrationProfiles]
  );

  const physics = useMemo(
    () =>
      simulateLaserPhysics(
        power,
        speed,
        frequency,
        machineId,
        effectiveMaterial,
        effectiveProcessMode,
        {
          focalOffsetMm: focalOffset,
          passes,
          calibrationProfile,
          customMaterials: state.customMaterials,
        }
      ),
    [
      power,
      speed,
      frequency,
      machineId,
      effectiveMaterial,
      effectiveProcessMode,
      focalOffset,
      passes,
      calibrationProfile,
      state.customMaterials,
    ]
  );

  const crossSection = useMemo(() => computeLaserCrossSectionMetrics(physics), [physics]);

  const reportSnapshot: LabReportSnapshot = useMemo(
    () => ({
      generatedAtIso: new Date().toISOString(),
      appMode: state.appMode,
      machineId,
      machineName: currentStation.name,
      wavelength: currentStation.wavelength,
      calibrationProfile,
      material: matConfig,
      designName: effectiveDesignName,
      processMode: effectiveProcessMode,
      laserParams: {
        powerWatts: power,
        speedMmS: speed,
        frequencyKhz: frequency,
        focalOffsetMm: focalOffset,
        passes,
      },
      physics,
      crossSection,
      caliperMeasurements,
      sopSummary: {
        workflowId: state.sopWorkflowId,
        score: state.sopScore,
        certified: state.sopCertified,
        activeFaults: state.activeFaults,
        violations: state.sopViolations,
        auditLog: state.sopAuditLog,
      },
      energyAndCost: estimateEnergyAndCost(power, state.currentToolpaths, speed, passes),
      lastProcessedJob: job,
    }),
    [
      state.appMode,
      state.currentToolpaths,
      state.sopWorkflowId,
      state.sopScore,
      state.sopCertified,
      state.activeFaults,
      state.sopViolations,
      state.sopAuditLog,
      machineId,
      currentStation,
      calibrationProfile,
      matConfig,
      effectiveDesignName,
      effectiveProcessMode,
      power,
      speed,
      frequency,
      focalOffset,
      passes,
      physics,
      crossSection,
      caliperMeasurements,
      job,
    ]
  );

  useEffect(() => {
    if (typeof document !== 'undefined' && document.pointerLockElement) {
      document.exitPointerLock();
    }
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        state.closeSpecimenModal();
      } else if ((e.code === 'Space' || e.key === 'x' || e.key === 'X') && isCut) {
        e.preventDefault();
        state.togglePartDetached();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [state, isCut]);

  const isCutSuccess = isCut ? (job ? job.isCutThrough : physics.isCutThrough) : true;
  const targetThickness = job ? job.targetThicknessMm : physics.targetThicknessMm;
  const actualDepth = job ? job.actualDepthMm : physics.actualDepthMm;
  const cutPercentage = job ? job.cutThroughPercentage : physics.cutThroughPercentage;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-slate-950/85 backdrop-blur-md select-none">
      <div className="glass-panel w-full max-w-6xl h-[90vh] max-h-[880px] flex flex-col rounded-2xl border border-slate-700/80 shadow-2xl bg-slate-900/95 overflow-hidden text-slate-100">
        {/* Header */}
        <header className="p-4 border-b border-slate-800 bg-slate-950/75 flex flex-wrap items-center justify-between gap-3 flex-shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <PackageCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-white tracking-wide">
                  KIỂM ĐỊNH METROLOGY & XUẤT BÁO CÁO
                </h3>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-bold">
                  {isCut ? `CẮT XUYÊN (${targetThickness}mm)` : 'KHẮC BỀ MẶT'}
                </span>
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded border font-bold ${
                    isCutSuccess
                      ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                      : 'bg-rose-500/25 text-rose-300 border-rose-500/50 animate-pulse'
                  }`}
                >
                  {isCutSuccess ? 'QC PASSED' : `CHƯA ĐỨT (${cutPercentage}%)`}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Mẫu: <b className="text-slate-200">{effectiveDesignName}</b> · Vật liệu:{' '}
                <b className="text-cyan-300">{matConfig.name}</b> · Kerf{' '}
                {(crossSection.topWidthUm / 1000).toFixed(3)} mm
              </p>
            </div>
          </div>

          <button
            onClick={state.closeSpecimenModal}
            className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition-all border border-slate-700"
            aria-label="Đóng bảng xem mẫu"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Main 12-Col Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-y-auto">
          {/* Left Viewport Column (Col 7): Tabs for 3D / Microscope / Profiler */}
          <div className="lg:col-span-7 flex flex-col border-b lg:border-b-0 lg:border-r border-slate-800 min-h-[380px]">
            <div className="p-2 bg-slate-950/90 border-b border-slate-800 flex items-center gap-1.5">
              {(
                [
                  { id: '3D', label: '3D Specimen', icon: Box },
                  { id: 'MICROSCOPE', label: 'Kính Hiển Vi & Thước Đo', icon: Microscope },
                  { id: 'PROFILER', label: 'Mặt Cắt Ngang (Profiler)', icon: Layers },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = viewportTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setViewportTab(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-all ${
                      active
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex-1 min-h-0">
              {viewportTab === '3D' && (
                <Specimen3DViewer
                  isCut={isCut}
                  isCutSuccess={isCutSuccess}
                  actualDepth={actualDepth}
                  targetThickness={targetThickness}
                  cutPercentage={cutPercentage}
                  isPartDetached={state.isPartDetached}
                  onToggleDetach={state.togglePartDetached}
                />
              )}
              {viewportTab === 'MICROSCOPE' && (
                <OpticalMicroscopePanel
                  materialColor={matConfig.color}
                  materialName={matConfig.name}
                  kerfWidthMm={physics.kerfWidthMm}
                  hazWidthUm={physics.hazWidthUm}
                  roughnessRaUm={physics.surfaceRoughnessRaUm}
                  edgeStatus={physics.edgeStatus}
                  isCutThrough={isCutSuccess}
                  measurements={caliperMeasurements}
                  onAddMeasurement={(m) => setCaliperMeasurements((prev) => [...prev, m])}
                  onRemoveMeasurement={(id) =>
                    setCaliperMeasurements((prev) => prev.filter((item) => item.id !== id))
                  }
                  onClearMeasurements={() => setCaliperMeasurements([])}
                />
              )}
              {viewportTab === 'PROFILER' && (
                <CrossSectionProfiler
                  laserMetrics={crossSection}
                  materialId={effectiveMaterial}
                  materialColor={matConfig.color}
                />
              )}
            </div>
          </div>

          {/* Right Inspection & Report Column (Col 5) */}
          <div className="lg:col-span-5 p-4 md:p-5 flex flex-col bg-slate-900/70 overflow-y-auto space-y-4">
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950/90 border border-slate-800 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setRightTab('METRICS')}
                className={`py-1.5 rounded-lg flex items-center justify-center gap-1.5 ${
                  rightTab === 'METRICS'
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Thermometer className="w-3.5 h-3.5" /> Thông số & QC
              </button>
              <button
                type="button"
                onClick={() => setRightTab('EXPORT')}
                className={`py-1.5 rounded-lg flex items-center justify-center gap-1.5 ${
                  rightTab === 'EXPORT'
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" /> Xuất Báo Cáo & JSON
              </button>
            </div>

            {rightTab === 'METRICS' ? (
              <div className="space-y-3.5 flex-1">
                <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Thiết bị & Hồ sơ:</span>
                    <span className="font-mono text-amber-300 font-bold">{calibrationProfile.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Độ sâu / Độ dày:</span>
                    <span className={`font-mono font-bold ${isCutSuccess ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {actualDepth} / {targetThickness} mm ({cutPercentage}%)
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-slate-800 text-center font-mono text-[10px]">
                    <div className="p-1.5 rounded-lg bg-slate-900 border border-slate-800">
                      <span className="text-slate-400 block">P (W)</span>
                      <span className="font-bold text-amber-300 text-xs">{power} W</span>
                    </div>
                    <div className="p-1.5 rounded-lg bg-slate-900 border border-slate-800">
                      <span className="text-slate-400 block">v (mm/s)</span>
                      <span className="font-bold text-cyan-300 text-xs">{speed} mm/s</span>
                    </div>
                    <div className="p-1.5 rounded-lg bg-slate-900 border border-slate-800">
                      <span className="text-slate-400 block">f (kHz)</span>
                      <span className="font-bold text-emerald-300 text-xs">{frequency} kHz</span>
                    </div>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2 text-xs font-mono">
                  <div className="text-[10px] text-amber-300 font-bold uppercase flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" /> Metrology HAZ, Taper & Ra
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Kerf (Đỉnh / Đáy):</span>
                    <span className="text-emerald-300">
                      {crossSection.topWidthUm.toFixed(1)} / {crossSection.bottomWidthUm.toFixed(1)} µm
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Góc vách Taper / HAZ:</span>
                    <span className="text-amber-300">
                      {crossSection.taperAngleDeg}° · {crossSection.hazWidthUm} µm
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Độ nhám Ra / Spot w(z):</span>
                    <span className="text-cyan-300">
                      {crossSection.roughnessRaUm} µm · {(physics.spotDiameterMm * 1000).toFixed(1)} µm
                    </span>
                  </div>
                </div>

                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => state.setProcessMode('CUT')}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center space-x-1 border ${
                      isCut
                        ? 'bg-amber-500/20 border-amber-500/60 text-amber-300'
                        : 'bg-slate-900 border-slate-800 text-slate-400'
                    }`}
                  >
                    <Scissors className="w-3.5 h-3.5" /> <span>Xem Cắt Xuyên</span>
                  </button>
                  <button
                    onClick={() => state.setProcessMode('ENGRAVE')}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-semibold flex items-center justify-center space-x-1 border ${
                      !isCut
                        ? 'bg-cyan-500/20 border-cyan-500/60 text-cyan-300'
                        : 'bg-slate-900 border-slate-800 text-slate-400'
                    }`}
                  >
                    <Flame className="w-3.5 h-3.5" /> <span>Xem Khắc Mặt</span>
                  </button>
                </div>

                {physics.scientificFeedback && (
                  <div className="p-3 rounded-xl bg-cyan-950/20 border border-cyan-500/30 text-[11px] text-slate-300 leading-relaxed">
                    {physics.scientificFeedback}
                  </div>
                )}

                <div className="p-3 rounded-xl bg-cyan-950/30 border border-cyan-800/50 flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-white block">Xuất file SVG vector</span>
                    <span className="text-[10px] text-cyan-300">Tải file SVG nạp máy laser thật</span>
                  </div>
                  <button
                    onClick={() => downloadSpecimenSvg(state.currentToolpaths, state.currentDesignName, effectiveProcessMode)}
                    className="px-3 py-1.5 rounded-lg bg-lab-cyan hover:bg-cyan-400 text-slate-950 font-bold text-xs flex items-center space-x-1"
                  >
                    <Download className="w-3.5 h-3.5" /> <span>Tải SVG</span>
                  </button>
                </div>
              </div>
            ) : (
              <LabReportExportPanel reportSnapshot={reportSnapshot} />
            )}
          </div>
        </div>

        {/* Footer */}
        <footer className="p-3.5 px-5 border-t border-slate-800 bg-slate-950/80 flex flex-wrap items-center justify-between gap-3 flex-shrink-0 text-xs">
          <div className="flex items-center space-x-2 text-slate-400 font-mono">
            <span>Nhấn <b className="text-white">[ESC]</b> để đóng</span>
            {isCut && (
              <>
                <span>•</span>
                <span>Nhấn <b className="text-white">[Space]</b> để nhấc rời</span>
              </>
            )}
          </div>

          <div className="flex items-center space-x-2">
            {isCut && (
              <button
                onClick={state.togglePartDetached}
                className="px-3.5 py-2 rounded-xl bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-700/80 text-cyan-300 font-bold flex items-center space-x-1.5"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>{state.isPartDetached ? 'Lắp Vào Tấm' : 'Nhấc Rời [Space]'}</span>
              </button>
            )}
            <button
              onClick={state.resetWorkpiece}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold flex items-center space-x-1.5 border border-slate-700"
            >
              <RotateCcw className="w-3.5 h-3.5" /> <span>Đặt Phôi Mới</span>
            </button>
            <button
              onClick={state.closeSpecimenModal}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center space-x-1.5 border border-emerald-400"
            >
              <CheckCircle2 className="w-4 h-4" /> <span>Đóng & Giữ Mẫu</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
