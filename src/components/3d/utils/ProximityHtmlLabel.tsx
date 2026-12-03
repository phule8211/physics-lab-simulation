import React, { useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';

export type ProximityAccentColor = 'cyan' | 'emerald' | 'rose' | 'amber' | 'violet';

const ACCENT_STYLES: Record<ProximityAccentColor, { border: string; icon: string; status: string }> = {
  cyan: {
    border: 'border-cyan-400/35 hover:border-cyan-300/60',
    icon: 'text-cyan-300',
    status: 'text-cyan-300',
  },
  emerald: {
    border: 'border-emerald-400/35 hover:border-emerald-300/60',
    icon: 'text-emerald-300',
    status: 'text-emerald-300',
  },
  rose: {
    border: 'border-rose-400/45 hover:border-rose-300/70',
    icon: 'text-rose-300',
    status: 'text-rose-300',
  },
  amber: {
    border: 'border-amber-400/35 hover:border-amber-300/60',
    icon: 'text-amber-300',
    status: 'text-amber-300',
  },
  violet: {
    border: 'border-violet-400/35 hover:border-violet-300/60',
    icon: 'text-violet-300',
    status: 'text-violet-300',
  },
};

export interface UseProximityVisibilityOptions {
  maxDistance?: number;
  forceVisible?: boolean;
  hidden?: boolean;
}

/**
 * Computes threshold-crossed visibility with exit hysteresis to prevent flicker.
 */
export function computeNextProximityVisible({
  distance,
  wasVisible,
  maxDistance = 3.2,
  forceVisible = false,
  hidden = false,
}: {
  distance: number;
  wasVisible: boolean;
  maxDistance?: number;
  forceVisible?: boolean;
  hidden?: boolean;
}): boolean {
  if (hidden) return false;
  if (forceVisible) return true;
  const threshold = wasVisible ? maxDistance + 0.25 : maxDistance;
  return distance <= threshold;
}

/**
 * Tracks camera distance to a 3D anchor and flips React state strictly on
 * threshold crossings (with subtle hysteresis) to eliminate per-frame re-renders.
 */
export function useProximityVisibility(
  anchorRef: React.RefObject<THREE.Object3D | null>,
  {
    maxDistance = 3.2,
    forceVisible = false,
    hidden = false,
  }: UseProximityVisibilityOptions = {}
): boolean {
  const worldPos = useRef(new THREE.Vector3());
  const inRangeRef = useRef(false);
  const [inRange, setInRange] = useState(false);

  useFrame(({ camera }) => {
    if (hidden) {
      if (inRangeRef.current) {
        inRangeRef.current = false;
        setInRange(false);
      }
      return;
    }

    if (!anchorRef.current) return;
    anchorRef.current.getWorldPosition(worldPos.current);
    const dist = camera.position.distanceTo(worldPos.current);
    const next = computeNextProximityVisible({
      distance: dist,
      wasVisible: inRangeRef.current,
      maxDistance,
      forceVisible: false,
      hidden: false,
    });
    if (next !== inRangeRef.current) {
      inRangeRef.current = next;
      setInRange(next);
    }
  });

  if (hidden) return false;
  return forceVisible || inRange;
}

export interface ProximityGroupProps {
  position?: [number, number, number];
  maxDistance?: number;
  forceVisible?: boolean;
  hidden?: boolean;
  children: React.ReactNode;
}

/**
 * Conditionally renders 3D child nodes only when the camera is within maxDistance
 * or when forceVisible is true.
 */
export function ProximityGroup({
  position = [0, 0, 0],
  maxDistance = 3.2,
  forceVisible = false,
  hidden = false,
  children,
}: ProximityGroupProps) {
  const groupRef = useRef<THREE.Group>(null);
  const visible = useProximityVisibility(groupRef, { maxDistance, forceVisible, hidden });

  return (
    <group ref={groupRef} position={position}>
      {visible ? children : null}
    </group>
  );
}

export interface ProximityHtmlLabelProps {
  position?: [number, number, number];
  maxDistance?: number;
  hovered?: boolean;
  hidden?: boolean;
  distanceFactor?: number;
  icon?: React.ReactNode;
  label: string;
  status?: string;
  accentColor?: ProximityAccentColor;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
}

/**
 * Renders a compact 1-line glass pill HTML overlay anchored in 3D space strictly
 * when the camera approaches within `maxDistance` (default 3.2m) or on hover.
 */
export function ProximityHtmlLabel({
  position = [0, 0, 0],
  maxDistance = 3.2,
  hovered = false,
  hidden = false,
  distanceFactor = 7,
  icon,
  label,
  status,
  accentColor = 'cyan',
  onClick,
}: ProximityHtmlLabelProps) {
  const anchorRef = useRef<THREE.Group>(null);
  const visible = useProximityVisibility(anchorRef, {
    maxDistance,
    forceVisible: hovered,
    hidden,
  });

  const accent = ACCENT_STYLES[accentColor];

  return (
    <group ref={anchorRef} position={position}>
      {visible && (
        <Html center distanceFactor={distanceFactor} style={{ pointerEvents: 'none' }}>
          <div
            onClick={onClick}
            className={`pointer-events-auto select-none transition-colors duration-150 ${
              onClick ? 'cursor-pointer' : ''
            }`}
          >
            <div
              className={`px-2.5 py-1 rounded-full bg-slate-950/85 backdrop-blur-md border shadow-lg flex items-center gap-1.5 whitespace-nowrap text-[12px] font-sans font-medium leading-none text-slate-100 ${accent.border}`}
            >
              {icon && <span className={`flex items-center flex-shrink-0 ${accent.icon}`}>{icon}</span>}
              <span className="text-white">{label}</span>
              {status && (
                <>
                  <span className="text-slate-500">•</span>
                  <span className={`font-mono tabular-nums text-[11px] ${accent.status}`}>
                    {status}
                  </span>
                </>
              )}
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}
