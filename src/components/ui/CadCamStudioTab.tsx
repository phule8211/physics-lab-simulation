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
import { CompactSlider, MetricTile, SegmentedTabs } from './primitives/LabUI';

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

  const previewGeometry = useMemo(() => {
    const svgW = 520;
    const svgH = 300;
    const pad = 22;
    const bb = processedDoc.bboxMm;
    const spanX = Math.max(10, bb.widthMm);
    const spanY = Math.max(10, bb.heightMm);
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
      const color = op === 'ENGRAVE' ? '#22b8cf' : op === 'SCORE' ? '#a855f7' : '#f59e0b';
      cuttingPaths.push({ d, color, id: poly.id });
      curPt = poly.pointsMm[poly.pointsMm.length - 1];
    }

    const originPt = toSvg(0, 0);
    return { svgW, svgH, cuttingPaths, rapidSegments, originPt };
  }, [processedDoc]);

  return (
    <div data-testid="cad-cam-studio-tab" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* LEFT: Priority Large Toolpath Canvas + Import Strip */}
      <div className="lg:col-span-8 flex flex-col gap-3">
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
          className={`px-3 py-2 rounded-xl border border-dashed flex flex-wrap items-center justify-between gap-2 transition-colors ${
            isDragging
              ? 'border-lab-accent bg-lab-accent/15'
              : 'border-white/[0.14] bg-white/[0.02]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".svg,.dxf,image/svg+xml"
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <div className="flex items-center gap-2 min-w-0 text-xs">
            <Upload className="w-3.5 h-3.5 text-lab-accent shrink-0" />
            <span className="font-mono text-white truncate">
              {isParsingCad ? 'Parsing Worker...' : processedDoc.fileName}
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/[0.06] text-slate-300">
              {processedDoc.sourceFormat}
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-2.5 py-1 rounded-lg bg-lab-accent hover:bg-cyan-400 text-slate-950 font-semibold transition-colors"
            >
              Import SVG/DXF
            </button>
            <button
              type="button"
              onClick={() => loadRawFileContent(SAMPLE_SVG_BRACKET, 'bracket_80x60mm.svg')}
              className="px-2 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-amber-300 font-mono"
            >
              SVG
            </button>
            <button
              type="button"
              onClick={() => loadRawFileContent(SAMPLE_DXF_GEAR_PLATE, 'plate_60x40mm.dxf')}
              className="px-2 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-emerald-300 font-mono"
            >
              DXF
            </button>
          </div>
        </div>

        {processedDoc.warnings.length > 0 && (
          <div className="px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-400/35 text-[11px] text-amber-200 flex items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate">{processedDoc.warnings[0]}</span>
          </div>
        )}

        {/* Prominent Toolpath SVG Canvas */}
        <div className="lab-glass-subtle rounded-2xl p-3 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <div className="flex items-center gap-3">
              <span className="text-amber-300 flex items-center gap-1">
                <span className="w-2.5 h-0.5 bg-amber-400 inline-block" /> Cut
              </span>
              <span className="text-cyan-300 flex items-center gap-1">
                <span className="w-2.5 h-0.5 bg-cyan-400 inline-block" /> Engrave
              </span>
              <span className="text-violet-300 flex items-center gap-1">
                <span className="w-2.5 h-0.5 bg-violet-400 inline-block" /> Score
              </span>
              <span className="text-rose-300 flex items-center gap-1">
                <span className="w-2.5 border-t border-dashed border-rose-400 inline-block" /> G0
              </span>
            </div>

            <label className="flex items-center gap-1.5 cursor-pointer text-slate-300 font-sans">
              <input
                type="checkbox"
                checked={showRapidMoves}
                onChange={(e) => setShowRapidMoves(e.target.checked)}
                className="accent-rose-400"
              />
              <span>Hiện G0</span>
            </label>
          </div>

          <svg
            viewBox={`0 0 ${previewGeometry.svgW} ${previewGeometry.svgH}`}
            className="w-full h-64 sm:h-72 bg-lab-bg/90 rounded-xl border border-white/[0.06]"
          >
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
                  strokeOpacity={0.6}
                />
              ))}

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

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <MetricTile
              label="Kích thước"
              value={`${processedDoc.bboxMm.widthMm.toFixed(1)}×${processedDoc.bboxMm.heightMm.toFixed(1)}`}
              unit="mm"
            />
            <MetricTile
              label="Cắt G1"
              value={processedDoc.cuttingLengthMm.toFixed(1)}
              unit="mm"
              valueClassName="text-amber-300"
            />
            <MetricTile
              label="Nhảy G0"
              value={processedDoc.rapidTravelLengthMm.toFixed(1)}
              unit="mm"
              valueClassName="text-rose-300"
            />
            <MetricTile
              label="Thời gian"
              value={`~${processedDoc.estimatedMachiningSeconds.toFixed(1)}`}
              unit="s"
              valueClassName="text-emerald-300"
            />
          </div>
        </div>
      </div>

      {/* RIGHT: Compact Parameter Sidebar */}
      <div className="lg:col-span-4 flex flex-col gap-3">
        <div className="lab-glass-subtle rounded-2xl p-3 flex flex-col gap-2.5">
          <SegmentedTabs<CadOriginMode>
            fullWidth
            tabs={[
              { id: 'CENTER', label: 'Tâm' },
              { id: 'BOTTOM_LEFT', label: 'Góc' },
              { id: 'KEEP', label: 'Gốc file' },
            ]}
            activeTab={originMode}
            onChange={setOriginMode}
          />
          <CompactSlider
            label="Tỉ lệ"
            value={scalePercent}
            min={20}
            max={300}
            step={5}
            unit="%"
            onChange={setScalePercent}
          />
        </div>

        <div className="lab-glass-subtle rounded-2xl p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between text-[11px] font-medium text-lab-muted uppercase tracking-wider">
            <span className="flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-amber-400" /> Layers ({processedDoc.layers.length})
            </span>
          </div>
          <div className="space-y-1 max-h-28 overflow-y-auto pr-0.5">
            {processedDoc.layers.map((layer) => (
              <div
                key={layer.id}
                className="px-2 py-1 rounded-lg bg-white/[0.03] border border-white/[0.06] flex items-center justify-between gap-2 text-[11px] font-mono"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => handleToggleLayerVisibility(layer.name)}
                    className="text-slate-400 hover:text-white"
                  >
                    {layer.visible ? (
                      <Eye className="w-3 h-3 text-lab-accent" />
                    ) : (
                      <EyeOff className="w-3 h-3" />
                    )}
                  </button>
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: layer.colorHex }} />
                  <span className="truncate text-white">{layer.name}</span>
                </div>
                <select
                  value={layer.operation}
                  onChange={(e) => handleLayerOpChange(layer.name, e.target.value as CadLayerOperation)}
                  className="px-1.5 py-0.5 rounded bg-lab-bg border border-white/[0.1] text-amber-300 text-[10px]"
                >
                  <option value="CUT">CUT</option>
                  <option value="ENGRAVE">ENGRAVE</option>
                  <option value="SCORE">SCORE</option>
                </select>
              </div>
            ))}
          </div>
        </div>

        <div className="lab-glass-subtle rounded-2xl p-3 flex flex-col gap-2.5 text-xs">
          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="font-sans font-medium text-white flex items-center gap-1.5">
              <FileCode2 className="w-3.5 h-3.5 text-emerald-400" /> Export CAM
            </span>
            <span className="text-emerald-400">
              {gcodeCheck.valid ? `${gcodeCheck.lineCount}L` : 'Check'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-[11px] font-mono">
            <select
              value={firmware}
              onChange={(e) => setFirmware(e.target.value as GcodeFirmware)}
              className="px-2 py-1.5 rounded-lg bg-lab-bg border border-white/[0.1] text-cyan-300"
            >
              <option value="GRBL">GRBL</option>
              <option value="MARLIN">Marlin</option>
            </select>
            <select
              value={useM4 ? 'M4' : 'M3'}
              onChange={(e) => setUseM4(e.target.value === 'M4')}
              className="px-2 py-1.5 rounded-lg bg-lab-bg border border-white/[0.1] text-amber-300"
            >
              <option value="M4">M4 Dyn</option>
              <option value="M3">M3 Cst</option>
            </select>
            <div className="relative">
              <input
                type="number"
                min={0}
                max={5}
                step={0.1}
                value={zStepDownMm}
                onChange={(e) => setZStepDownMm(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-2 py-1.5 pr-7 rounded-lg bg-lab-bg border border-white/[0.1] text-white tabular-nums"
              />
              <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] text-slate-400">
                mm
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleApplyTo3DMachine}
            className="w-full py-2 rounded-xl bg-lab-accent hover:bg-cyan-400 text-slate-950 font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Nạp vào bàn 3D</span>
          </button>

          <div className="grid grid-cols-3 gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() =>
                triggerTextDownload(
                  `${processedDoc.fileName.replace(/\.[^.]+$/, '')}.gcode`,
                  generatedGcode,
                  'text/plain'
                )
              }
              className="py-1.5 px-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 font-medium flex items-center justify-center gap-1"
            >
              <Download className="w-3 h-3" />
              <span>G-Code</span>
            </button>
            <button
              type="button"
              onClick={() =>
                triggerTextDownload(
                  `${processedDoc.fileName.replace(/\.[^.]+$/, '')}_recipe.json`,
                  exportRecipeToJson(recipeContext),
                  'application/json'
                )
              }
              className="py-1.5 px-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-cyan-200 font-medium flex items-center justify-center gap-1"
            >
              <Download className="w-3 h-3" />
              <span>.JSON</span>
            </button>
            <button
              type="button"
              onClick={() =>
                triggerTextDownload(
                  `${processedDoc.fileName.replace(/\.[^.]+$/, '')}_recipe.csv`,
                  exportRecipeToCsv(recipeContext),
                  'text/csv'
                )
              }
              className="py-1.5 px-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-emerald-200 font-medium flex items-center justify-center gap-1"
            >
              <Download className="w-3 h-3" />
              <span>.CSV</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowGcodePreview((v) => !v)}
            className="w-full py-1 text-[10px] text-slate-400 hover:text-lab-accent flex items-center justify-center gap-1"
          >
            <Code2 className="w-3 h-3" />
            <span>{showGcodePreview ? 'Ẩn G-code' : 'Xem G-code'}</span>
          </button>

          {showGcodePreview && (
            <pre className="p-2 rounded-lg bg-lab-bg border border-white/[0.08] text-[10px] font-mono text-emerald-300 max-h-32 overflow-y-auto select-text whitespace-pre-wrap">
              {generatedGcode.split('\n').slice(0, 35).join('\n')}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
};
