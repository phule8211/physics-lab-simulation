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
    setNotice('Đã xuất Lab Report HTML chuẩn in (PDF-ready).');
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
    setNotice('Đã mở cửa sổ In / Lưu PDF báo cáo thí nghiệm.');
  };

  const handleDownloadSessionCsv = () => {
    const csv = exportLabSessionToCsv(reportSnapshot);
    triggerFileDownload(csv, `phanulab-metrology-${reportSnapshot.material.id.toLowerCase()}.csv`, 'text/csv;charset=utf-8');
    setNotice('Đã xuất dữ liệu Metrology & Recipe dạng .CSV.');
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
    triggerFileDownload(csv, `phanulab-testgrid-5x5-${reportSnapshot.material.id.toLowerCase()}.csv`, 'text/csv;charset=utf-8');
    setNotice('Đã xuất toàn bộ ma trận Material Test Grid 5×5 sang .CSV (Excel/Python).');
  };

  const handleDownloadJsonSnapshot = () => {
    const json = serializeSessionSnapshotToJson(buildJsonSnapshot());
    triggerFileDownload(json, `phanulab-session-${Date.now()}.json`, 'application/json;charset=utf-8');
    setNotice('Đã lưu toàn bộ trạng thái phiên thí nghiệm (.JSON Snapshot).');
  };

  const handleImportJsonSnapshot = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = parseSessionSnapshotJson(text);
    if (!res.ok) {
      setNotice(`Lỗi nạp JSON: ${res.error}`);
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
    setNotice(`Đã nạp thành công phiên "${snap.currentDesignName}" (${snap.selectedMaterial})!`);
  };

  return (
    <div className="space-y-3 text-xs">
      {/* 1. Energy & Cost Summary Card */}
      <div className="p-3.5 rounded-xl bg-slate-950/75 border border-slate-800 space-y-1.5 font-mono text-[11px]">
        <div className="text-cyan-300 font-bold uppercase text-[10px]">
          Ước tính thời gian & chi phí điện năng
        </div>
        <div className="flex justify-between">
          <span className="text-slate-400">Thời gian gia công:</span>
          <span className="text-slate-100">{reportSnapshot.energyAndCost.estimatedMachiningSeconds} giây</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-400">Điện năng tiêu thụ:</span>
          <span className="text-emerald-300">{reportSnapshot.energyAndCost.energyKwh} kWh</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-400">Chi phí điện ước tính:</span>
          <span className="text-amber-300">
            {reportSnapshot.energyAndCost.estimatedCostVnd.toLocaleString('vi-VN')} VNĐ (~${reportSnapshot.energyAndCost.estimatedCostUsd})
          </span>
        </div>
      </div>

      {/* 2. Lab Report (PDF / HTML) */}
      <div className="p-3.5 rounded-xl bg-slate-950/75 border border-cyan-500/30 space-y-2">
        <div className="font-bold text-white flex items-center gap-1.5">
          <FileText className="w-4 h-4 text-cyan-400" />
          <span>1. Lab Report (In PDF / HTML)</span>
        </div>
        <p className="text-[11px] text-slate-400">
          Xuất báo cáo đầy đủ công thức vật lý, bảng đo Metrology, đồ thị mặt cắt/hấp thụ và nhật ký SOP.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handlePrintPdfReport}
            className="py-2 px-3 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold flex items-center justify-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" /> In / Lưu PDF
          </button>
          <button
            type="button"
            onClick={handleDownloadHtmlReport}
            className="py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-200 border border-slate-700 font-semibold flex items-center justify-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Tải .HTML
          </button>
        </div>
      </div>

      {/* 3. CSV Data Export */}
      <div className="p-3.5 rounded-xl bg-slate-950/75 border border-emerald-500/30 space-y-2">
        <div className="font-bold text-white flex items-center gap-1.5">
          <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
          <span>2. Dữ Liệu Bảng CSV (Excel / Python)</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleDownloadSessionCsv}
            className="py-2 px-3 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-200 border border-emerald-500/50 font-semibold flex items-center justify-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Metrology CSV
          </button>
          <button
            type="button"
            onClick={handleDownloadTestGridCsv}
            className="py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 font-semibold flex items-center justify-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Test Grid CSV
          </button>
        </div>
      </div>

      {/* 4. Session JSON Snapshot & Replay */}
      <div className="p-3.5 rounded-xl bg-slate-950/75 border border-violet-500/30 space-y-2">
        <div className="font-bold text-white flex items-center gap-1.5">
          <FileJson className="w-4 h-4 text-violet-400" />
          <span>3. Session Snapshot (.JSON Replay)</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleDownloadJsonSnapshot}
            className="py-2 px-3 rounded-lg bg-violet-600/25 hover:bg-violet-600/40 text-violet-200 border border-violet-500/50 font-semibold flex items-center justify-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Lưu .JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold flex items-center justify-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" /> Nạp lại .JSON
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
        <div className="p-2.5 rounded-lg bg-emerald-950/60 border border-emerald-500/40 text-[11px] text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
    </div>
  );
};
