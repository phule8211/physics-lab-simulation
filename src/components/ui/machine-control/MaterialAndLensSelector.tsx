import React, { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { ArrowRight, Database, Flame, Layers, Scissors, Sparkles } from 'lucide-react';
import { useLabStore } from '../../../store/useLabStore';
import { getAllMaterialItems } from '../../../data/materialsConfig';
import { useMaterialInteraction } from './hooks/useMachineTelemetry';

interface MaterialAndLensSelectorProps {
  stationId: string;
  variant: 'guided' | 'pro';
  onNext?: () => void;
}

/**
 * Material specimen selector & CUT/ENGRAVE process mode switcher with optical interaction readout.
 * Subscribes only to material and process-mode slice keys so slider dragging never re-renders it.
 */
export const MaterialAndLensSelector: React.FC<MaterialAndLensSelectorProps> = ({
  stationId,
  variant,
  onNext,
}) => {
  const { customMaterials, setSelectedMaterial, setProcessMode, setMaterialManagerOpen } =
    useLabStore(
      useShallow((s) => ({
        customMaterials: s.customMaterials,
        setSelectedMaterial: s.setSelectedMaterial,
        setProcessMode: s.setProcessMode,
        setMaterialManagerOpen: s.setMaterialManagerOpen,
      }))
    );
  const { selectedMaterial, processMode, interaction } = useMaterialInteraction(stationId);
  const allMaterials = useMemo(() => getAllMaterialItems(customMaterials), [customMaterials]);

  if (variant === 'pro') {
    return (
      <div className="md:col-span-6 flex items-center space-x-1 overflow-x-auto pb-0.5 scrollbar-thin">
        {allMaterials.map((mat) => {
          const isSelected = selectedMaterial === mat.id;
          return (
            <button
              key={mat.id}
              onClick={() => setSelectedMaterial(mat.id)}
              className={`flex-shrink-0 px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center space-x-1.5 border transition-all ${
                isSelected
                  ? 'bg-lab-cyan/20 border-lab-cyan text-white shadow-md'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: mat.color || '#cbd5e1' }}
              />
              <span>{mat.name ? mat.name.split(' ')[0] : mat.id}</span>
              {mat.isCustom && (
                <span className="text-[8px] px-1 rounded bg-emerald-500/20 text-emerald-300 font-mono">
                  *
                </span>
              )}
            </button>
          );
        })}
        <button
          onClick={() => setMaterialManagerOpen(true)}
          title="Mở Trình Quản Lý Vật Liệu Tùy Chỉnh (Thêm/Import JSON)"
          className="flex-shrink-0 px-2 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-[11px] font-mono flex items-center gap-1"
        >
          <Database className="w-3 h-3" />
          <span>+{customMaterials.length}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 flex flex-col gap-3">
      <div className="p-2 px-3 rounded-lg bg-cyan-950/30 border border-cyan-800/40 text-xs text-cyan-200 flex items-center space-x-2">
        <span className="font-bold text-cyan-400">💡 Hướng dẫn:</span>
        <span>
          Bước 1/4: Chọn vật liệu cần gia công và chế độ: <b>Cắt đứt phôi</b> (3mm) hoặc{' '}
          <b>Khắc bề mặt</b> (0.1mm) theo nhu cầu.
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
        <div className="flex items-center space-x-2">
          <Layers className="w-4 h-4 text-cyan-400" />
          <span className="text-xs font-bold text-white uppercase tracking-wider">
            Bước 1: Chọn Chế Độ Gia Công & Phôi Vật Liệu
          </span>
        </div>

        {/* Cut vs Engrave Mode Toggle + Custom Material Button */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setMaterialManagerOpen(true)}
            className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 text-xs font-semibold flex items-center gap-1.5 transition-all"
          >
            <Database className="w-3.5 h-3.5" />
            <span>Vật liệu tùy chỉnh ({customMaterials.length})</span>
          </button>

          <div className="flex items-center p-0.5 rounded-lg bg-slate-950 border border-slate-800">
            <button
              onClick={() => setProcessMode('CUT')}
              className={`flex items-center space-x-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-all ${
                processMode === 'CUT'
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/50 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Scissors className="w-3.5 h-3.5 text-amber-400" />
              <span>Cắt Xuyên (3mm)</span>
            </button>
            <button
              onClick={() => setProcessMode('ENGRAVE')}
              className={`flex items-center space-x-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-all ${
                processMode === 'ENGRAVE'
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/50 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Flame className="w-3.5 h-3.5 text-cyan-400" />
              <span>Khắc Mặt (0.1mm)</span>
            </button>
          </div>
        </div>
      </div>

      {/* Material Selection Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 max-h-40 overflow-y-auto pr-0.5">
        {allMaterials.map((mat) => {
          const matInter = mat.interactions?.[stationId];
          const isSelected = selectedMaterial === mat.id;

          return (
            <button
              key={mat.id}
              onClick={() => setSelectedMaterial(mat.id)}
              className={`p-2 rounded-xl text-left border flex flex-col justify-between transition-all ${
                isSelected
                  ? 'bg-cyan-500/15 border-cyan-400 text-white shadow-lg shadow-cyan-950/40 ring-1 ring-cyan-400/50'
                  : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span
                  className="w-3.5 h-3.5 rounded-full border border-black/40 shadow-sm"
                  style={{ backgroundColor: mat.color || '#cbd5e1' }}
                />
                <div className="flex items-center gap-1">
                  {mat.isCustom && (
                    <span className="text-[8px] font-mono px-1 rounded bg-emerald-500/20 text-emerald-300">
                      CUSTOM
                    </span>
                  )}
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: matInter?.badgeColor || '#10b981' }}
                    title={matInter?.statusText}
                  />
                </div>
              </div>
              <div>
                <div className="text-xs font-bold text-slate-100 truncate">{mat.name}</div>
                <div className="text-[10px] text-slate-400 font-mono mt-0.5 truncate">
                  {matInter?.statusText || 'Khả dụng'}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Optical & Physical Interaction Description Banner */}
      <div className="p-2.5 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between text-xs">
        <div className="flex items-center space-x-2 text-slate-300">
          <Sparkles className="w-4 h-4 text-cyan-400 flex-shrink-0" />
          <span>
            <b>Tương tác quang học:</b> {interaction.effectDescription}
          </span>
        </div>
        <span
          className="font-mono text-[11px] font-bold px-2 py-0.5 rounded border flex-shrink-0"
          style={{
            color: interaction?.badgeColor || '#10b981',
            borderColor: (interaction?.badgeColor || '#10b981') + '40',
            backgroundColor: (interaction?.badgeColor || '#10b981') + '15',
          }}
        >
          {interaction?.statusText || 'KHẢ DỤNG'}
        </span>
      </div>

      {onNext && (
        <div className="flex items-center justify-end pt-1">
          <button
            onClick={onNext}
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-600 to-teal-500 hover:from-cyan-500 hover:to-teal-400 text-slate-950 font-bold text-xs flex items-center space-x-1.5 transition-all shadow-md shadow-cyan-950/40 active:scale-95"
          >
            <span>Tiếp tục: Bản Vẽ & Canh Phôi</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
