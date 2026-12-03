import React, { useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Database, Flame, HelpCircle, Scissors } from 'lucide-react';
import { useLabStore } from '../../../store/useLabStore';
import { getAllMaterialItems } from '../../../data/materialsConfig';
import { useMaterialInteraction } from './hooks/useMachineTelemetry';

interface MaterialAndLensSelectorProps {
  stationId: string;
  variant?: 'guided' | 'pro';
  onNext?: () => void;
}

/**
 * Compact CUT/ENGRAVE toggle, material specimen swatches grid, and single-line optical compatibility readout.
 */
export const MaterialAndLensSelector: React.FC<MaterialAndLensSelectorProps> = ({
  stationId,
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
  const [showOpticalHint, setShowOpticalHint] = useState(false);

  return (
    <div className="lab-glass-subtle rounded-xl p-2.5 flex flex-col gap-2.5">
      {/* Mode Switcher + Custom Material Button */}
      <div className="flex items-center justify-between gap-2">
        <div className="grid grid-cols-2 p-0.5 rounded-lg bg-white/[0.04] border border-white/[0.06] flex-1">
          <button
            type="button"
            onClick={() => setProcessMode('CUT')}
            className={`py-1 px-2 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
              processMode === 'CUT'
                ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <Scissors className="w-3 h-3" />
            <span>Cắt</span>
          </button>
          <button
            type="button"
            onClick={() => setProcessMode('ENGRAVE')}
            className={`py-1 px-2 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
              processMode === 'ENGRAVE'
                ? 'bg-lab-accent/20 text-cyan-200 border border-lab-accent/40'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <Flame className="w-3 h-3" />
            <span>Khắc</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMaterialManagerOpen(true)}
          title="Quản lý vật liệu tùy chỉnh"
          className="px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] text-emerald-300 text-[11px] font-mono tabular-nums flex items-center gap-1 shrink-0 transition-colors"
        >
          <Database className="w-3 h-3" />
          <span>+{customMaterials.length}</span>
        </button>
      </div>

      {/* Compact Material Grid */}
      <div className="grid grid-cols-3 gap-1.5 max-h-40 overflow-y-auto pr-0.5">
        {allMaterials.map((mat) => {
          const matInter = mat.interactions?.[stationId];
          const isSelected = selectedMaterial === mat.id;
          const shortMatName = (mat.name || mat.id).replace(/\([^)]*\)/g, '').trim();

          return (
            <button
              key={mat.id}
              type="button"
              onClick={() => setSelectedMaterial(mat.id)}
              title={`${mat.name} — ${matInter?.statusText || 'Khả dụng'}`}
              className={`px-2 py-1.5 rounded-lg border text-left flex items-center gap-1.5 transition-colors min-w-0 ${
                isSelected
                  ? 'bg-lab-accent/15 border-lab-accent/60 text-white'
                  : 'bg-white/[0.02] border-white/[0.06] text-slate-300 hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0 border border-black/40"
                style={{ backgroundColor: mat.color || '#cbd5e1' }}
              />
              <span className="text-[11px] font-medium truncate flex-1">{shortMatName}</span>
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: matInter?.badgeColor || '#10b981' }}
              />
            </button>
          );
        })}
      </div>

      {/* Single-Line Optical Status Chip + Optional Popover */}
      <div className="relative flex items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: interaction?.badgeColor || '#10b981' }}
          />
          <span
            className="text-[11px] font-medium truncate"
            style={{ color: interaction?.badgeColor || '#10b981' }}
          >
            {interaction?.statusText || 'KHẢ DỤNG'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowOpticalHint((v) => !v)}
          onMouseEnter={() => setShowOpticalHint(true)}
          onMouseLeave={() => setShowOpticalHint(false)}
          aria-label="Chi tiết tương tác quang học"
          className="text-slate-400 hover:text-lab-accent transition-colors shrink-0"
        >
          <HelpCircle className="w-3.5 h-3.5" />
        </button>

        {showOpticalHint && (
          <div
            role="tooltip"
            className="absolute right-0 bottom-full mb-1.5 z-50 w-64 lab-glass rounded-xl p-2.5 text-[11px] leading-snug text-slate-200 pointer-events-none"
          >
            {interaction.effectDescription}
          </div>
        )}
      </div>
    </div>
  );
};
