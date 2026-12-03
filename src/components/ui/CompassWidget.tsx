import React, { useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Layers } from 'lucide-react';
import { useLabStore } from '../../store/useLabStore';

export function CompassWidget() {
  const { cameraHeading, playerElevation, currentFloor, mode, isCompassVisible } = useLabStore(
    useShallow((s) => ({
      cameraHeading: s.cameraHeading,
      playerElevation: s.playerElevation,
      currentFloor: s.currentFloor,
      mode: s.mode,
      isCompassVisible: s.isCompassVisible,
    }))
  );

  const cardinalShort = useMemo(() => {
    const deg = (cameraHeading + 360) % 360;
    if (deg >= 337.5 || deg < 22.5) return 'N';
    if (deg >= 22.5 && deg < 67.5) return 'NE';
    if (deg >= 67.5 && deg < 112.5) return 'E';
    if (deg >= 112.5 && deg < 157.5) return 'SE';
    if (deg >= 157.5 && deg < 202.5) return 'S';
    if (deg >= 202.5 && deg < 247.5) return 'SW';
    if (deg >= 247.5 && deg < 292.5) return 'W';
    return 'NW';
  }, [cameraHeading]);

  if (!isCompassVisible || mode !== 'WALKING') return null;

  return (
    <div
      data-testid="compass-widget"
      className="lab-glass px-3 py-2 rounded-2xl flex items-center gap-3 pointer-events-auto select-none mt-1.5"
    >
      {/* Compact Rotating SVG Compass Rose */}
      <div className="relative w-11 h-11 flex items-center justify-center flex-shrink-0">
        <div className="absolute inset-0 rounded-full border border-white/[0.08] bg-lab-bg/70" />
        <div className="absolute top-0.5 left-1/2 -translate-x-1/2 z-20">
          <div className="w-0 h-0 border-l-[3px] border-l-transparent border-r-[3px] border-r-transparent border-t-[5px] border-t-lab-accent" />
        </div>
        <div
          className="absolute inset-1 rounded-full transition-transform duration-75 ease-out"
          style={{ transform: `rotate(${-cameraHeading}deg)` }}
        >
          <svg viewBox="0 0 100 100" className="w-full h-full">
            <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(148,163,184,0.22)" strokeWidth="1" strokeDasharray="2 3" />
            <polygon points="50,14 46,30 54,30" fill="#22b8cf" />
            <polygon points="50,86 47,70 53,70" fill="#f59e0b" opacity="0.75" />
            <text x="50" y="24" textAnchor="middle" fill="#22b8cf" fontSize="11" fontWeight="bold" fontFamily="JetBrains Mono, monospace">N</text>
            <text x="82" y="53" textAnchor="middle" fill="#cbd5e1" fontSize="9" fontWeight="bold" fontFamily="JetBrains Mono, monospace">E</text>
            <text x="50" y="80" textAnchor="middle" fill="#f59e0b" fontSize="9" fontWeight="bold" fontFamily="JetBrains Mono, monospace">S</text>
            <text x="18" y="53" textAnchor="middle" fill="#cbd5e1" fontSize="9" fontWeight="bold" fontFamily="JetBrains Mono, monospace">W</text>
          </svg>
        </div>
        <div className="w-1.5 h-1.5 rounded-full bg-lab-accent/80 z-10" />
      </div>

      {/* Numeric Heading & Elevation */}
      <div className="flex flex-col font-mono tabular-nums">
        <div className="flex items-baseline gap-1.5">
          <span className="text-sm font-semibold text-white">
            {String(cameraHeading).padStart(3, '0')}°
          </span>
          <span className="text-xs font-semibold text-lab-accent">{cardinalShort}</span>
        </div>
        <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-lab-muted">
          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white/[0.06] text-slate-200">
            <Layers className="w-2.5 h-2.5 text-lab-accent" />
            T{currentFloor}
          </span>
          <span>+{playerElevation.toFixed(1)}m</span>
        </div>
      </div>
    </div>
  );
}
