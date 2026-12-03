import React, { useEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Cog, FlaskConical, Hand, Pipette, Ruler, TestTube } from 'lucide-react';
import { HeldItemType, useLabStore } from '../../store/useLabStore';
import { sound } from '../../utils/audioSystem';

interface DropdownItem {
  type: HeldItemType;
  label: string;
  key: string;
  icon: React.ReactNode;
}

const ITEMS: DropdownItem[] = [
  { type: 'NONE', label: 'Tay không', key: '0', icon: <Hand className="w-4 h-4" /> },
  { type: 'WORKPIECE', label: 'Phôi laser', key: '1', icon: <Cog className="w-4 h-4" /> },
  { type: 'BEAKER', label: 'Cốc đong', key: '2', icon: <FlaskConical className="w-4 h-4" /> },
  { type: 'TEST_TUBE', label: 'Ống nghiệm', key: '3', icon: <TestTube className="w-4 h-4" /> },
  { type: 'PIPETTE', label: 'Pipette', key: '4', icon: <Pipette className="w-4 h-4" /> },
  { type: 'CALIPER', label: 'Thước kẹp', key: '5', icon: <Ruler className="w-4 h-4" /> },
];

export function CatHandsDropdown() {
  const { cameraViewMode, mode, activeStationId, heldItem, setHeldItem } = useLabStore(
    useShallow((s) => ({
      cameraViewMode: s.cameraViewMode,
      mode: s.mode,
      activeStationId: s.activeStationId,
      heldItem: s.heldItem,
      setHeldItem: s.setHeldItem,
    }))
  );
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  // Quick 0-5 hotkeys active whenever Doraemon view is active
  useEffect(() => {
    if (cameraViewMode === 'free' || mode !== 'WALKING' || activeStationId !== null) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target instanceof HTMLElement && e.target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Escape' && isOpen) {
        e.preventDefault();
        setIsOpen(false);
      } else if (['Digit0', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].includes(e.code)) {
        const idx = parseInt(e.code.replace('Digit', ''), 10);
        if (idx >= 0 && idx < ITEMS.length) {
          setHeldItem(ITEMS[idx].type);
          sound.playClick();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cameraViewMode, mode, activeStationId, isOpen, setHeldItem]);

  // Visible only when Doraemon perspective is active (FPV / TPV)
  if (cameraViewMode === 'free' || mode !== 'WALKING' || activeStationId !== null) {
    return null;
  }

  const activeItem = ITEMS.find((i) => i.type === heldItem) || ITEMS[0];
  const isHolding = heldItem !== 'NONE';

  return (
    <div ref={menuRef} className="relative pointer-events-auto font-sans">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        data-testid="cat-hands-trigger"
        className={`w-9 h-9 rounded-full lab-pill flex items-center justify-center transition-all duration-150 ${
          isHolding
            ? 'text-lab-accent border-lab-accent/50 bg-lab-accent/15'
            : 'text-slate-300 hover:text-white hover:border-white/20'
        }`}
        title={`Dụng cụ: ${activeItem.label} [Phím 0–5]`}
        aria-label="Chọn dụng cụ cầm tay (0-5)"
        aria-expanded={isOpen}
      >
        {activeItem.icon}
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-44 lab-glass rounded-2xl p-1.5 z-50">
          {ITEMS.map((item) => {
            const isActive = heldItem === item.type;
            return (
              <button
                key={item.type}
                type="button"
                onClick={() => {
                  setHeldItem(item.type);
                  setIsOpen(false);
                }}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs transition-colors ${
                  isActive
                    ? 'bg-lab-accent/20 text-white border border-lab-accent/40'
                    : 'text-slate-300 border border-transparent hover:text-white hover:bg-white/[0.06]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span className={isActive ? 'text-lab-accent' : 'text-lab-muted'}>{item.icon}</span>
                  <span>{item.label}</span>
                </span>
                <span className="text-[10px] font-mono tabular-nums text-lab-muted">{item.key}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
