import React, { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  AlertOctagon,
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Flame,
  MessageSquareText,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { useLabStore } from '../../store/useLabStore';
import { buildSopHardwareSnapshot } from '../../store/slices/sopSlice';
import {
  FAULT_SCENARIOS,
  type FaultId,
  GOGGLES_PRESETS,
  SOP_WORKFLOWS,
  type SopWorkflowId,
  evaluateSopChecklist,
} from '../../utils/sopEngine';

type SopPanelTab = 'CHECKLIST' | 'FAULTS' | 'AUDIT';

/**
 * Compact SOP Certification HUD with 7-step progress tracking, optical/safety interlocks,
 * 5 Fault Injection training scenarios, real-time scoring (0-100), and KS. Dung guidance link.
 */
export const SopChecklistHUD: React.FC = () => {
  const [activeTab, setActiveTab] = useState<SopPanelTab>('CHECKLIST');
  const [faultFeedback, setFaultFeedback] = useState<string | null>(null);

  const state = useLabStore(
    useShallow((s) => ({
      appMode: s.appMode,
      isSopHudOpen: s.isSopHudOpen,
      isSopHudCollapsed: s.isSopHudCollapsed,
      sopWorkflowId: s.sopWorkflowId,
      isSopSessionActive: s.isSopSessionActive,
      sopScore: s.sopScore,
      sopCertified: s.sopCertified,
      sopViolations: s.sopViolations,
      sopAuditLog: s.sopAuditLog,
      activeFaults: s.activeFaults,
      fireEStopAcknowledged: s.fireEStopAcknowledged,
      workstationCleaned: s.workstationCleaned,
      isAptomatOn: s.isAptomatOn,
      isCeilingLampsAptomatOn: s.isCeilingLampsAptomatOn,
      machinePower: s.machinePower,
      isMachineRunning: s.isMachineRunning,
      isCuttingJob: s.isCuttingJob,
      chillerStatus: s.chillerStatus,
      chillerFlowRate: s.chillerFlowRate,
      isFumeExtractorOn: s.isFumeExtractorOn,
      smokeDensity: s.smokeDensity,
      sampleTemperature: s.sampleTemperature,
      operatorPPE: s.operatorPPE,
      chemicalSafetyPpe: s.chemicalSafetyPpe,
      chemicalBeaker: s.chemicalBeaker,
      etchBathTempC: s.etchBathTempC,
      emergencyWashProgress: s.emergencyWashProgress,
      isWorkpieceClamped: s.isWorkpieceClamped,
      focalOffsetMm: s.focalOffsetMm,
      hasRunFrameTest: s.hasRunFrameTest,
      isLidOpen: s.isLidOpen,
      interlockTriggered: s.interlockTriggered,
      lensContaminationFactor: s.lensContaminationFactor,
      mirrorMisalignmentMm: s.mirrorMisalignmentMm,
      activeStationId: s.activeStationId,
      // Actions
      setSopHudOpen: s.setSopHudOpen,
      setSopHudCollapsed: s.setSopHudCollapsed,
      setSopWorkflowId: s.setSopWorkflowId,
      startSopSession: s.startSopSession,
      enterInspection: s.enterInspection,
      toggleAptomat: s.toggleAptomat,
      toggleCeilingLampsAptomat: s.toggleCeilingLampsAptomat,
      setMachinePower: s.setMachinePower,
      setChillerStatus: s.setChillerStatus,
      setFumeExtractorOn: s.setFumeExtractorOn,
      selectGogglesPreset: s.selectGogglesPreset,
      toggleGlovesESD: s.toggleGlovesESD,
      toggleChemicalPpe: s.toggleChemicalPpe,
      setWorkpieceClamped: s.setWorkpieceClamped,
      setFocalOffsetMm: s.setFocalOffsetMm,
      startFraming: s.startFraming,
      setLidOpen: s.setLidOpen,
      cleanLensContamination: s.cleanLensContamination,
      alignOpticsMirrors: s.alignOpticsMirrors,
      triggerEmergencyStop: s.triggerEmergencyStop,
      injectFault: s.injectFault,
      injectRandomFault: s.injectRandomFault,
      resolveFault: s.resolveFault,
      completeSopShutdownAndCleanup: s.completeSopShutdownAndCleanup,
      openNpcDialog: s.openNpcDialog,
      setNpcTopic: s.setNpcTopic,
      openChemicalModal: s.openChemicalModal,
    }))
  );

  const visible = state.appMode === 'training_sop' || state.isSopHudOpen;

  const snap = useMemo(() => buildSopHardwareSnapshot(useLabStore.getState()), [
    state.sopWorkflowId,
    state.isAptomatOn,
    state.isCeilingLampsAptomatOn,
    state.machinePower,
    state.isMachineRunning,
    state.isCuttingJob,
    state.chillerStatus,
    state.chillerFlowRate,
    state.isFumeExtractorOn,
    state.smokeDensity,
    state.sampleTemperature,
    state.operatorPPE,
    state.chemicalSafetyPpe,
    state.chemicalBeaker,
    state.etchBathTempC,
    state.emergencyWashProgress,
    state.isWorkpieceClamped,
    state.focalOffsetMm,
    state.hasRunFrameTest,
    state.isLidOpen,
    state.interlockTriggered,
    state.workstationCleaned,
    state.lensContaminationFactor,
    state.mirrorMisalignmentMm,
    state.activeFaults,
    state.activeStationId,
  ]);

  const checklist = useMemo(
    () => evaluateSopChecklist(state.sopWorkflowId, snap),
    [state.sopWorkflowId, snap]
  );

  if (!visible) return null;

  const completedCount = checklist.filter((item) => item.completed).length;
  const wf = SOP_WORKFLOWS[state.sopWorkflowId];
  const hasFault = state.activeFaults.length > 0;
  const targetMachineId = wf.stationId === 'UV_LASER' ? 'UV_LASER' : 'CO2_LASER';

  const handleOpenNpcSopHelp = () => {
    state.openNpcDialog();
    state.setNpcTopic('SOP_FAULT_DIAGNOSTICS');
  };

  const handleResolveFault = (id: FaultId) => {
    const res = state.resolveFault(id);
    setFaultFeedback(res.message);
  };

  // Collapsed compact top-left pill (SOP 3/7 • 100đ)
  if (state.isSopHudCollapsed) {
    return (
      <div className="fixed top-[4.1rem] left-3 sm:left-4 z-30 pointer-events-auto">
        <button
          type="button"
          data-testid="sop-compact-pill"
          onClick={() => state.setSopHudCollapsed(false)}
          title="Nhấn để mở Checklist SOP 7 bước & Giả lập sự cố"
          className={`lab-pill px-3 py-1.5 rounded-full flex items-center gap-2 text-xs transition-all hover:border-lab-accent/50 ${
            hasFault ? 'border-rose-500/60 bg-rose-950/60 text-rose-200 animate-pulse' : 'text-slate-100'
          }`}
        >
          <ClipboardCheck
            className={`w-3.5 h-3.5 ${
              hasFault ? 'text-rose-400' : state.sopCertified ? 'text-emerald-400' : 'text-lab-accent'
            }`}
          />
          <span className="font-display font-semibold">SOP</span>
          <span className="font-mono tabular-nums text-[11px] text-slate-200">
            {completedCount}/7 • {state.sopScore}đ
          </span>
          {hasFault && (
            <span className="px-1.5 py-0.5 rounded-full bg-rose-500/30 text-[10px] font-mono tabular-nums text-rose-200">
              !{state.activeFaults.length}
            </span>
          )}
          <ChevronDown className="w-3.5 h-3.5 text-lab-muted" />
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Bảng Sát Hạch SOP & Huấn Luyện Sự Cố"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      className="fixed top-[4.1rem] left-3 sm:left-4 z-30 w-[340px] max-w-[92vw] max-h-[calc(100vh-10rem)] flex flex-col rounded-2xl lab-glass text-slate-100 pointer-events-auto overflow-hidden font-sans"
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-white/[0.08] flex items-center justify-between gap-2">
        <div className="flex items-center space-x-2 min-w-0">
          <div
            className={`p-1.5 rounded-lg border ${
              hasFault
                ? 'bg-rose-500/20 border-rose-500/50 text-rose-300 animate-pulse'
                : state.sopCertified
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                  : 'bg-lab-accent/15 border-lab-accent/40 text-lab-accent'
            }`}
          >
            <ClipboardCheck className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-xs font-semibold truncate flex items-center gap-1.5">
              <span>SOP</span>
              <span className="font-mono tabular-nums text-[11px] text-slate-200">
                {completedCount}/7 • {state.sopScore}đ
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-1 shrink-0">
          <button
            type="button"
            onClick={() => state.setSopHudCollapsed(true)}
            className="p-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-slate-300"
            title="Thu gọn thành pill SOP"
          >
            <ChevronUp className="w-3.5 h-3.5" />
          </button>
          {state.appMode !== 'training_sop' && (
            <button
              type="button"
              onClick={() => state.setSopHudOpen(false)}
              className="p-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-slate-300"
              title="Đóng bảng SOP"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto flex flex-col">
          {/* Workflow Selector & Start/Restart Row */}
          <div className="p-2.5 border-b border-slate-800/80 space-y-2 bg-slate-950/60">
            <div className="grid grid-cols-3 gap-1">
              {(Object.keys(SOP_WORKFLOWS) as SopWorkflowId[]).map((wfId) => {
                const item = SOP_WORKFLOWS[wfId];
                const active = state.sopWorkflowId === wfId;
                return (
                  <button
                    key={wfId}
                    type="button"
                    onClick={() => {
                      state.setSopWorkflowId(wfId);
                      if (wfId !== 'WET_CHEMICAL_ETCH' && item.stationId !== 'chemical_rack') {
                        state.enterInspection(item.stationId);
                      }
                    }}
                    className={`px-1.5 py-1 rounded-lg text-[10px] font-mono border text-center truncate transition-all ${
                      active
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 font-bold'
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {item.shortTitle}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-1.5">
              <button
                type="button"
                onClick={() => state.startSopSession(state.sopWorkflowId)}
                className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/50 text-emerald-200 text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all"
              >
                {state.isSopSessionActive ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5" /> <span>Thi Lại SOP (100đ)</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" /> <span>Bắt Đầu Sát Hạch SOP</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleOpenNpcSopHelp}
                className="py-1.5 px-2.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-200 text-[11px] font-semibold flex items-center gap-1 transition-all"
                title="Mở hướng dẫn chẩn đoán trực tiếp từ KS. Nguyễn Văn Dũng"
              >
                <MessageSquareText className="w-3.5 h-3.5" />
                <span>KS. Dũng</span>
              </button>
            </div>
          </div>

          {/* Sub-Tabs: Checklist / Faults / Audit */}
          <div className="grid grid-cols-3 gap-1 p-1.5 bg-slate-900/60 border-b border-slate-800 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab('CHECKLIST')}
              className={`py-1 rounded-lg transition-all ${
                activeTab === 'CHECKLIST'
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              7 Bước ({completedCount}/7)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('FAULTS')}
              className={`py-1 rounded-lg transition-all flex items-center justify-center gap-1 ${
                activeTab === 'FAULTS'
                  ? 'bg-rose-500/20 text-rose-200 border border-rose-500/40'
                  : hasFault
                    ? 'text-rose-300 animate-pulse'
                    : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <span>Sự cố ({state.activeFaults.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('AUDIT')}
              className={`py-1 rounded-lg transition-all ${
                activeTab === 'AUDIT'
                  ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Nhật ký ({state.sopViolations.length})
            </button>
          </div>

          {/* Active Fault Emergency Alert Strip */}
          {hasFault && (
            <div className="p-2.5 bg-rose-950/70 border-b border-rose-500/60 space-y-1.5">
              {state.activeFaults.map((fid) => {
                const fDef = FAULT_SCENARIOS[fid];
                return (
                  <div key={fid} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs font-bold text-rose-200">
                      <span className="flex items-center gap-1">
                        <AlertOctagon className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        <span className="truncate">{fDef.shortTitle}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleResolveFault(fid)}
                        className="px-2 py-0.5 rounded bg-emerald-500/30 hover:bg-emerald-500/50 border border-emerald-400/60 text-emerald-100 text-[10px] font-mono shrink-0"
                      >
                        Khắc phục
                      </button>
                    </div>
                    <p className="text-[10px] text-rose-200/85 leading-snug">
                      {fDef.npcDungAdvice}
                    </p>
                  </div>
                );
              })}

              {state.activeFaults.includes('thermal_runaway_fire') && !state.fireEStopAcknowledged && (
                <button
                  type="button"
                  onClick={state.triggerEmergencyStop}
                  className="w-full py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-lg animate-pulse"
                >
                  <Flame className="w-4 h-4" /> BẤM EMERGENCY STOP (E-STOP) NGAY!
                </button>
              )}

              {faultFeedback && (
                <div className="text-[10px] font-mono text-amber-200 bg-slate-950/60 p-1.5 rounded">
                  {faultFeedback}
                </div>
              )}
            </div>
          )}

          {/* TAB 1: CHECKLIST & HARDWARE QUICK ACTIONS */}
          {activeTab === 'CHECKLIST' && (
            <div className="p-2.5 space-y-2.5 text-xs">
              {/* PPE Goggles OD Selection Strip (Laser workflows) */}
              {state.sopWorkflowId !== 'WET_CHEMICAL_ETCH' ? (
                <div className="p-2 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-mono text-cyan-300">
                    <span>KÍNH BẢO HỘ PPE ({wf.requiredWavelengthLabel} · OD{wf.requiredGogglesOD}+)</span>
                    <button
                      type="button"
                      onClick={state.toggleGlovesESD}
                      className="text-slate-300 hover:text-white underline"
                    >
                      {state.operatorPPE.glovesESD ? 'Găng ESD ✓' : 'Găng Kevlar'}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {GOGGLES_PRESETS.map((preset) => {
                      const active =
                        state.operatorPPE.gogglesWavelength === preset.wavelength &&
                        (state.operatorPPE.gogglesODRating ?? preset.odRating) === preset.odRating;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => state.selectGogglesPreset(preset.wavelength, preset.odRating)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-mono border text-left truncate transition-all ${
                            active
                              ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 font-bold'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="p-2 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1.5">
                  <div className="text-[10px] font-mono text-emerald-300">PPE HÓA CHẤT ƯỚT (SDS)</div>
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => state.toggleChemicalPpe('fumeHoodActive')}
                      className={`px-2 py-1 rounded text-[10px] font-mono border ${
                        state.chemicalSafetyPpe.fumeHoodActive
                          ? 'bg-emerald-500/20 border-emerald-500 text-emerald-200'
                          : 'bg-slate-950 border-slate-700 text-slate-400'
                      }`}
                    >
                      Tủ hút {state.chemicalSafetyPpe.fumeHoodActive ? 'ON' : 'OFF'}
                    </button>
                    <button
                      type="button"
                      onClick={() => state.toggleChemicalPpe('glovesChemical')}
                      className={`px-2 py-1 rounded text-[10px] font-mono border ${
                        state.chemicalSafetyPpe.glovesChemical
                          ? 'bg-emerald-500/20 border-emerald-500 text-emerald-200'
                          : 'bg-slate-950 border-slate-700 text-slate-400'
                      }`}
                    >
                      Găng axit
                    </button>
                    <button
                      type="button"
                      onClick={() => state.toggleChemicalPpe('gogglesSplash')}
                      className={`px-2 py-1 rounded text-[10px] font-mono border ${
                        state.chemicalSafetyPpe.gogglesSplash
                          ? 'bg-emerald-500/20 border-emerald-500 text-emerald-200'
                          : 'bg-slate-950 border-slate-700 text-slate-400'
                      }`}
                    >
                      Kính chống bắn
                    </button>
                    <button
                      type="button"
                      onClick={state.openChemicalModal}
                      className="px-2 py-1 rounded text-[10px] font-mono bg-cyan-500/20 border border-cyan-500/40 text-cyan-200"
                    >
                      Mở Bồn Pha Chế
                    </button>
                  </div>
                </div>
              )}

              {/* 7-Step Compact 1-Line-Per-Step Checklist */}
              <div className="space-y-1">
                {checklist.map((item, idx) => (
                  <div
                    key={item.definition.key}
                    title={item.completed ? item.definition.description : item.blockedReason || item.definition.description}
                    className={`px-2.5 py-1.5 rounded-lg border transition-colors flex items-center justify-between gap-2 ${
                      item.completed
                        ? 'bg-emerald-950/25 border-emerald-500/35 text-emerald-100'
                        : 'bg-white/[0.03] border-white/[0.06] text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {item.completed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      )}
                      <span className="text-[11px] font-medium truncate">
                        <span className="font-mono tabular-nums text-lab-muted mr-1">{idx + 1}.</span>
                        {item.definition.title}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-[10px] text-lab-muted shrink-0">
                      {item.completed ? 'OK' : 'Chờ'}
                    </span>
                  </div>
                ))}
              </div>

              {/* Hardware Action Shortcuts for Completing Steps */}
              <div className="p-2 rounded-xl bg-slate-900/90 border border-slate-800 space-y-1.5">
                <div className="text-[10px] font-mono text-slate-400 uppercase">
                  Thao tác phần cứng nhanh (SOP)
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono">
                  <button
                    type="button"
                    onClick={() => {
                      if (!state.isAptomatOn) state.toggleAptomat();
                      if (!state.isCeilingLampsAptomatOn) state.toggleCeilingLampsAptomat();
                      state.setMachinePower(targetMachineId, true);
                    }}
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-200 flex items-center justify-center gap-1"
                  >
                    <Zap className="w-3 h-3" /> Đóng Aptomat & Nguồn
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      state.setChillerStatus('normal');
                      state.setFumeExtractorOn(true);
                    }}
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-200"
                  >
                    Chiller + Hút khói ON
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      state.setWorkpieceClamped(true);
                      state.setFocalOffsetMm(0);
                    }}
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-200"
                  >
                    Kẹp Phôi + Z=0mm
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      state.startFraming();
                      state.setLidOpen(false);
                    }}
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-violet-200"
                  >
                    Frame Test + Đóng nắp
                  </button>
                </div>

                <button
                  type="button"
                  onClick={state.completeSopShutdownAndCleanup}
                  className="w-full py-1.5 rounded-lg bg-gradient-to-r from-cyan-500/25 to-emerald-500/25 hover:from-cyan-500/40 hover:to-emerald-500/40 border border-cyan-500/50 text-cyan-100 font-bold text-[11px] flex items-center justify-center gap-1.5"
                >
                  <Award className="w-3.5 h-3.5 text-amber-300" />
                  <span>Bước 7: Tắt nguồn & Vệ sinh (Chấm điểm SOP)</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: FAULT INJECTION TRAINING */}
          {activeTab === 'FAULTS' && (
            <div className="p-2.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-300 font-semibold">
                  Kích hoạt sự cố mô phỏng (Fault Injection):
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const id = state.injectRandomFault();
                    setFaultFeedback(`Đã kích hoạt ngẫu nhiên: ${FAULT_SCENARIOS[id].shortTitle}`);
                  }}
                  className="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/50 text-amber-200 text-[10px] font-bold flex items-center gap-1"
                >
                  <Sparkles className="w-3 h-3" /> Ngẫu nhiên
                </button>
              </div>

              <div className="space-y-1.5">
                {(Object.keys(FAULT_SCENARIOS) as FaultId[]).map((fid) => {
                  const fDef = FAULT_SCENARIOS[fid];
                  const isActive = state.activeFaults.includes(fid);
                  return (
                    <div
                      key={fid}
                      className={`p-2 rounded-xl border ${
                        isActive
                          ? 'bg-rose-950/50 border-rose-500/60'
                          : 'bg-slate-900/75 border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-100">
                          {fDef.shortTitle}
                        </span>
                        <div className="flex items-center gap-1">
                          {isActive ? (
                            <button
                              type="button"
                              onClick={() => handleResolveFault(fid)}
                              className="px-2 py-0.5 rounded bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400 text-emerald-200 text-[10px] font-bold"
                            >
                              Xử lý ngay
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => state.injectFault(fid)}
                              className="px-2 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/35 border border-rose-500/40 text-rose-200 text-[10px] font-semibold"
                            >
                              Kích hoạt
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-1 leading-snug">
                        {fDef.symptom}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Optical & Remediation Quick Tools */}
              <div className="grid grid-cols-2 gap-1.5 pt-1 text-[10px] font-mono">
                <button
                  type="button"
                  onClick={state.cleanLensContamination}
                  className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-cyan-200 flex items-center justify-center gap-1"
                >
                  <Wrench className="w-3 h-3" /> Lau muội thấu kính
                </button>
                <button
                  type="button"
                  onClick={state.alignOpticsMirrors}
                  className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-200 flex items-center justify-center gap-1"
                >
                  <ShieldCheck className="w-3 h-3" /> Căn gương đồng trục
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: AUDIT LOG */}
          {activeTab === 'AUDIT' && (
            <div className="p-2.5 space-y-1.5">
              {state.sopAuditLog.length === 0 ? (
                <div className="text-[11px] text-slate-400 text-center py-6">
                  Chưa có nhật ký. Hãy bấm &quot;Bắt Đầu Sát Hạch SOP&quot; để ghi nhận thao tác.
                </div>
              ) : (
                state.sopAuditLog.map((entry) => (
                  <div
                    key={entry.id}
                    className={`p-2 rounded-lg border text-[10px] font-mono leading-snug ${
                      entry.kind === 'VIOLATION' || entry.kind === 'FAULT_INJECTED'
                        ? 'bg-rose-950/40 border-rose-500/40 text-rose-200'
                        : entry.kind === 'CERTIFIED' || entry.kind === 'FAULT_RESOLVED'
                          ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                          : 'bg-slate-900/80 border-slate-800 text-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[9px] opacity-75 mb-0.5">
                      <span>{entry.kind}</span>
                      <span>Điểm: {entry.scoreAfter}</span>
                    </div>
                    <div>{entry.message}</div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
    </aside>
  );
};
