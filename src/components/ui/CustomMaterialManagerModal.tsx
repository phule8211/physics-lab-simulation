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
  X,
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

const EMPTY_CUSTOM_DRAFT: CustomMaterialDraft = {
  name: 'Polycarbonate (PC) Kĩ Thuật',
  category: 'Phi kim hữu cơ',
  color: '#14b8a6',
  metalness: 0.08,
  roughness: 0.2,
  opacity: 0.85,
  transparent: true,
  textureLabel: 'Tấm Polycarbonate 2mm',
  description: 'Nhựa kỹ thuật chịu va đập cao, dễ cacbon hóa ở 10.6 µm nhưng khắc nét tốt ở 355 nm UV.',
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

export function CustomMaterialManagerModal() {
  const isMaterialManagerOpen = useLabStore((s) => s.isMaterialManagerOpen);
  if (!isMaterialManagerOpen) return null;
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

  // Smooth PCHIP preview path for current draft
  const previewPath = useMemo(() => {
    const pts = buildSmoothAbsorptionCurvePoints(
      draft.absorptionByWavelength,
      draft.category,
      24
    );
    const w = 320;
    const h = 90;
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
    setStatusNote(`Đã nhân bản thông số từ "${mat.name}". Chỉnh sửa và bấm Lưu để tạo.`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = editingId
      ? updateCustomMaterial(editingId, draft)
      : addCustomMaterial(draft);

    if (!res.ok || !res.material) {
      setFormErrors(res.errors);
      setStatusNote(null);
      return;
    }

    setFormErrors([]);
    setSelectedMaterial(res.material.id);
    setEditingId(res.material.id);
    setDraft(createDraftFromMaterial(res.material, 'edit'));
    setStatusNote(`Đã lưu và nạp phôi "${res.material.name}" vào máy!`);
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
    setStatusNote(`Đã xuất ${customMaterials.length} vật liệu tùy chỉnh ra tệp .json.`);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importCustomMaterialsJson(text, 'merge');
    setFormErrors(res.errors);
    if (res.importedCount > 0) {
      setStatusNote(`Đã nhập ${res.importedCount} vật liệu từ ${file.name}.`);
    }
    e.target.value = '';
  };

  const handleImportText = () => {
    const res = importCustomMaterialsJson(jsonPasteText, 'merge');
    setFormErrors(res.errors);
    if (res.importedCount > 0) {
      setStatusNote(`Đã nhập ${res.importedCount} vật liệu từ JSON.`);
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
    <div
      data-testid="custom-material-manager-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-slate-950/80 backdrop-blur-md select-none"
      onClick={() => setMaterialManagerOpen(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-panel w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-700/80 shadow-2xl bg-slate-900/95 overflow-hidden text-slate-100"
      >
        <header className="p-4 border-b border-slate-800 bg-slate-950/80 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm md:text-base font-bold text-white tracking-wide">
                THƯ VIỆN VẬT LIỆU THỰC TẾ & TÙY CHỈNH
              </h3>
              <p className="text-[11px] text-slate-400">
                Khai báo hằng số nhiệt-lý (ρ, c_p, k, T_m/T_v, F_th) & phổ hấp thụ quang học — lưu bền vững localStorage
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={handleImportFile}
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-mono text-cyan-300 flex items-center gap-1"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import .json</span>
            </button>
            <button
              onClick={() => setShowJsonPanel((v) => !v)}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-mono text-slate-300"
            >
              Dán JSON
            </button>
            <button
              onClick={handleExportJson}
              className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-mono text-emerald-300 flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export ({customMaterials.length})</span>
            </button>
            <button
              onClick={() => setMaterialManagerOpen(false)}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700"
              aria-label="Đóng quản lý vật liệu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {showJsonPanel && (
          <div className="p-3 bg-slate-950/90 border-b border-slate-800 flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>Dán nội dung JSON theo schema `phanulab-custom-materials-v1`:</span>
              <button
                onClick={handleImportText}
                className="px-3 py-1 rounded-lg bg-cyan-500 text-slate-950 font-bold text-xs"
              >
                Xác nhận Import
              </button>
            </div>
            <textarea
              rows={3}
              value={jsonPasteText}
              onChange={(e) => setJsonPasteText(e.target.value)}
              placeholder='{"schema":"phanulab-custom-materials-v1","materials":[...]}'
              className="w-full p-2 rounded-lg bg-slate-900 border border-slate-700 text-xs font-mono text-slate-200 select-text"
            />
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* LEFT: Material Library List */}
          <div className="lg:col-span-5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Danh sách ({allMaterials.length} vật liệu)
              </span>
              <button
                onClick={startCreateNew}
                className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/50 text-emerald-300 text-xs font-bold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tạo mới</span>
              </button>
            </div>

            <div className="space-y-2 max-h-[58vh] overflow-y-auto pr-1">
              {allMaterials.map((mat) => {
                const isBuiltin = (BUILTIN_MATERIAL_IDS as readonly string[]).includes(mat.id);
                const isSelected = selectedMaterial === mat.id;
                const isEditing = editingId === mat.id;
                return (
                  <div
                    key={mat.id}
                    className={`p-2.5 rounded-xl border transition-all flex flex-col gap-1.5 ${
                      isSelected
                        ? 'bg-cyan-500/15 border-cyan-400/70'
                        : isEditing
                        ? 'bg-emerald-500/10 border-emerald-500/60'
                        : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        onClick={() => setSelectedMaterial(mat.id)}
                        className="text-left flex items-center gap-2 min-w-0 flex-1"
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full flex-shrink-0 border border-white/20"
                          style={{ backgroundColor: mat.color }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{mat.name}</div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {mat.category} • {mat.physics.plateThicknessMm}mm • F_th={mat.physics.ablationThresholdFthJPerCm2} J/cm²
                          </div>
                        </div>
                      </button>

                      <span
                        className={`text-[9px] font-mono px-1.5 py-0.5 rounded border flex-shrink-0 ${
                          isBuiltin
                            ? 'bg-slate-800 text-slate-400 border-slate-700'
                            : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                        }`}
                      >
                        {isBuiltin ? 'MẶC ĐỊNH' : 'TÙY CHỈNH'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 pt-1 border-t border-slate-800/60">
                      <span>
                        A: UV {(mat.physics.absorptionByWavelength.nm355 * 100).toFixed(0)}% · Fiber{' '}
                        {(mat.physics.absorptionByWavelength.nm1064 * 100).toFixed(0)}% · CO₂{' '}
                        {(mat.physics.absorptionByWavelength.nm10600 * 100).toFixed(0)}%
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => handleCloneToEditor(mat)}
                          title="Nhân bản thông số thành vật liệu mới"
                          className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        {!isBuiltin && (
                          <>
                            <button
                              onClick={() => startEdit(mat)}
                              title="Chỉnh sửa"
                              className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-amber-300"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => {
                                deleteCustomMaterial(mat.id);
                                if (editingId === mat.id) startCreateNew();
                              }}
                              title="Xóa vật liệu tùy chỉnh"
                              className="p-1 rounded bg-slate-800 hover:bg-rose-600/30 text-rose-400"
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
              onClick={() => {
                const res = cloneMaterialAsCustom(selectedMaterial || MATERIALS_CATALOG.WOOD.id);
                if (res.ok && res.material) {
                  setEditingId(res.material.id);
                  setDraft(createDraftFromMaterial(res.material, 'edit'));
                  setStatusNote(`Đã nhân bản nhanh phôi "${res.material.name}".`);
                }
              }}
              className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-cyan-300 flex items-center justify-center gap-1.5"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Nhân bản nhanh phôi đang chọn</span>
            </button>
          </div>

          {/* RIGHT: Form Editor & Absorption Preview */}
          <form onSubmit={handleSubmit} className="lg:col-span-7 flex flex-col gap-3">
            <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                <span className="text-xs font-bold uppercase text-cyan-300">
                  {editingId ? `Đang chỉnh sửa: ${editingId}` : 'Tạo vật liệu tùy chỉnh mới'}
                </span>
                {statusNote && (
                  <span className="text-[11px] text-emerald-300 flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" />
                    {statusNote}
                  </span>
                )}
              </div>

              {formErrors.length > 0 && (
                <div className="p-2.5 rounded-lg bg-rose-950/60 border border-rose-500/50 text-xs text-rose-200 space-y-1">
                  <div className="font-bold flex items-center gap-1.5 text-rose-300">
                    <AlertCircle className="w-4 h-4" />
                    <span>Dữ liệu chưa hợp lệ:</span>
                  </div>
                  <ul className="list-disc pl-5 text-[11px]">
                    {formErrors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Identity */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <label className="sm:col-span-2 flex flex-col gap-1">
                  <span className="text-[11px] text-slate-400">Tên vật liệu</span>
                  <input
                    type="text"
                    value={draft.name}
                    onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white select-text"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] text-slate-400">Nhóm vật liệu</span>
                  <select
                    value={draft.category}
                    onChange={(e) =>
                      setDraft({ ...draft, category: e.target.value as MaterialCategory })
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-white"
                  >
                    <option value="Phi kim hữu cơ">Phi kim hữu cơ</option>
                    <option value="Kim loại">Kim loại</option>
                    <option value="Vật liệu vô cơ / Bán dẫn">Vật liệu vô cơ / Bán dẫn</option>
                  </select>
                </label>
              </div>

              {/* Thermophysical constants */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400">Độ dày (mm)</span>
                  <input
                    type="number"
                    step="0.1"
                    value={Number.isFinite(draft.plateThicknessMm) ? draft.plateThicknessMm : ''}
                    onChange={(e) => updateNum('plateThicknessMm', e.target.value)}
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white select-text"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400">Mật độ ρ (kg/m³)</span>
                  <input
                    type="number"
                    step="10"
                    value={Number.isFinite(draft.densityKgM3) ? draft.densityKgM3 : ''}
                    onChange={(e) => updateNum('densityKgM3', e.target.value)}
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white select-text"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400">Nhiệt dung c_p (J/kg·K)</span>
                  <input
                    type="number"
                    step="10"
                    value={Number.isFinite(draft.heatCapacityCp) ? draft.heatCapacityCp : ''}
                    onChange={(e) => updateNum('heatCapacityCp', e.target.value)}
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white select-text"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400">Dẫn nhiệt k (W/m·K)</span>
                  <input
                    type="number"
                    step="0.05"
                    value={
                      Number.isFinite(draft.thermalConductivityWPerMK)
                        ? draft.thermalConductivityWPerMK
                        : ''
                    }
                    onChange={(e) => updateNum('thermalConductivityWPerMK', e.target.value)}
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white select-text"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400">T_nóng chảy (°C)</span>
                  <input
                    type="number"
                    step="5"
                    value={Number.isFinite(draft.meltingPointC) ? draft.meltingPointC : ''}
                    onChange={(e) => updateNum('meltingPointC', e.target.value)}
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white select-text"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400">T_hóa hơi (°C)</span>
                  <input
                    type="number"
                    step="10"
                    value={Number.isFinite(draft.vaporizationTempC) ? draft.vaporizationTempC : ''}
                    onChange={(e) => updateNum('vaporizationTempC', e.target.value)}
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white select-text"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400">Enthalpy (J/mm³)</span>
                  <input
                    type="number"
                    step="0.5"
                    value={
                      Number.isFinite(draft.vaporizationEnergyJPerMm3)
                        ? draft.vaporizationEnergyJPerMm3
                        : ''
                    }
                    onChange={(e) => updateNum('vaporizationEnergyJPerMm3', e.target.value)}
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white select-text"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400">Ngưỡng F_th (J/cm²)</span>
                  <input
                    type="number"
                    step="0.1"
                    value={
                      Number.isFinite(draft.ablationThresholdFthJPerCm2)
                        ? draft.ablationThresholdFthJPerCm2
                        : ''
                    }
                    onChange={(e) => updateNum('ablationThresholdFthJPerCm2', e.target.value)}
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white select-text"
                  />
                </label>
              </div>

              {/* Optical Wavelength Absorption Table */}
              <div className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-amber-300">
                    Bảng hệ số hấp thụ quang học A(λ) [0.00 – 1.00]
                  </span>
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="text-slate-400">Màu mẫu:</span>
                    <input
                      type="color"
                      value={draft.color}
                      onChange={(e) => setDraft({ ...draft, color: e.target.value })}
                      className="w-6 h-6 rounded bg-transparent border-0 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
                  {(
                    [
                      ['nm355', '355 nm (UV)'],
                      ['nm532', '532 nm (Green)'],
                      ['nm1064', '1064 nm (Fiber)'],
                      ['nm10600', '10600 nm (CO₂)'],
                    ] as const
                  ).map(([k, label]) => (
                    <label key={k} className="flex flex-col gap-1">
                      <span className="text-[10px] text-slate-400">{label}</span>
                      <input
                        type="number"
                        min={0}
                        max={1}
                        step="0.01"
                        value={
                          Number.isFinite(draft.absorptionByWavelength[k])
                            ? draft.absorptionByWavelength[k]
                            : ''
                        }
                        onChange={(e) => updateAbsorption(k, e.target.value)}
                        className="px-2 py-1 rounded bg-slate-950 border border-slate-700 text-cyan-300 select-text"
                      />
                    </label>
                  ))}
                </div>

                {/* Live PCHIP Absorption Curve Preview */}
                <div className="pt-1">
                  <svg
                    viewBox={`0 0 ${previewPath.w} ${previewPath.h}`}
                    className="w-full h-20 bg-slate-950/90 rounded-lg border border-slate-800"
                  >
                    <path
                      d={previewPath.d}
                      fill="none"
                      stroke={draft.color || '#38bdf8'}
                      strokeWidth={2.5}
                      strokeLinecap="round"
                    />
                    {previewPath.pts
                      .filter((p) => p.isKeyAnchor)
                      .map((p) => {
                        const x =
                          ((Math.log10(p.wl) - previewPath.minL) /
                            (previewPath.maxL - previewPath.minL)) *
                            (previewPath.w - 20) +
                          10;
                        const y = previewPath.h - 10 - (p.val / 100) * (previewPath.h - 20);
                        return (
                          <circle
                            key={p.wl}
                            cx={x}
                            cy={y}
                            r={3.5}
                            fill={draft.color || '#38bdf8'}
                            stroke="#0f172a"
                            strokeWidth={1.2}
                          />
                        );
                      })}
                  </svg>
                </div>
              </div>

              <label className="flex flex-col gap-1 text-xs">
                <span className="text-[11px] text-slate-400">Mô tả đặc tính gia công</span>
                <input
                  type="text"
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-200 select-text"
                />
              </label>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setMaterialManagerOpen(false)}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 font-semibold"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 text-xs font-bold shadow-lg active:scale-95"
                >
                  {editingId ? 'Lưu cập nhật vật liệu' : 'Thêm vào thư viện & Nạp phôi'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
