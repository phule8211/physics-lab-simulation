import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Printer,
  Upload,
} from 'lucide-react';
import { useLabStore } from '../../../store/useLabStore';
import {
  LabReportSnapshot,
  SessionJsonSnapshot,
  exportLabSessionToCsv,
  exportTestGridResultToCsv,
  generateLabReportHtml,
  parseSessionSnapshotJson,
  serializeSessionSnapshotToJson,
} from '../../../utils/reportExporter';
import { generateMaterialTestGrid, getDefaultTestGridRanges } from '../../../utils/testGridGenerator';
import { MetricTile } from '../primitives/LabUI';

interface LabReportExportPanelProps {
  reportSnapshot: LabReportSnapshot;
}

function triggerFileDownload(content: string, fileName: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const LabReportExportPanel: React.FC<LabReportExportPanelProps> = ({ reportSnapshot }) => {
  const [notice, setNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const buildJsonSnapshot = (): SessionJsonSnapshot => {
    const s = useLabStore.getState();
    return {
      schemaVersion: 'phanulab-session-v1',
      exportedAtIso: new Date().toISOString(),
      appMode: s.appMode,
      activeStationId: s.activeStationId,
      selectedMaterial: s.selectedMaterial,
      processMode: s.processMode,
      currentDesignName: s.currentDesignName,
      currentToolpaths: s.currentToolpaths,
      laserPowerWatts: s.laserPowerWatts,
      scanSpeedMmS: s.scanSpeedMmS,
      pulseFrequencyKhz: s.pulseFrequencyKhz,
      focalOffsetMm: s.focalOffsetMm,
      passes: s.passes,
      activeCalibrationProfileIds: s.activeCalibrationProfileIds,
      customMaterials: s.customMaterials,
      customCalibrationProfiles: s.customCalibrationProfiles,
      operatorPPE: s.operatorPPE,
      etchBathTempC: s.etchBathTempC,
      etchConcentrationPercent: s.etchConcentrationPercent,
      etchTargetDurationSec: s.etchTargetDurationSec,
      etchFeatureWidthUm: s.etchFeatureWidthUm,
      sopWorkflowId: s.sopWorkflowId,
      sopScore: s.sopScore,
      sopCertified: s.sopCertified,
      sopViolations: s.sopViolations,
      sopAuditLog: s.sopAuditLog,
      lastProcessedJob: s.lastProcessedJob,
    };
  };

  const handleDownloadHtmlReport = () => {
    const html = generateLabReportHtml(reportSnapshot);
    const safeName = reportSnapshot.designName.replace(/[^a-zA-Z0-9_-]/g, '_');
    triggerFileDownload(html, `phanulab-report-${safeName}.html`, 'text/html;charset=utf-8');
    setNotice('Đã xuất .HTML');
  };

  const handlePrintPdfReport = () => {
    const html = generateLabReportHtml(reportSnapshot);
    const win = window.open('', '_blank', 'width=980,height=800');
    if (!win) {
      handleDownloadHtmlReport();
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
    setNotice('Đang in / lưu PDF');
  };

  const handleDownloadSessionCsv = () => {
    const csv = exportLabSessionToCsv(reportSnapshot);
    triggerFileDownload(
      csv,
      `phanulab-metrology-${reportSnapshot.material.id.toLowerCase()}.csv`,
      'text/csv;charset=utf-8'
    );
    setNotice('Đã xuất Metrology .CSV');
  };

  const handleDownloadTestGridCsv = () => {
    const ranges = getDefaultTestGridRanges(
      reportSnapshot.machineId,
      reportSnapshot.material.id,
      reportSnapshot.processMode,
      reportSnapshot.calibrationProfile
    );
    const grid = generateMaterialTestGrid({
      machineId: reportSnapshot.machineId,
      materialId: reportSnapshot.material.id,
      mode: reportSnapshot.processMode,
      rows: 5,
      cols: 5,
      xAxisParam: 'speed',
      xMin: ranges.xMin,
      xMax: ranges.xMax,
      yMinPowerWatts: ranges.yMinPowerWatts,
      yMaxPowerWatts: ranges.yMaxPowerWatts,
      fixedParamValue: ranges.defaultFreqKhz,
      cellSizeMm: 8,
      cellGapMm: 2,
      calibrationProfile: reportSnapshot.calibrationProfile,
    });
    const csv = exportTestGridResultToCsv(grid);
    triggerFileDownload(
      csv,
      `phanulab-testgrid-5x5-${reportSnapshot.material.id.toLowerCase()}.csv`,
      'text/csv;charset=utf-8'
    );
    setNotice('Đã xuất Test Grid .CSV');
  };

  const handleDownloadJsonSnapshot = () => {
    const json = serializeSessionSnapshotToJson(buildJsonSnapshot());
    triggerFileDownload(json, `phanulab-session-${Date.now()}.json`, 'application/json;charset=utf-8');
    setNotice('Đã lưu .JSON');
  };

  const handleImportJsonSnapshot = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = parseSessionSnapshotJson(text);
    if (!res.ok) {
      setNotice(`Lỗi JSON: ${res.error}`);
      return;
    }

    const snap = res.snapshot;
    const st = useLabStore.getState();
    st.setAppMode(snap.appMode);
    if (snap.activeStationId) {
      st.enterInspection(snap.activeStationId);
    }
    useLabStore.setState({
      selectedMaterial: snap.selectedMaterial,
      processMode: snap.processMode,
      currentDesignName: snap.currentDesignName,
      currentToolpaths: snap.currentToolpaths,
      laserPowerWatts: snap.laserPowerWatts,
      scanSpeedMmS: snap.scanSpeedMmS,
      pulseFrequencyKhz: snap.pulseFrequencyKhz,
      focalOffsetMm: snap.focalOffsetMm,
      passes: snap.passes,
      operatorPPE: snap.operatorPPE,
      etchBathTempC: snap.etchBathTempC,
      etchConcentrationPercent: snap.etchConcentrationPercent,
      etchTargetDurationSec: snap.etchTargetDurationSec,
      etchFeatureWidthUm: snap.etchFeatureWidthUm,
      sopWorkflowId: snap.sopWorkflowId,
      sopScore: snap.sopScore,
      sopCertified: snap.sopCertified,
      sopViolations: snap.sopViolations,
      sopAuditLog: snap.sopAuditLog,
      lastProcessedJob: snap.lastProcessedJob,
    });
    setNotice(`Đã nạp "${snap.currentDesignName}"`);
  };

  return (
    <div className="flex flex-col gap-3 text-xs">
      <div className="grid grid-cols-3 gap-2">
        <MetricTile
          label="Thời gian"
          value={reportSnapshot.energyAndCost.estimatedMachiningSeconds}
          unit="s"
        />
        <MetricTile
          label="Điện năng"
          value={reportSnapshot.energyAndCost.energyKwh}
          unit="kWh"
          valueClassName="text-emerald-300"
        />
        <MetricTile
          label="Chi phí"
          value={reportSnapshot.energyAndCost.estimatedCostVnd.toLocaleString('vi-VN')}
          unit="đ"
          valueClassName="text-amber-300"
        />
      </div>

      {/* 1. Lab Report */}
      <div className="lab-glass-subtle rounded-xl p-3 flex flex-col gap-2">
        <span className="text-[11px] font-semibold text-white flex items-center gap-1.5">
          <FileText className="w-3.5 h-3.5 text-lab-accent" /> Lab Report (PDF / HTML)
        </span>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handlePrintPdfReport}
            className="py-2 px-3 rounded-lg bg-lab-accent hover:bg-cyan-400 text-slate-950 font-semibold flex items-center justify-center gap-1.5 transition-colors"
          >
            <Printer className="w-3.5 h-3.5" /> In PDF
          </button>
          <button
            type="button"
            onClick={handleDownloadHtmlReport}
            className="py-2 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-cyan-200 font-medium flex items-center justify-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5" /> .HTML
          </button>
        </div>
      </div>

      {/* 2. CSV Export */}
      <div className="lab-glass-subtle rounded-xl p-3 flex flex-col gap-2">
        <span className="text-[11px] font-semibold text-white flex items-center gap-1.5">
          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" /> Dữ liệu .CSV
        </span>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleDownloadSessionCsv}
            className="py-2 px-3 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 font-medium flex items-center justify-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Metrology
          </button>
          <button
            type="button"
            onClick={handleDownloadTestGridCsv}
            className="py-2 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-emerald-300 font-medium flex items-center justify-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Test Grid
          </button>
        </div>
      </div>

      {/* 3. Session Snapshot JSON */}
      <div className="lab-glass-subtle rounded-xl p-3 flex flex-col gap-2">
        <span className="text-[11px] font-semibold text-white flex items-center gap-1.5">
          <FileJson className="w-3.5 h-3.5 text-violet-400" /> Session Snapshot (.JSON)
        </span>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleDownloadJsonSnapshot}
            className="py-2 px-3 rounded-lg bg-violet-500/15 hover:bg-violet-500/25 border border-violet-400/35 text-violet-200 font-medium flex items-center justify-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Lưu .JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="py-2 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-slate-200 font-medium flex items-center justify-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" /> Nạp .JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportJsonSnapshot}
            className="hidden"
          />
        </div>
      </div>

      {notice && (
        <div className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/35 text-[11px] text-emerald-200 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{notice}</span>
        </div>
      )}
    </div>
  );
};
