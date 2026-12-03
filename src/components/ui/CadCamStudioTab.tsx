import React, { useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  Layers,
  Upload,
} from 'lucide-react';
import { useLabStore } from '../../store/useLabStore';
import { resolveMaterialItem } from '../../data/materialsConfig';
import { resolveCalibrationProfile } from '../../data/calibrationProfiles';
import { simulateLaserPhysics } from '../../utils/laserPhysicsEngine';
import {
  type CadLayerOperation,
  type CadOriginMode,
  type VectorToolpath,
  cadToNormalizedPoint2D,
  normalizedPoint2DToCad,
  parseDxfToVectorToolpath,
  parseSvgToVectorToolpath,
  transformCadToolpath,
  updateCadLayerOperation,
} from '../../utils/cadParser';
import { parseCadDocumentAsync } from '../../utils/simulationWorkerClient';
import {
  type GcodeFirmware,
  exportRecipeToCsv,
  exportRecipeToJson,
  exportToGcode,
  validateGcodeSyntax,
} from '../../utils/camExporter';

const SAMPLE_SVG_BRACKET = `<svg xmlns="http://www.w3.org/2000/svg" width="80mm" height="60mm" viewBox="0 0 80 60">
  <g id="CUT_OUTER" stroke="#ff0000">
    <rect x="5" y="5" width="70" height="50" rx="5" ry="5" />
    <circle cx="15" cy="15" r="3" />
    <circle cx="65" cy="15" r="3" />
    <circle cx="15" cy="45" r="3" />
    <circle cx="65" cy="45" r="3" />
  </g>
  <g id="ENGRAVE_MARK" stroke="#0000ff">
    <path d="M 28 24 L 52 24 M 28 36 L 52 36" />
    <circle cx="40" cy="30" r="10" />
  </g>
</svg>`;

const SAMPLE_DXF_GEAR_PLATE = `0
SECTION
2
HEADER
9
$INSUNITS
70
4
0
ENDSEC
0
SECTION
2
TABLES
0
TABLE
2
LAYER
0
LAYER
2
CUT_FRAME
62
1
0
LAYER
2
ENGRAVE_LOGO
62
5
0
ENDTAB
0
ENDSEC
0
SECTION
2
ENTITIES
0
LWPOLYLINE
8
CUT_FRAME
70
1
10
0
20
0
10
60
20
0
10
60
20
40
10
0
20
40
0
CIRCLE
8
CUT_FRAME
10
12
20
20
40
5
0
CIRCLE
8
CUT_FRAME
10
48
20
20
40
5
0
ARC
8
ENGRAVE_LOGO
10
30
20
20
40
10
50
0
51
180
0
LINE
8
ENGRAVE_LOGO
10
20
20
14
11
40
21
14
0
ENDSEC
0
EOF`;

function triggerTextDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

interface CadCamStudioTabProps {
  onLoadedToMachine: () => void;
}

export const CadCamStudioTab: React.FC<CadCamStudioTabProps> = ({ onLoadedToMachine }) => {
  const {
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
    currentToolpaths,
    currentDesignName,
    setCustomToolpaths,
  } = useLabStore(
    useShallow((s) => ({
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
      currentToolpaths: s.currentToolpaths,
      currentDesignName: s.currentDesignName,
      setCustomToolpaths: s.setCustomToolpaths,
    }))
  );

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [rawCadDoc, setRawCadDoc] = useState<VectorToolpath>(() =>
    normalizedPoint2DToCad(
      currentToolpaths,
      currentDesignName,
      processMode === 'CUT' || processMode === 'through-cut' ? 'CUT' : 'ENGRAVE'
    )
  );
  const [originMode, setOriginMode] = useState<CadOriginMode>('CENTER');
  const [scalePercent, setScalePercent] = useState<number>(100);
  const [showRapidMoves, setShowRapidMoves] = useState<boolean>(true);
  const [firmware, setFirmware] = useState<GcodeFirmware>('GRBL');
  const [useM4, setUseM4] = useState<boolean>(true);
  const [zStepDownMm, setZStepDownMm] = useState<number>(0.5);
  const [showGcodePreview, setShowGcodePreview] = useState<boolean>(false);
  const [isParsingCad, setIsParsingCad] = useState<boolean>(false);

  const motionOpts = useMemo(
    () => ({
      cuttingSpeedMmS: scanSpeedMmS,
      rapidSpeedMmS: 180,
      accelerationMmS2: activeStationId === 'CO2_LASER' || !activeStationId ? 1800 : 8000,
    }),
    [scanSpeedMmS, activeStationId]
  );

  const processedDoc = useMemo(
    () =>
      transformCadToolpath(rawCadDoc, {
        scaleFactor: scalePercent / 100,
        originMode,
        motion: motionOpts,
      }),
    [rawCadDoc, scalePercent, originMode, motionOpts]
  );

  const machineId = activeStationId || 'CO2_LASER';
  const matConfig = useMemo(
    () => resolveMaterialItem(selectedMaterial, customMaterials),
    [selectedMaterial, customMaterials]
  );
  const calProfile = useMemo(
    () => resolveCalibrationProfile(machineId, activeCalibrationProfileIds, customCalibrationProfiles),
    [machineId, activeCalibrationProfileIds, customCalibrationProfiles]
  );

  const liveSim = useMemo(
    () =>
      simulateLaserPhysics(
        laserPowerWatts,
        scanSpeedMmS,
        pulseFrequencyKhz,
        machineId,
        selectedMaterial,
        processMode,
        { focalOffsetMm, passes, calibrationProfile: calProfile, customMaterials }
      ),
    [
      laserPowerWatts,
      scanSpeedMmS,
      pulseFrequencyKhz,
      machineId,
      selectedMaterial,
      processMode,
      focalOffsetMm,
      passes,
      calProfile,
      customMaterials,
    ]
  );

  const generatedGcode = useMemo(
    () =>
      exportToGcode(processedDoc, {
        firmware,
        dynamicPowerM4: useM4,
        powerWatts: liveSim.effectivePowerWatts,
        nominalPowerWatts: calProfile.nominalPowerWatts,
        speedMmS: scanSpeedMmS,
        frequencyKhz: pulseFrequencyKhz,
        passes,
        zStepDownMm,
        airAssistM8: machineId === 'CO2_LASER',
      }),
    [
      processedDoc,
      firmware,
      useM4,
      liveSim.effectivePowerWatts,
      calProfile.nominalPowerWatts,
      scanSpeedMmS,
      pulseFrequencyKhz,
      passes,
      zStepDownMm,
      machineId,
    ]
  );

  const gcodeCheck = useMemo(() => validateGcodeSyntax(generatedGcode), [generatedGcode]);

  const loadRawFileContent = (content: string, fileName: string) => {
    const lower = fileName.toLowerCase();
    const parsed = lower.endsWith('.dxf')
      ? parseDxfToVectorToolpath(content, fileName, { motion: motionOpts })
      : parseSvgToVectorToolpath(content, fileName, { motion: motionOpts });
    setRawCadDoc(parsed);
    setScalePercent(100);
  };

  const handleFiles = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    const text = await file.text();
    const lower = file.name.toLowerCase();
    // Offload large CAD documents (> 5,000 segments / > 60 KB) to the simulation Web Worker
    if (text.length > 60_000) {
      setIsParsingCad(true);
      try {
        const res = await parseCadDocumentAsync({
          format: lower.endsWith('.dxf') ? 'DXF' : 'SVG',
          content: text,
          fileName: file.name,
          motion: motionOpts,
        });
        setRawCadDoc(res.data);
        setScalePercent(100);
        return;
      } finally {
        setIsParsingCad(false);
      }
    }
    loadRawFileContent(text, file.name);
  };

  const handleToggleLayerVisibility = (layerName: string) => {
    setRawCadDoc((prev) => ({
      ...prev,
      layers: prev.layers.map((l) => (l.name === layerName ? { ...l, visible: !l.visible } : l)),
    }));
  };

  const handleLayerOpChange = (layerName: string, op: CadLayerOperation) => {
    setRawCadDoc((prev) => updateCadLayerOperation(prev, layerName, op, motionOpts));
  };

  const handleApplyTo3DMachine = () => {
    const normalized = cadToNormalizedPoint2D(processedDoc, 100);
    if (normalized.length === 0) return;
    setCustomToolpaths(
      normalized,
      `${processedDoc.fileName} (${processedDoc.bboxMm.widthMm.toFixed(1)}×${processedDoc.bboxMm.heightMm.toFixed(1)}mm)`
    );
    onLoadedToMachine();
  };

  const recipeContext = {
    doc: processedDoc,
    machineId,
    calibrationProfile: calProfile,
    materialId: selectedMaterial,
    materialName: matConfig.name,
    processMode,
    powerWatts: laserPowerWatts,
    speedMmS: scanSpeedMmS,
    frequencyKhz: pulseFrequencyKhz,
    passes,
    focalOffsetMm,
    zStepDownMm,
    physics: liveSim,
  };

  // SVG Toolpath preview geometry computation (Cutting + Rapid travel moves)
  const previewGeometry = useMemo(() => {
    const svgW = 460;
    const svgH = 260;
    const pad = 22;
    const bb = processedDoc.bboxMm;
    const spanX = Math.max(10, bb.widthMm);
    const spanY = Math.max(10, bb.heightMm);
    // Include (0,0) origin so rapid entry line from (0,0) is always visible
    const minX = Math.min(0, bb.minX) - spanX * 0.08;
    const maxX = Math.max(0, bb.maxX) + spanX * 0.08;
    const minY = Math.min(0, bb.minY) - spanY * 0.08;
    const maxY = Math.max(0, bb.maxY) + spanY * 0.08;

    const worldW = Math.max(1, maxX - minX);
    const worldH = Math.max(1, maxY - minY);
    const scale = Math.min((svgW - pad * 2) / worldW, (svgH - pad * 2) / worldH);
    const offsetX = (svgW - worldW * scale) / 2;
    const offsetY = (svgH - worldH * scale) / 2;

    const toSvg = (x: number, y: number): [number, number] => [
      offsetX + (x - minX) * scale,
      svgH - offsetY - (y - minY) * scale,
    ];

    const layerMap = new Map(processedDoc.layers.map((l) => [l.name, l]));
    const cuttingPaths: { d: string; color: string; id: string }[] = [];
    const rapidSegments: { x1: number; y1: number; x2: number; y2: number }[] = [];

    let curPt: [number, number] = [0, 0];
    for (const poly of processedDoc.polylines) {
      const layer = layerMap.get(poly.layer);
      if (layer && !layer.visible) continue;
      if (poly.pointsMm.length < 2) continue;

      const start = poly.pointsMm[0];
      const [rx1, ry1] = toSvg(curPt[0], curPt[1]);
      const [rx2, ry2] = toSvg(start[0], start[1]);
      rapidSegments.push({ x1: rx1, y1: ry1, x2: rx2, y2: ry2 });

      const d = poly.pointsMm
        .map(([px, py], i) => {
          const [sx, sy] = toSvg(px, py);
          return `${i === 0 ? 'M' : 'L'} ${sx.toFixed(1)} ${sy.toFixed(1)}`;
        })
        .join(' ');

      const op = layer?.operation ?? poly.operation;
      const color = op === 'ENGRAVE' ? '#06b6d4' : op === 'SCORE' ? '#a855f7' : '#f59e0b';
      cuttingPaths.push({ d, color, id: poly.id });
      curPt = poly.pointsMm[poly.pointsMm.length - 1];
    }

    const originPt = toSvg(0, 0);
    return { svgW, svgH, cuttingPaths, rapidSegments, originPt };
  }, [processedDoc]);

  return (
    <div data-testid="cad-cam-studio-tab" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* LEFT: Drag & Drop + Toolpath Visualizer (G0 vs G1) */}
      <div className="lg:col-span-7 flex flex-col gap-3">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          className={`p-3 rounded-2xl border-2 border-dashed transition-all flex flex-wrap items-center justify-between gap-2 ${
            isDragging
              ? 'border-cyan-400 bg-cyan-500/15'
              : 'border-slate-700 bg-slate-950/70 hover:border-slate-600'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".svg,.dxf,image/svg+xml"
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <div className="flex items-center gap-2.5 text-xs">
            <div className="p-2 rounded-xl bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
              <Upload className="w-4 h-4" />
            </div>
            <div>
              <div className="font-bold text-white">Kéo-thả hoặc chọn file `.SVG` / `.DXF`</div>
              <div className="text-[11px] text-slate-400 font-mono">
                {isParsingCad ? (
                  <span className="text-cyan-300 animate-pulse">Đang giải mã CAD trong Web Worker...</span>
                ) : (
                  <>
                    Đang mở: <b className="text-cyan-300">{processedDoc.fileName}</b> ({processedDoc.sourceFormat})
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-2.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold"
            >
              Chọn tệp...
            </button>
            <button
              onClick={() => loadRawFileContent(SAMPLE_SVG_BRACKET, 'bracket_80x60mm.svg')}
              className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 font-mono"
            >
              Mẫu SVG
            </button>
            <button
              onClick={() => loadRawFileContent(SAMPLE_DXF_GEAR_PLATE, 'plate_60x40mm.dxf')}
              className="px-2 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 font-mono"
            >
              Mẫu DXF
            </button>
          </div>
        </div>

        {/* Warnings if any */}
        {processedDoc.warnings.length > 0 && (
          <div className="p-2 rounded-xl bg-amber-950/40 border border-amber-500/50 text-xs text-amber-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 flex-shrink-0" />
            <span>{processedDoc.warnings.join(' ')}</span>
          </div>
        )}

        {/* Toolpath SVG Preview Canvas */}
        <div className="p-3 rounded-2xl bg-slate-950/90 border border-slate-800 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <div className="flex items-center gap-3">
              <span className="text-amber-300 flex items-center gap-1">
                <span className="w-3 h-0.5 bg-amber-400 inline-block" /> G1 Cắt
              </span>
              <span className="text-cyan-300 flex items-center gap-1">
                <span className="w-3 h-0.5 bg-cyan-400 inline-block" /> G1 Khắc
              </span>
              <span className="text-purple-300 flex items-center gap-1">
                <span className="w-3 h-0.5 bg-purple-400 inline-block" /> G1 Score
              </span>
              <span className="text-rose-300 flex items-center gap-1">
                <span className="w-3 border-t border-dashed border-rose-400 inline-block" /> G0 Rapid
              </span>
            </div>

            <label className="flex items-center gap-1.5 cursor-pointer text-slate-300">
              <input
                type="checkbox"
                checked={showRapidMoves}
                onChange={(e) => setShowRapidMoves(e.target.checked)}
                className="accent-rose-400"
              />
              <span>Hiện G0 Rapid</span>
            </label>
          </div>

          <svg
            viewBox={`0 0 ${previewGeometry.svgW} ${previewGeometry.svgH}`}
            className="w-full h-56 bg-[#070b14] rounded-xl border border-slate-800"
          >
            {/* Origin crosshair */}
            <line
              x1={previewGeometry.originPt[0] - 8}
              y1={previewGeometry.originPt[1]}
              x2={previewGeometry.originPt[0] + 8}
              y2={previewGeometry.originPt[1]}
              stroke="#ef4444"
              strokeWidth={1.2}
            />
            <line
              x1={previewGeometry.originPt[0]}
              y1={previewGeometry.originPt[1] - 8}
              x2={previewGeometry.originPt[0]}
              y2={previewGeometry.originPt[1] + 8}
              stroke="#ef4444"
              strokeWidth={1.2}
            />

            {/* Rapid travel moves (G0) */}
            {showRapidMoves &&
              previewGeometry.rapidSegments.map((seg, i) => (
                <line
                  key={`g0_${i}`}
                  x1={seg.x1}
                  y1={seg.y1}
                  x2={seg.x2}
                  y2={seg.y2}
                  stroke="#f43f5e"
                  strokeWidth={1}
                  strokeDasharray="4 3"
                  strokeOpacity={0.65}
                />
              ))}

            {/* Cutting / engraving moves (G1) */}
            {previewGeometry.cuttingPaths.map((p) => (
              <path
                key={p.id}
                d={p.d}
                fill="none"
                stroke={p.color}
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
          </svg>

          {/* Quantitative CAM Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono">
            <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
              <span className="text-slate-400 block text-[10px]">Kích thước thực:</span>
              <b className="text-white">
                {processedDoc.bboxMm.widthMm.toFixed(2)} × {processedDoc.bboxMm.heightMm.toFixed(2)} mm
              </b>
            </div>
            <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
              <span className="text-slate-400 block text-[10px]">Tổng dài cắt G1:</span>
              <b className="text-amber-300">{processedDoc.cuttingLengthMm.toFixed(1)} mm</b>
            </div>
            <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
              <span className="text-slate-400 block text-[10px]">Quãng nhảy G0:</span>
              <b className="text-rose-300">{processedDoc.rapidTravelLengthMm.toFixed(1)} mm</b>
            </div>
            <div className="p-2 rounded-lg bg-slate-900 border border-slate-800">
              <span className="text-slate-400 block text-[10px]">Thời gian (có gia tốc):</span>
              <b className="text-emerald-300">~{processedDoc.estimatedMachiningSeconds.toFixed(1)} s</b>
            </div>
          </div>
        </div>
      </div>

      {/* RIGHT: Origin/Scale, Layer Mapping, Firmware & CAM Export */}
      <div className="lg:col-span-5 flex flex-col gap-3">
        {/* Transform & Origin Box */}
        <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2.5 text-xs font-mono">
          <div className="font-bold text-white uppercase">Căn chỉnh gốc tọa độ & Tỉ lệ</div>

          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                ['CENTER', 'Tâm (0,0)'],
                ['BOTTOM_LEFT', 'Góc Dưới-Trái'],
                ['KEEP', 'Giữ gốc file'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                onClick={() => setOriginMode(mode)}
                className={`py-1.5 px-2 rounded-lg border text-[11px] font-bold transition-all ${
                  originMode === mode
                    ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <label className="flex flex-col gap-1">
            <span className="text-slate-400 text-[11px]">
              Tỉ lệ kích thước (Scale): <b className="text-cyan-300">{scalePercent}%</b>
            </span>
            <input
              type="range"
              min={20}
              max={300}
              step={5}
              value={scalePercent}
              onChange={(e) => setScalePercent(Number(e.target.value))}
              className="w-full h-1.5 bg-slate-800 rounded-lg accent-cyan-400 cursor-pointer"
            />
          </label>
        </div>

        {/* Layers Table */}
        <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-white uppercase">
            <span className="flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-amber-400" />
              Gán Layer ({processedDoc.layers.length})
            </span>
          </div>
          <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
            {processedDoc.layers.map((layer) => (
              <div
                key={layer.id}
                className="p-1.5 px-2 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between gap-2 text-[11px] font-mono"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    onClick={() => handleToggleLayerVisibility(layer.name)}
                    className="text-slate-400 hover:text-white"
                    title="Bật/tắt layer"
                  >
                    {layer.visible ? <Eye className="w-3.5 h-3.5 text-cyan-300" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                  <span
                    className="w-2 h-2 rounded-full flex-shrink-0"
                    style={{ backgroundColor: layer.colorHex }}
                  />
                  <span className="truncate text-white">{layer.name}</span>
                  <span className="text-slate-500">({layer.strokeCount})</span>
                </div>

                <select
                  value={layer.operation}
                  onChange={(e) =>
                    handleLayerOpChange(layer.name, e.target.value as CadLayerOperation)
                  }
                  className="px-1.5 py-0.5 rounded bg-slate-950 border border-slate-700 text-amber-300 text-[10px]"
                >
                  <option value="CUT">CUT</option>
                  <option value="ENGRAVE">ENGRAVE</option>
                  <option value="SCORE">SCORE</option>
                </select>
              </div>
            ))}
          </div>
        </div>

        {/* CAM G-code Settings & Export */}
        <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2.5 text-xs font-mono">
          <div className="flex items-center justify-between">
            <span className="font-bold text-white uppercase flex items-center gap-1.5">
              <FileCode2 className="w-4 h-4 text-emerald-400" />
              Xuất G-code & Recipe Máy thật
            </span>
            <span className="text-[10px] text-emerald-400 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" />
              {gcodeCheck.valid ? `${gcodeCheck.lineCount} dòng chuẩn` : 'Kiểm tra G-code'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-[11px]">
            <label className="flex flex-col gap-1">
              <span className="text-slate-400 text-[10px]">Firmware:</span>
              <select
                value={firmware}
                onChange={(e) => setFirmware(e.target.value as GcodeFirmware)}
                className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-cyan-300"
              >
                <option value="GRBL">GRBL 1.1</option>
                <option value="MARLIN">Marlin Laser</option>
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-slate-400 text-[10px]">Chế độ tia:</span>
              <select
                value={useM4 ? 'M4' : 'M3'}
                onChange={(e) => setUseM4(e.target.value === 'M4')}
                className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-amber-300"
              >
                <option value="M4">M4 Dynamic</option>
                <option value="M3">M3 Constant</option>
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-slate-400 text-[10px]">Z-Step/pass (mm):</span>
              <input
                type="number"
                min={0}
                max={5}
                step={0.1}
                value={zStepDownMm}
                onChange={(e) => setZStepDownMm(Math.max(0, Number(e.target.value) || 0))}
                className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white select-text"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              onClick={handleApplyTo3DMachine}
              className="w-full py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 hover:from-cyan-400 hover:to-emerald-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Nạp File CAD Này Vào Bàn Cắt 3D</span>
            </button>

            <button
              onClick={() =>
                triggerTextDownload(
                  `${processedDoc.fileName.replace(/\.[^.]+$/, '')}.gcode`,
                  generatedGcode,
                  'text/plain'
                )
              }
              className="flex-1 py-2 px-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-amber-300 font-bold text-[11px] flex items-center justify-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span>.GCODE</span>
            </button>

            <button
              onClick={() =>
                triggerTextDownload(
                  `${processedDoc.fileName.replace(/\.[^.]+$/, '')}_recipe.json`,
                  exportRecipeToJson(recipeContext),
                  'application/json'
                )
              }
              className="flex-1 py-2 px-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/50 text-cyan-300 font-bold text-[11px] flex items-center justify-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Recipe .JSON</span>
            </button>

            <button
              onClick={() =>
                triggerTextDownload(
                  `${processedDoc.fileName.replace(/\.[^.]+$/, '')}_recipe.csv`,
                  exportRecipeToCsv(recipeContext),
                  'text/csv'
                )
              }
              className="flex-1 py-2 px-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/50 text-emerald-300 font-bold text-[11px] flex items-center justify-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Recipe .CSV</span>
            </button>
          </div>

          <button
            onClick={() => setShowGcodePreview((v) => !v)}
            className="w-full py-1 text-[10px] text-slate-400 hover:text-cyan-300 flex items-center justify-center gap-1"
          >
            <Code2 className="w-3 h-3" />
            <span>{showGcodePreview ? 'Ẩn xem trước G-code' : 'Xem trước mã G-code xuất ra'}</span>
          </button>

          {showGcodePreview && (
            <pre className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-[10px] text-emerald-300 max-h-36 overflow-y-auto select-text whitespace-pre-wrap">
              {generatedGcode.split('\n').slice(0, 35).join('\n')}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
};
