import { BUILTIN_CALIBRATION_PROFILES, isLaserMachineId } from '../data/calibrationProfiles';
import { MaterialItem, MaterialType, resolveMaterialItem } from '../data/materialsConfig';
import { STATIONS } from '../data/labConfig';
import type { Point2D } from '../data/vectorDesigns';
import type {
  LabWorkspaceMode,
  MachineCalibrationProfile,
  MachineId,
  OperatorPPE,
  ProcessedJobInfo,
  ProcessMode,
} from '../types/lab';
import type { EtchSimulationResult } from './chemistryEngine';
import type { LaserPhysicsResult } from './laserPhysicsEngine';
import { CaliperMeasurement, CrossSectionMetrics } from './metrologyMath';
import type { FaultId, SopAuditEntry, SopViolation, SopWorkflowId } from './sopEngine';
import type { MaterialTestGridResult } from './testGridGenerator';

export interface LabReportEnergyCost {
  estimatedMachiningSeconds: number;
  auxOverheadWatts: number;
  totalPowerWatts: number;
  energyKwh: number;
  estimatedCostVnd: number;
  estimatedCostUsd: number;
}

export interface LabReportSnapshot {
  generatedAtIso: string;
  appMode: LabWorkspaceMode;
  machineId: MachineId;
  machineName: string;
  wavelength: string;
  calibrationProfile: MachineCalibrationProfile;
  material: MaterialItem;
  designName: string;
  processMode: ProcessMode;
  laserParams: {
    powerWatts: number;
    speedMmS: number;
    frequencyKhz: number;
    focalOffsetMm: number;
    passes: number;
  };
  physics: LaserPhysicsResult;
  crossSection: CrossSectionMetrics;
  caliperMeasurements: CaliperMeasurement[];
  wetEtchSummary?: {
    solutionLabel: string;
    bathTempC: number;
    concentrationPercent: number;
    immersionSec: number;
    kinetics: EtchSimulationResult;
  };
  sopSummary: {
    workflowId: SopWorkflowId;
    score: number;
    certified: boolean;
    activeFaults: FaultId[];
    violations: SopViolation[];
    auditLog: SopAuditEntry[];
  };
  energyAndCost: LabReportEnergyCost;
  lastProcessedJob: ProcessedJobInfo | null;
}

export interface SessionJsonSnapshot {
  schemaVersion: 'phanulab-session-v1';
  exportedAtIso: string;
  appMode: LabWorkspaceMode;
  activeStationId: MachineId | null;
  selectedMaterial: MaterialType;
  processMode: ProcessMode;
  currentDesignName: string;
  currentToolpaths: Point2D[][];
  laserPowerWatts: number;
  scanSpeedMmS: number;
  pulseFrequencyKhz: number;
  focalOffsetMm: number;
  passes: number;
  activeCalibrationProfileIds: Record<string, string>;
  customMaterials: MaterialItem[];
  customCalibrationProfiles: MachineCalibrationProfile[];
  operatorPPE: OperatorPPE;
  etchBathTempC: number;
  etchConcentrationPercent: number;
  etchTargetDurationSec: number;
  etchFeatureWidthUm: number;
  sopWorkflowId: SopWorkflowId;
  sopScore: number;
  sopCertified: boolean;
  sopViolations: SopViolation[];
  sopAuditLog: SopAuditEntry[];
  lastProcessedJob: ProcessedJobInfo | null;
}

export function estimateEnergyAndCost(
  laserPowerWatts: number,
  toolpaths: Point2D[][],
  scanSpeedMmS: number,
  passes = 1
): LabReportEnergyCost {
  let totalPathMm = 0;
  for (const stroke of toolpaths) {
    for (let i = 1; i < stroke.length; i++) {
      // Toolpath canvas units are normalized (~100 mm per 1.0 unit)
      const dx = (stroke[i][0] - stroke[i - 1][0]) * 100;
      const dy = (stroke[i][1] - stroke[i - 1][1]) * 100;
      totalPathMm += Math.hypot(dx, dy);
    }
  }
  const safePathMm = Math.max(40, totalPathMm);
  const safeSpeed = Math.max(1, scanSpeedMmS);
  const estimatedMachiningSeconds = Number(((safePathMm * Math.max(1, passes)) / safeSpeed + 3.5).toFixed(1));

  // Include Chiller + Exhaust + Control electronics (~450W aux load) + Laser electrical draw (~1.8x optical)
  const auxOverheadWatts = 450;
  const totalPowerWatts = Number((laserPowerWatts * 1.8 + auxOverheadWatts).toFixed(1));
  const energyKwh = Number(((totalPowerWatts * estimatedMachiningSeconds) / 3_600_000).toFixed(5));
  const estimatedCostVnd = Math.round(energyKwh * 2800);
  const estimatedCostUsd = Number((energyKwh * 0.12).toFixed(5));

  return {
    estimatedMachiningSeconds,
    auxOverheadWatts,
    totalPowerWatts,
    energyKwh,
    estimatedCostVnd,
    estimatedCostUsd,
  };
}

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildAbsorptionSvgMarkup(mat: MaterialItem): string {
  const pts: { wl: number; abs: number; label: string }[] = [
    { wl: 355, abs: mat.physics.absorptionByWavelength.nm355, label: '355nm' },
    { wl: 532, abs: mat.physics.absorptionByWavelength.nm532, label: '532nm' },
    { wl: 1064, abs: mat.physics.absorptionByWavelength.nm1064, label: '1064nm' },
    { wl: 10600, abs: mat.physics.absorptionByWavelength.nm10600, label: '10.6um' },
  ];
  const minLog = Math.log10(355);
  const maxLog = Math.log10(10600);
  const w = 320;
  const h = 130;
  const padL = 32;
  const padR = 16;
  const padT = 16;
  const padB = 26;

  const coords = pts.map((p) => {
    const x = padL + ((Math.log10(p.wl) - minLog) / (maxLog - minLog)) * (w - padL - padR);
    const y = padT + (1 - Math.max(0, Math.min(1, p.abs))) * (h - padT - padB);
    return { ...p, x, y };
  });

  const poly = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');

  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="130" style="border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;">
    <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${h - padB}" stroke="#94a3b8" stroke-width="1"/>
    <line x1="${padL}" y1="${h - padB}" x2="${w - padR}" y2="${h - padB}" stroke="#94a3b8" stroke-width="1"/>
    <polyline fill="none" stroke="#0284c7" stroke-width="2.2" points="${poly}" />
    ${coords
      .map(
        (c) => `
      <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="3.5" fill="#0f172a" />
      <text x="${c.x.toFixed(1)}" y="${(h - 8).toFixed(1)}" font-size="9" text-anchor="middle" fill="#475569">${c.label}</text>
      <text x="${c.x.toFixed(1)}" y="${Math.max(10, c.y - 6).toFixed(1)}" font-size="8.5" text-anchor="middle" fill="#0369a1">${(c.abs * 100).toFixed(0)}%</text>
    `
      )
      .join('')}
  </svg>`;
}

function buildCrossSectionSvgMarkup(cs: CrossSectionMetrics): string {
  const w = 320;
  const h = 130;
  const cx = w / 2;
  const plateTop = 26;
  const plateH = 74;
  const plateBot = plateTop + plateH;
  const depthRatio = Math.min(1, cs.depthUm / Math.max(1, cs.plateThicknessUm));
  const grooveBot = plateTop + depthRatio * plateH;

  const scale = Math.min(55 / Math.max(20, cs.topWidthUm), 0.5);
  const topHalf = Math.max(8, (cs.topWidthUm * scale) / 2);
  const botHalf = Math.max(4, (cs.bottomWidthUm * scale) / 2);
  const hazExtra = Math.min(40, cs.hazWidthUm * scale * 0.6);

  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="130" style="border:1px solid #cbd5e1;border-radius:8px;background:#f8fafc;">
    <rect x="28" y="${plateTop}" width="${w - 56}" height="${plateH}" fill="#cbd5e1" stroke="#64748b" />
    ${
      cs.hazWidthUm > 0
        ? `<polygon points="${cx - topHalf - hazExtra},${plateTop} ${cx + topHalf + hazExtra},${plateTop} ${cx + botHalf + hazExtra},${Math.min(plateBot, grooveBot + 6)} ${cx - botHalf - hazExtra},${Math.min(plateBot, grooveBot + 6)}" fill="#f59e0b" fill-opacity="0.32" />`
        : ''
    }
    <polygon points="${cx - topHalf},${plateTop} ${cx + topHalf},${plateTop} ${cx + botHalf},${grooveBot} ${cx - botHalf},${grooveBot}" fill="#0f172a" />
    <text x="32" y="${h - 8}" font-size="9.5" fill="#334155">Kerf: ${cs.topWidthUm.toFixed(1)}µm | Taper: ${cs.taperAngleDeg}° | Depth: ${(cs.depthUm / 1000).toFixed(2)}mm | Ra: ${cs.roughnessRaUm}µm</text>
  </svg>`;
}

/**
 * Generates a print-ready HTML/PDF Laboratory Report with vector cross-section & absorption diagrams,
 * material recipe, metrology measurements, energy estimate, and SOP audit history.
 */
export function generateLabReportHtml(snapshot: LabReportSnapshot): string {
  const mat = snapshot.material;
  const cs = snapshot.crossSection;
  const phy = snapshot.physics;

  const caliperRows =
    snapshot.caliperMeasurements.length > 0
      ? snapshot.caliperMeasurements
          .map(
            (m, i) => `
          <tr>
            <td>${i + 1}</td>
            <td>${escapeHtml(m.label)}</td>
            <td>${m.magnification}×</td>
            <td>${m.distanceUm.toFixed(2)} µm (${m.distanceMm.toFixed(4)} mm)</td>
            <td>Δx=${m.dxUm}µm, Δy=${m.dyUm}µm (${m.angleDeg}°)</td>
          </tr>`
          )
          .join('')
      : `<tr><td colspan="5" style="text-align:center;color:#64748b;">Chưa có phép đo thước kẹp thủ công — chỉ số mô phỏng tự động được ghi nhận ở bảng Metrology.</td></tr>`;

  const sopRows =
    snapshot.sopSummary.auditLog.length > 0
      ? snapshot.sopSummary.auditLog
          .slice(0, 12)
          .map(
            (e) => `
          <tr>
            <td>${escapeHtml(e.kind)}</td>
            <td>${escapeHtml(e.message)}</td>
            <td style="text-align:right;font-weight:bold;">${e.scoreAfter}/100</td>
          </tr>`
          )
          .join('')
      : `<tr><td colspan="3" style="text-align:center;color:#64748b;">Chưa có nhật ký sát hạch SOP trong phiên này.</td></tr>`;

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>Phanulab Lab Report - ${escapeHtml(snapshot.designName)}</title>
  <style>
    body { font-family: "Segoe UI", Roboto, Arial, sans-serif; color: #0f172a; margin: 24px auto; max-width: 920px; line-height: 1.45; font-size: 12.5px; }
    h1 { font-size: 20px; margin: 0 0 4px 0; color: #0c4a6e; }
    h2 { font-size: 13.5px; text-transform: uppercase; letter-spacing: 0.04em; color: #0369a1; border-bottom: 1.5px solid #cbd5e1; padding-bottom: 4px; margin-top: 18px; }
    .meta { color: #475569; font-size: 11.5px; margin-bottom: 12px; }
    .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; background: #ffffff; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 11.5px; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 8px; text-align: left; }
    th { background: #f1f5f9; color: #1e293b; font-weight: 600; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; font-weight: 700; font-size: 11px; border: 1px solid #94a3b8; }
    .pass { background: #dcfce7; color: #166534; border-color: #86efac; }
    .warn { background: #fef3c7; color: #92400e; border-color: #fcd34d; }
    @media print { body { margin: 10mm; } }
  </style>
</head>
<body>
  <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0284c7;padding-bottom:10px;">
    <div>
      <h1>PHANULAB — BÁO CÁO THỰC NGHIỆM & KIỂM ĐỊNH METROLOGY</h1>
      <div class="meta">Phanu Corp. Virtual Photonics & Semiconductor Laboratory · Xuất lúc ${escapeHtml(snapshot.generatedAtIso)} · Chế độ: <strong>${escapeHtml(snapshot.appMode)}</strong></div>
    </div>
    <div>
      <span class="badge ${phy.isCutThrough || snapshot.processMode !== 'CUT' ? 'pass' : 'warn'}">
        ${snapshot.processMode === 'CUT' ? (phy.isCutThrough ? 'QC PASSED (CUT THROUGH)' : 'INCOMPLETE CUT') : 'SURFACE ENGRAVE OK'}
      </span>
    </div>
  </div>

  <h2>1. Cấu Hình Máy, Hồ Sơ Hiệu Chuẩn & Vật Liệu</h2>
  <div class="grid2">
    <div class="card">
      <div><strong>Thiết bị:</strong> ${escapeHtml(snapshot.machineName)} (${escapeHtml(snapshot.wavelength)})</div>
      <div><strong>Hồ sơ máy:</strong> ${escapeHtml(snapshot.calibrationProfile.name)} (η = ${(snapshot.calibrationProfile.powerEfficiencyFactor * 100).toFixed(0)}%, M² = ${snapshot.calibrationProfile.mSquared}, f = ${snapshot.calibrationProfile.focalLengthMm} mm)</div>
      <div><strong>Mẫu thiết kế:</strong> ${escapeHtml(snapshot.designName)}</div>
      <div><strong>Thông số Recipe:</strong> P = ${snapshot.laserParams.powerWatts} W | v = ${snapshot.laserParams.speedMmS} mm/s | f = ${snapshot.laserParams.frequencyKhz} kHz | Δz = ${snapshot.laserParams.focalOffsetMm} mm | Passes = ${snapshot.laserParams.passes}</div>
    </div>
    <div class="card">
      <div><strong>Vật liệu:</strong> ${escapeHtml(mat.name)} (${escapeHtml(mat.category)})</div>
      <div><strong>Bề dày phôi:</strong> ${mat.physics.plateThicknessMm} mm · Mật độ ρ = ${mat.physics.densityKgM3} kg/m³</div>
      <div><strong>Nhiệt dung c_p:</strong> ${mat.physics.heatCapacityCp} J/(kg·K) · Dẫn nhiệt k = ${mat.physics.thermalConductivityWPerMK} W/(m·K)</div>
      <div><strong>Ngưỡng bốc bay F_th:</strong> ${mat.physics.ablationThresholdFthJPerCm2} J/cm² · Fluence hấp thụ: ${phy.absorbedFluenceJPerCm2.toFixed(2)} J/cm²</div>
    </div>
  </div>

  <h2>2. Kết Quả Đo Lường Metrology & Mặt Cắt Ngang</h2>
  <div class="grid2">
    <div class="card">
      <table>
        <tr><th>Thông số định lượng</th><th>Giá trị</th></tr>
        <tr><td>Độ sâu cắt / khắc thực</td><td>${(cs.depthUm / 1000).toFixed(3)} mm / ${mat.physics.plateThicknessMm} mm (${phy.cutThroughPercentage}%)</td></tr>
        <tr><td>Bề rộng rãnh Kerf (Đỉnh / Đáy)</td><td>${cs.topWidthUm.toFixed(1)} µm / ${cs.bottomWidthUm.toFixed(1)} µm</td></tr>
        <tr><td>Góc nghiêng thành rãnh (Taper Angle)</td><td>${cs.taperAngleDeg}°</td></tr>
        <tr><td>Vùng ảnh hưởng nhiệt (HAZ Width)</td><td>${cs.hazWidthUm.toFixed(1)} µm (${escapeHtml(phy.edgeStatus)})</td></tr>
        <tr><td>Độ nhám bề mặt ước tính (R_a)</td><td>${cs.roughnessRaUm.toFixed(2)} µm</td></tr>
        <tr><td>Đường kính chùm hội tụ w(z)</td><td>${phy.spotDiameterMm.toFixed(4)} mm (${(phy.spotDiameterMm * 1000).toFixed(1)} µm)</td></tr>
      </table>
    </div>
    <div class="card">
      <div style="font-weight:600;margin-bottom:4px;">Mặt cắt ngang (Cross-Section Profile)</div>
      ${buildCrossSectionSvgMarkup(cs)}
      <div style="font-weight:600;margin:8px 0 4px 0;">Đường cong hấp thụ A(λ)</div>
      ${buildAbsorptionSvgMarkup(mat)}
    </div>
  </div>

  <h2>3. Phép Đo Thước Kẹp Quang Học (Caliper Measurements)</h2>
  <table>
    <thead><tr><th>#</th><th>Nhãn đo</th><th>Độ phóng đại</th><th>Khoảng cách thực</th><th>Thành phần & Góc</th></tr></thead>
    <tbody>${caliperRows}</tbody>
  </table>

  <h2>4. Ước Tính Thời Gian & Chi Phí Điện Năng</h2>
  <div class="card">
    <strong>Thời gian gia công ước tính:</strong> ${snapshot.energyAndCost.estimatedMachiningSeconds} giây ·
    <strong>Tổng công suất (kèm Chiller & Hút khói):</strong> ${snapshot.energyAndCost.totalPowerWatts} W ·
    <strong>Điện năng tiêu thụ:</strong> ${snapshot.energyAndCost.energyKwh} kWh ·
    <strong>Chi phí điện ước tính:</strong> ${snapshot.energyAndCost.estimatedCostVnd.toLocaleString('vi-VN')} VNĐ (~$${snapshot.energyAndCost.estimatedCostUsd})
  </div>

  <h2>5. Sát Hạch SOP & Nhật Ký An Toàn (${snapshot.sopSummary.score}/100 điểm)</h2>
  <table>
    <thead><tr><th>Loại sự kiện</th><th>Nội dung thao tác / Vi phạm</th><th>Điểm SOP</th></tr></thead>
    <tbody>${sopRows}</tbody>
  </table>
</body>
</html>`;
}

export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Exports a single laboratory session + metrology inspection summary to RFC-4180 UTF-8 CSV (with BOM for Excel).
 */
export function exportLabSessionToCsv(snapshot: LabReportSnapshot): string {
  const headers = [
    'timestamp_iso',
    'app_mode',
    'machine_id',
    'calibration_profile',
    'material_id',
    'material_name',
    'design_name',
    'process_mode',
    'power_w',
    'speed_mm_s',
    'frequency_khz',
    'focal_offset_mm',
    'passes',
    'absorbed_fluence_j_cm2',
    'ablation_threshold_fth_j_cm2',
    'spot_diameter_mm',
    'kerf_width_um',
    'actual_depth_mm',
    'plate_thickness_mm',
    'cut_through_pct',
    'taper_angle_deg',
    'haz_width_um',
    'roughness_ra_um',
    'edge_status',
    'estimated_seconds',
    'energy_kwh',
    'sop_workflow',
    'sop_score',
    'sop_certified',
  ];

  const row = [
    snapshot.generatedAtIso,
    snapshot.appMode,
    snapshot.machineId,
    snapshot.calibrationProfile.name,
    snapshot.material.id,
    snapshot.material.name,
    snapshot.designName,
    snapshot.processMode,
    snapshot.laserParams.powerWatts,
    snapshot.laserParams.speedMmS,
    snapshot.laserParams.frequencyKhz,
    snapshot.laserParams.focalOffsetMm,
    snapshot.laserParams.passes,
    snapshot.physics.absorbedFluenceJPerCm2,
    snapshot.physics.ablationThresholdFthJPerCm2,
    snapshot.physics.spotDiameterMm,
    snapshot.crossSection.topWidthUm,
    (snapshot.crossSection.depthUm / 1000).toFixed(3),
    snapshot.material.physics.plateThicknessMm,
    snapshot.physics.cutThroughPercentage,
    snapshot.crossSection.taperAngleDeg,
    snapshot.crossSection.hazWidthUm,
    snapshot.crossSection.roughnessRaUm,
    snapshot.physics.edgeStatus,
    snapshot.energyAndCost.estimatedMachiningSeconds,
    snapshot.energyAndCost.energyKwh,
    snapshot.sopSummary.workflowId,
    snapshot.sopSummary.score,
    snapshot.sopSummary.certified,
  ];

  const lines = [
    headers.map(escapeCsvCell).join(','),
    row.map(escapeCsvCell).join(','),
  ];

  if (snapshot.caliperMeasurements.length > 0) {
    lines.push('');
    lines.push('caliper_id,label,magnification,distance_um,distance_mm,dx_um,dy_um,angle_deg');
    for (const m of snapshot.caliperMeasurements) {
      lines.push(
        [
          m.id,
          m.label,
          `${m.magnification}x`,
          m.distanceUm,
          m.distanceMm,
          m.dxUm,
          m.dyUm,
          m.angleDeg,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
  }

  return '\uFEFF' + lines.join('\r\n');
}

/**
 * Exports a complete Material Test Grid matrix (all N x M cells) to UTF-8 CSV for Excel / Python plotting.
 */
export function exportTestGridResultToCsv(grid: MaterialTestGridResult): string {
  const headers = [
    'row',
    'col',
    'machine_id',
    'material_id',
    'mode',
    'power_w',
    'speed_mm_s',
    'frequency_khz',
    'focal_offset_mm',
    'passes',
    'fluence_j_cm2',
    'absorbed_fluence_j_cm2',
    'fth_j_cm2',
    'spot_diameter_mm',
    'kerf_width_mm',
    'actual_depth_mm',
    'target_thickness_mm',
    'cut_through_pct',
    'is_cut_through',
    'haz_width_um',
    'roughness_ra_um',
    'contrast_cm',
    'thermal_risk_score',
    'edge_status',
    'quality_score',
    'is_sweet_spot',
  ];

  const rows = grid.cells.map((cell) =>
    [
      cell.row + 1,
      cell.col + 1,
      grid.config.machineId,
      grid.config.materialId,
      grid.config.mode,
      cell.powerWatts,
      cell.speedMmS,
      cell.frequencyKhz,
      cell.focalOffsetMm,
      cell.passes,
      cell.physics.fluenceJPerCm2,
      cell.physics.absorbedFluenceJPerCm2,
      cell.physics.ablationThresholdFthJPerCm2,
      cell.physics.spotDiameterMm,
      cell.kerfWidthMm,
      cell.actualDepthMm,
      cell.targetThicknessMm,
      cell.cutThroughPercentage,
      cell.isCutThrough,
      cell.hazWidthUm,
      cell.physics.surfaceRoughnessRaUm,
      cell.physics.contrastRatioCm,
      cell.thermalRiskScore,
      cell.edgeStatus,
      cell.qualityScore,
      cell.isSweetSpot,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  return '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
}

export function serializeSessionSnapshotToJson(snapshot: SessionJsonSnapshot): string {
  return JSON.stringify(snapshot, null, 2);
}

/**
 * Validates & parses an exported Session JSON Snapshot string before restoring store state.
 */
export function parseSessionSnapshotJson(
  jsonText: string
): { ok: true; snapshot: SessionJsonSnapshot } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(jsonText) as Partial<SessionJsonSnapshot> | null;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'File JSON không phải đối tượng hợp lệ.' };
    }
    if (parsed.schemaVersion !== 'phanulab-session-v1') {
      return {
        ok: false,
        error: `Sai schemaVersion ("${String(parsed.schemaVersion)}"), yêu cầu "phanulab-session-v1".`,
      };
    }
    if (
      typeof parsed.laserPowerWatts !== 'number' ||
      typeof parsed.scanSpeedMmS !== 'number' ||
      typeof parsed.pulseFrequencyKhz !== 'number' ||
      !Array.isArray(parsed.currentToolpaths)
    ) {
      return { ok: false, error: 'Thiếu trường thông số laser hoặc đường toolpath trong snapshot.' };
    }
    return { ok: true, snapshot: parsed as SessionJsonSnapshot };
  } catch (err) {
    return {
      ok: false,
      error: `Lỗi đọc JSON: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export function buildCalibrationFallbackForReport(
  machineId: MachineId,
  customProfiles: MachineCalibrationProfile[],
  activeIds: Record<string, string>
): MachineCalibrationProfile {
  const laserId = isLaserMachineId(machineId) ? machineId : 'CO2_LASER';
  const activeId = activeIds[laserId];
  return (
    [...BUILTIN_CALIBRATION_PROFILES, ...customProfiles].find(
      (p) => p.id === activeId && p.machineId === laserId
    ) ||
    BUILTIN_CALIBRATION_PROFILES.find((p) => p.machineId === laserId) ||
    BUILTIN_CALIBRATION_PROFILES[0]
  );
}

export function getStationDisplayInfo(machineId: MachineId): { name: string; wavelength: string } {
  const st = STATIONS[machineId];
  return {
    name: st?.name || machineId,
    wavelength: st?.wavelength || '10.6 µm',
  };
}

export function resolveReportMaterial(
  materialId: MaterialType,
  customMaterials: MaterialItem[]
): MaterialItem {
  return resolveMaterialItem(materialId, customMaterials);
}
