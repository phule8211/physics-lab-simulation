import React, { useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  AlertCircle,
  Check,
  Copy,
  Database,
  Download,
  Edit3,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { useLabStore } from '../../store/useLabStore';
import {
  BUILTIN_MATERIAL_IDS,
  MATERIALS_CATALOG,
  type MaterialItem,
  getAllMaterialItems,
} from '../../data/materialsConfig';
import type { MaterialCategory } from '../../types/lab';
import {
  type CustomMaterialDraft,
  buildSmoothAbsorptionCurvePoints,
  createDraftFromMaterial,
} from '../../utils/customMaterialRegistry';
import { LabModalShell } from './primitives/LabUI';

const EMPTY_CUSTOM_DRAFT: CustomMaterialDraft = {
  name: 'Polycarbonate (PC) Kĩ Thuật',
  category: 'Phi kim hữu cơ',
  color: '#14b8a6',
  metalness: 0.08,
  roughness: 0.2,
  opacity: 0.85,
  transparent: true,
  textureLabel: 'Tấm Polycarbonate 2mm',
  description: 'Nhựa kỹ thuật chịu va đập cao, khắc nét tốt ở 355 nm UV.',
  plateThicknessMm: 2.0,
  densityKgM3: 1200,
  heatCapacityCp: 1250,
  thermalConductivityWPerMK: 0.21,
  meltingPointC: 155,
  vaporizationTempC: 420,
  vaporizationEnergyJPerMm3: 7.4,
  ablationThresholdFthJPerCm2: 2.1,
  absorptionByWavelength: {
    nm355: 0.86,
    nm532: 0.14,
    nm1064: 0.08,
    nm10600: 0.91,
  },
};

interface UnitFieldProps {
  label: string;
  value: number;
  unit?: string;
  step?: string | number;
  min?: number;
  max?: number;
  textClassName?: string;
  onChange: (raw: string) => void;
}

const UnitNumberField: React.FC<UnitFieldProps> = ({
  label,
  value,
  unit,
  step = 'any',
  min,
  max,
  textClassName = 'text-white',
  onChange,
}) => (
  <label className="flex flex-col gap-1">
    <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium truncate">
      {label}
    </span>
    <div className="relative">
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={Number.isFinite(value) ? value : ''}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full px-2.5 py-1.5 ${unit ? 'pr-14' : 'pr-2.5'} rounded-lg bg-lab-bg/85 border border-white/[0.1] font-mono tabular-nums text-xs select-text focus:outline-none focus:border-lab-accent ${textClassName}`}
      />
      {unit && (
        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-mono text-slate-400 pointer-events-none">
          {unit}
        </span>
      )}
    </div>
  </label>
);

export function CustomMaterialManagerModal({ previewOpen = false }: { previewOpen?: boolean } = {}) {
  const isMaterialManagerOpen = useLabStore((s) => s.isMaterialManagerOpen);
  if (!previewOpen && !isMaterialManagerOpen) return null;
  return <CustomMaterialManagerContent />;
}

function CustomMaterialManagerContent() {
  const {
    customMaterials,
    selectedMaterial,
    setSelectedMaterial,
    addCustomMaterial,
    updateCustomMaterial,
    cloneMaterialAsCustom,
    deleteCustomMaterial,
    importCustomMaterialsJson,
    exportCustomMaterialsJson,
    setMaterialManagerOpen,
  } = useLabStore(
    useShallow((s) => ({
      customMaterials: s.customMaterials,
      selectedMaterial: s.selectedMaterial,
      setSelectedMaterial: s.setSelectedMaterial,
      addCustomMaterial: s.addCustomMaterial,
      updateCustomMaterial: s.updateCustomMaterial,
      cloneMaterialAsCustom: s.cloneMaterialAsCustom,
      deleteCustomMaterial: s.deleteCustomMaterial,
      importCustomMaterialsJson: s.importCustomMaterialsJson,
      exportCustomMaterialsJson: s.exportCustomMaterialsJson,
      setMaterialManagerOpen: s.setMaterialManagerOpen,
    }))
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<CustomMaterialDraft>(() => ({ ...EMPTY_CUSTOM_DRAFT }));
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [jsonPasteText, setJsonPasteText] = useState<string>('');
  const [showJsonPanel, setShowJsonPanel] = useState<boolean>(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const allMaterials = useMemo(() => getAllMaterialItems(customMaterials), [customMaterials]);

  const previewPath = useMemo(() => {
    const pts = buildSmoothAbsorptionCurvePoints(draft.absorptionByWavelength, draft.category, 24);
    const w = 320;
    const h = 80;
    const minL = Math.log10(200);
    const maxL = Math.log10(12000);
    const d = pts
      .map((p, idx) => {
        const x = ((Math.log10(p.wl) - minL) / (maxL - minL)) * (w - 20) + 10;
        const y = h - 10 - (p.val / 100) * (h - 20);
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
    return { d, pts, w, h, minL, maxL };
  }, [draft.absorptionByWavelength, draft.category]);

  const startCreateNew = () => {
    setEditingId(null);
    setDraft({
      ...EMPTY_CUSTOM_DRAFT,
      absorptionByWavelength: { ...EMPTY_CUSTOM_DRAFT.absorptionByWavelength },
    });
    setFormErrors([]);
    setStatusNote(null);
  };

  const startEdit = (mat: MaterialItem) => {
    setEditingId(mat.id);
    setDraft(createDraftFromMaterial(mat, 'edit'));
    setFormErrors([]);
    setStatusNote(null);
  };

  const handleCloneToEditor = (mat: MaterialItem) => {
    setEditingId(null);
    setDraft(createDraftFromMaterial(mat, 'clone'));
    setFormErrors([]);
    setStatusNote(`Đã nhân bản "${mat.name}"`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = editingId ? updateCustomMaterial(editingId, draft) : addCustomMaterial(draft);
    if (!res.ok || !res.material) {
      setFormErrors(res.errors);
      setStatusNote(null);
      return;
    }
    setFormErrors([]);
    setSelectedMaterial(res.material.id);
    setEditingId(res.material.id);
    setDraft(createDraftFromMaterial(res.material, 'edit'));
    setStatusNote(`Đã lưu "${res.material.name}"`);
  };

  const handleExportJson = () => {
    const json = exportCustomMaterialsJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `phanulab-custom-materials-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusNote(`Xuất ${customMaterials.length} vật liệu`);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importCustomMaterialsJson(text, 'merge');
    setFormErrors(res.errors);
    if (res.importedCount > 0) {
      setStatusNote(`Đã nhập ${res.importedCount} mục`);
    }
    e.target.value = '';
  };

  const handleImportText = () => {
    const res = importCustomMaterialsJson(jsonPasteText, 'merge');
    setFormErrors(res.errors);
    if (res.importedCount > 0) {
      setStatusNote(`Đã nhập ${res.importedCount} mục`);
      if (res.ok) {
        setJsonPasteText('');
        setShowJsonPanel(false);
      }
    }
  };

  const updateNum = (field: keyof CustomMaterialDraft, value: string) => {
    const num = value === '' ? NaN : Number(value);
    setDraft((prev) => ({ ...prev, [field]: num }));
  };

  const updateAbsorption = (key: 'nm355' | 'nm532' | 'nm1064' | 'nm10600', value: string) => {
    const num = value === '' ? NaN : Number(value);
    setDraft((prev) => ({
      ...prev,
      absorptionByWavelength: {
        ...prev.absorptionByWavelength,
        [key]: num,
      },
    }));
  };

  return (
    <LabModalShell
      onClose={() => setMaterialManagerOpen(false)}
      testId="custom-material-manager-modal"
      title="Thư Viện Vật Liệu"
      icon={<Database className="w-4 h-4 text-emerald-400" />}
      badge={
        <span className="font-mono tabular-nums text-[10px] px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/[0.08] text-slate-300">
          {allMaterials.length} mẫu
        </span>
      }
      headerRight={
        <div className="flex items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleImportFile}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[11px] font-mono text-cyan-200 flex items-center gap-1"
          >
            <Upload className="w-3 h-3" /> Import
          </button>
          <button
            type="button"
            onClick={() => setShowJsonPanel((v) => !v)}
            className="px-2 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[11px] font-mono text-slate-300"
          >
            JSON
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[11px] font-mono text-emerald-300 flex items-center gap-1"
          >
            <Download className="w-3 h-3" /> {customMaterials.length}
          </button>
        </div>
      }
      maxWidthClass="max-w-5xl"
      heightClass="max-h-[90vh]"
    >
      {showJsonPanel && (
        <div className="px-4 py-2.5 border-b border-white/[0.08] bg-lab-bg/60 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono text-slate-300">Dán JSON (phanulab-custom-materials-v1)</span>
            <button
              type="button"
              onClick={handleImportText}
              className="px-3 py-1 rounded-lg bg-lab-accent text-slate-950 font-semibold text-xs"
            >
              Nạp JSON
            </button>
          </div>
          <textarea
            rows={2}
            value={jsonPasteText}
            onChange={(e) => setJsonPasteText(e.target.value)}
            placeholder='{"schema":"phanulab-custom-materials-v1","materials":[...]}'
            className="w-full p-2 rounded-lg bg-lab-bg border border-white/[0.1] text-xs font-mono text-slate-200 select-text"
          />
        </div>
      )}

      <div className="p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* LEFT: Compact Library List */}
        <div className="lg:col-span-5 flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider font-medium text-lab-muted">
              Danh sách phôi
            </span>
            <button
              type="button"
              onClick={startCreateNew}
              className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-[11px] font-medium flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Mới
            </button>
          </div>

          <div className="space-y-1.5 max-h-[54vh] overflow-y-auto pr-0.5">
            {allMaterials.map((mat) => {
              const isBuiltin = (BUILTIN_MATERIAL_IDS as readonly string[]).includes(mat.id);
              const isSelected = selectedMaterial === mat.id;
              const isEditing = editingId === mat.id;
              return (
                <div
                  key={mat.id}
                  className={`p-2.5 rounded-xl border transition-colors flex flex-col gap-1.5 ${
                    isSelected
                      ? 'bg-lab-accent/15 border-lab-accent/55'
                      : isEditing
                        ? 'bg-emerald-500/10 border-emerald-400/45'
                        : 'lab-glass-subtle hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedMaterial(mat.id)}
                      className="text-left flex items-center gap-2 min-w-0 flex-1"
                    >
                      <span
                        className="w-3 h-3 rounded-full shrink-0 border border-white/20"
                        style={{ backgroundColor: mat.color }}
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-white truncate">{mat.name}</div>
                        <div className="text-[10px] font-mono tabular-nums text-lab-muted">
                          {mat.physics.plateThicknessMm}mm · F_th {mat.physics.ablationThresholdFthJPerCm2}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCloneToEditor(mat)}
                        title="Nhân bản"
                        className="p-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-cyan-300"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      {!isBuiltin && (
                        <>
                          <button
                            type="button"
                            onClick={() => startEdit(mat)}
                            title="Sửa"
                            className="p-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-amber-300"
                          >
                            <Edit3 className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              deleteCustomMaterial(mat.id);
                              if (editingId === mat.id) startCreateNew();
                            }}
                            title="Xóa"
                            className="p-1 rounded-lg bg-white/[0.05] hover:bg-rose-500/20 text-rose-400"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              const res = cloneMaterialAsCustom(selectedMaterial || MATERIALS_CATALOG.WOOD.id);
              if (res.ok && res.material) {
                setEditingId(res.material.id);
                setDraft(createDraftFromMaterial(res.material, 'edit'));
                setStatusNote(`Đã nhân bản "${res.material.name}"`);
              }
            }}
            className="w-full py-2 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-xs font-medium text-cyan-200 flex items-center justify-center gap-1.5"
          >
            <Copy className="w-3.5 h-3.5" /> Nhân bản phôi đang chọn
          </button>
        </div>

        {/* RIGHT: Clean 2-Column Property Form */}
        <form onSubmit={handleSubmit} className="lg:col-span-7 flex flex-col gap-3">
          <div className="lab-glass-subtle rounded-2xl p-3.5 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-2">
              <span className="text-xs font-semibold text-lab-accent">
                {editingId ? `Sửa: ${editingId}` : 'Vật liệu mới'}
              </span>
              {statusNote && (
                <span className="text-[11px] text-emerald-300 flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" /> {statusNote}
                </span>
              )}
            </div>

            {formErrors.length > 0 && (
              <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200">
                <div className="font-semibold flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-rose-400" /> {formErrors[0]}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <label className="flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium">
                  Tên
                </span>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className="px-2.5 py-1.5 rounded-lg bg-lab-bg/85 border border-white/[0.1] text-white select-text focus:outline-none focus:border-lab-accent"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium">
                  Nhóm
                </span>
                <select
                  value={draft.category}
                  onChange={(e) => setDraft({ ...draft, category: e.target.value as MaterialCategory })}
                  className="px-2.5 py-1.5 rounded-lg bg-lab-bg/85 border border-white/[0.1] text-white"
                >
                  <option value="Phi kim hữu cơ">Phi kim hữu cơ</option>
                  <option value="Kim loại">Kim loại</option>
                  <option value="Vật liệu vô cơ / Bán dẫn">Vô cơ / Bán dẫn</option>
                </select>
              </label>
            </div>

            {/* Clean 2-Column Thermophysical Inputs with Inline Units */}
            <div className="grid grid-cols-2 gap-2.5">
              <UnitNumberField label="Độ dày" value={draft.plateThicknessMm} unit="mm" step="0.1" onChange={(v) => updateNum('plateThicknessMm', v)} />
              <UnitNumberField label="Mật độ ρ" value={draft.densityKgM3} unit="kg/m³" step="10" onChange={(v) => updateNum('densityKgM3', v)} />
              <UnitNumberField label="Nhiệt dung c_p" value={draft.heatCapacityCp} unit="J/kgK" step="10" onChange={(v) => updateNum('heatCapacityCp', v)} />
              <UnitNumberField label="Dẫn nhiệt k" value={draft.thermalConductivityWPerMK} unit="W/mK" step="0.05" onChange={(v) => updateNum('thermalConductivityWPerMK', v)} />
              <UnitNumberField label="T nóng chảy" value={draft.meltingPointC} unit="°C" step="5" onChange={(v) => updateNum('meltingPointC', v)} />
              <UnitNumberField label="T hóa hơi" value={draft.vaporizationTempC} unit="°C" step="10" onChange={(v) => updateNum('vaporizationTempC', v)} />
              <UnitNumberField label="Enthalpy" value={draft.vaporizationEnergyJPerMm3} unit="J/mm³" step="0.5" onChange={(v) => updateNum('vaporizationEnergyJPerMm3', v)} />
              <UnitNumberField label="Ngưỡng F_th" value={draft.ablationThresholdFthJPerCm2} unit="J/cm²" step="0.1" onChange={(v) => updateNum('ablationThresholdFthJPerCm2', v)} />
            </div>

            {/* 2-Column Absorption Table + PCHIP Curve */}
            <div className="pt-2 border-t border-white/[0.08] space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-amber-300">Hấp thụ A(λ) [0–1]</span>
                <label className="flex items-center gap-1.5 text-slate-300">
                  <span>Màu</span>
                  <input
                    type="color"
                    value={draft.color}
                    onChange={(e) => setDraft({ ...draft, color: e.target.value })}
                    className="w-5 h-5 rounded bg-transparent border-0 cursor-pointer"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <UnitNumberField label="UV" value={draft.absorptionByWavelength.nm355} unit="355nm" min={0} max={1} step="0.01" textClassName="text-violet-300" onChange={(v) => updateAbsorption('nm355', v)} />
                <UnitNumberField label="Vis" value={draft.absorptionByWavelength.nm532} unit="532nm" min={0} max={1} step="0.01" textClassName="text-emerald-300" onChange={(v) => updateAbsorption('nm532', v)} />
                <UnitNumberField label="Fiber" value={draft.absorptionByWavelength.nm1064} unit="1064" min={0} max={1} step="0.01" textClassName="text-amber-300" onChange={(v) => updateAbsorption('nm1064', v)} />
                <UnitNumberField label="CO₂" value={draft.absorptionByWavelength.nm10600} unit="10.6µm" min={0} max={1} step="0.01" textClassName="text-cyan-300" onChange={(v) => updateAbsorption('nm10600', v)} />
              </div>

              <svg viewBox={`0 0 ${previewPath.w} ${previewPath.h}`} className="w-full h-16 bg-lab-bg/90 rounded-xl border border-white/[0.06]">
                <path d={previewPath.d} fill="none" stroke={draft.color || '#22b8cf'} strokeWidth={2.2} strokeLinecap="round" />
              </svg>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setMaterialManagerOpen(false)}
                className="px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-xs text-slate-300"
              >
                Đóng
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
              >
                {editingId ? 'Lưu cập nhật' : 'Lưu & Nạp'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </LabModalShell>
  );
}
