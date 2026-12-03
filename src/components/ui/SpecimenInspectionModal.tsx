import React, { useEffect, useMemo, useState } from 'react';
import {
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
  Thermometer,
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
import { LabModalShell, MetricTile, SegmentedTabs } from './primitives/LabUI';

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
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.code === 'Space' || e.key === 'x' || e.key === 'X') && isCut) {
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

  const viewportTabs = (
    <SegmentedTabs<ViewportTab>
      tabs={[
        { id: '3D', label: 'Mẫu 3D', icon: <Box className="w-3.5 h-3.5" /> },
        { id: 'MICROSCOPE', label: 'Hiển vi', icon: <Microscope className="w-3.5 h-3.5" /> },
        { id: 'PROFILER', label: 'Mặt cắt', icon: <Layers className="w-3.5 h-3.5" /> },
      ]}
      activeTab={viewportTab}
      onChange={setViewportTab}
    />
  );

  return (
    <LabModalShell
      onClose={state.closeSpecimenModal}
      title="Metrology & Báo Cáo"
      icon={<PackageCheck className="w-4 h-4" />}
      badge={
        <span
          className={`text-[10px] font-mono tabular-nums px-2 py-0.5 rounded-full border font-semibold ${
            isCutSuccess
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'
              : 'bg-rose-500/15 text-rose-300 border-rose-500/40'
          }`}
        >
          {isCutSuccess ? 'QC PASSED' : `${cutPercentage}%`}
        </span>
      }
      headerCenter={viewportTabs}
      maxWidthClass="max-w-6xl"
      heightClass="h-[90vh] max-h-[860px]"
      bodyClassName="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden"
      footer={
        <>
          <div className="flex items-center gap-2 font-mono tabular-nums text-[11px] text-slate-400">
            <span className="text-white font-semibold">{effectiveDesignName}</span>
            <span>·</span>
            <span className="text-lab-accent">{matConfig.name}</span>
          </div>

          <div className="flex items-center gap-2">
            {isCut && (
              <button
                type="button"
                onClick={state.togglePartDetached}
                className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-cyan-200 font-medium flex items-center gap-1.5 transition-colors"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>{state.isPartDetached ? 'Lắp lại' : 'Nhấc rời [Space]'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={state.resetWorkpiece}
              className="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-slate-200 font-medium flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Phôi mới</span>
            </button>
            <button
              type="button"
              onClick={state.closeSpecimenModal}
              className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 border border-emerald-400/50 text-white font-semibold flex items-center gap-1.5 transition-colors"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Hoàn tất</span>
            </button>
          </div>
        </>
      }
    >
      {/* Left Large Metrology Viewport (8 Cols) */}
      <div className="lg:col-span-8 flex flex-col border-b lg:border-b-0 lg:border-r border-white/[0.08] min-h-[380px] overflow-hidden">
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

      {/* Right Compact Metrics / Export Column (4 Cols) */}
      <div className="lg:col-span-4 p-4 flex flex-col gap-3 overflow-y-auto bg-lab-bg/35">
        <SegmentedTabs<RightPanelTab>
          fullWidth
          tabs={[
            { id: 'METRICS', label: 'Thông số', icon: <Thermometer className="w-3.5 h-3.5" /> },
            { id: 'EXPORT', label: 'Xuất báo cáo', icon: <FileText className="w-3.5 h-3.5" /> },
          ]}
          activeTab={rightTab}
          onChange={setRightTab}
        />

        {rightTab === 'METRICS' ? (
          <div className="flex flex-col gap-3 flex-1">
            {/* Concise Quantitative Metrology Chips */}
            <div className="grid grid-cols-2 gap-2">
              <MetricTile
                label="Kerf"
                value={(crossSection.topWidthUm / 1000).toFixed(3)}
                unit="mm"
                valueClassName="text-emerald-300"
              />
              <MetricTile
                label="Depth"
                value={actualDepth.toFixed(2)}
                unit={`/ ${targetThickness}mm`}
                valueClassName={isCutSuccess ? 'text-emerald-300' : 'text-rose-400'}
              />
              <MetricTile
                label="HAZ"
                value={crossSection.hazWidthUm}
                unit="µm"
                valueClassName="text-amber-300"
              />
              <MetricTile
                label="Taper"
                value={`${crossSection.taperAngleDeg}°`}
                unit={`Ra ${crossSection.roughnessRaUm}µm`}
                valueClassName="text-cyan-300"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <MetricTile label="P" value={power} unit="W" valueClassName="text-amber-300" />
              <MetricTile label="v" value={speed} unit="mm/s" valueClassName="text-cyan-300" />
              <MetricTile label="f" value={frequency} unit="kHz" valueClassName="text-emerald-300" />
            </div>

            <div className="lab-glass-subtle rounded-xl px-3 py-2 flex items-center justify-between text-[11px] font-mono">
              <span className="text-lab-muted truncate">{calibrationProfile.name.split('(')[0]}</span>
              <span className="text-cyan-300 shrink-0">
                2w={(physics.spotDiameterMm * 1000).toFixed(0)}µm
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => state.setProcessMode('CUT')}
                className={`py-2 px-2.5 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors ${
                  isCut
                    ? 'bg-amber-500/20 border-amber-400/45 text-amber-200'
                    : 'bg-white/[0.04] border-white/[0.08] text-slate-400 hover:text-white'
                }`}
              >
                <Scissors className="w-3.5 h-3.5" /> <span>Cắt</span>
              </button>
              <button
                type="button"
                onClick={() => state.setProcessMode('ENGRAVE')}
                className={`py-2 px-2.5 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors ${
                  !isCut
                    ? 'bg-lab-accent/20 border-lab-accent/45 text-cyan-200'
                    : 'bg-white/[0.04] border-white/[0.08] text-slate-400 hover:text-white'
                }`}
              >
                <Flame className="w-3.5 h-3.5" /> <span>Khắc</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                downloadSpecimenSvg(
                  state.currentToolpaths,
                  state.currentDesignName,
                  effectiveProcessMode
                )
              }
              className="mt-auto w-full py-2 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-cyan-200 font-medium text-xs flex items-center justify-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-lab-accent" />
              <span>Tải SVG Vector</span>
            </button>
          </div>
        ) : (
          <LabReportExportPanel reportSnapshot={reportSnapshot} />
        )}
      </div>
    </LabModalShell>
  );
}
