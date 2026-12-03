import React, { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Text } from '@react-three/drei';
import * as THREE from 'three';
import { AlertTriangle, ArrowUpRight, Box, CheckCircle2, Move3d } from 'lucide-react';
import { useLabStore } from '../../../store/useLabStore';
import { MaterialType, resolveMaterialItem } from '../../../data/materialsConfig';
import { Point2D, computeBoundingBox } from '../../../data/vectorDesigns';
import { ProcessMode } from '../../../types/lab';

function isStrokeClosed(stroke: Point2D[], tolerance = 0.12): boolean {
  if (!stroke || stroke.length < 3) return false;
  const p0 = stroke[0];
  const p1 = stroke[stroke.length - 1];
  return Math.hypot(p0[0] - p1[0], p0[1] - p1[1]) < tolerance;
}

function computeStrokeArea(stroke: Point2D[]): number {
  let area = 0;
  for (let i = 0; i < stroke.length - 1; i++) {
    area += stroke[i][0] * stroke[i + 1][1] - stroke[i + 1][0] * stroke[i][1];
  }
  return Math.abs(area) / 2;
}

function makeRoundedBadgePath(
  cx: number,
  cy: number,
  width: number,
  height: number,
  radius: number
): Point2D[] {
  const path: Point2D[] = [];
  const rx = Math.min(radius, width / 2, height / 2);
  const steps = 6;
  const x0 = cx - width / 2;
  const y0 = cy - height / 2;
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI / 2 + (i / steps) * (Math.PI / 2);
    path.push([x0 + width - rx + Math.cos(a) * rx, y0 + rx + Math.sin(a) * rx]);
  }
  for (let i = 0; i <= steps; i++) {
    const a = 0 + (i / steps) * (Math.PI / 2);
    path.push([x0 + width - rx + Math.cos(a) * rx, y0 + height - rx + Math.sin(a) * rx]);
  }
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI / 2 + (i / steps) * (Math.PI / 2);
    path.push([x0 + rx + Math.cos(a) * rx, y0 + height - rx + Math.sin(a) * rx]);
  }
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI + (i / steps) * (Math.PI / 2);
    path.push([x0 + rx + Math.cos(a) * rx, y0 + rx + Math.sin(a) * rx]);
  }
  return path;
}

function buildCutoutMeshes(
  toolpaths: Point2D[][],
  scale: number,
  scaleY: number,
  isWafer: boolean,
  isCutMode: boolean
) {
  try {
    const closedStrokes: Point2D[][] = [];
    toolpaths.forEach((st) => {
      if (isStrokeClosed(st)) {
        closedStrokes.push(st);
      }
    });

    let outerContour: Point2D[] | null = null;
    const innerHoles: Point2D[][] = [];

    if (closedStrokes.length > 0) {
      closedStrokes.sort((a, b) => computeStrokeArea(b) - computeStrokeArea(a));
      outerContour = closedStrokes[0];
      for (let i = 1; i < closedStrokes.length; i++) {
        innerHoles.push(closedStrokes[i]);
      }
    }

    if (!outerContour || outerContour.length < 3) {
      let minX = Infinity,
        maxX = -Infinity,
        minY = Infinity,
        maxY = -Infinity;
      toolpaths.forEach((st) => {
        st.forEach(([x, y]) => {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        });
      });
      if (minX === Infinity) {
        minX = -0.4;
        maxX = 0.4;
        minY = -0.3;
        maxY = 0.3;
      }
      const w = (maxX - minX) * 1.15 + 0.12;
      const h = (maxY - minY) * 1.25 + 0.12;
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      outerContour = makeRoundedBadgePath(cx, cy, w, h, 0.08);
    }

    const partShape = new THREE.Shape();
    outerContour.forEach(([x, y], idx) => {
      const sx = x * scale;
      const sy = y * scaleY;
      if (idx === 0) partShape.moveTo(sx, sy);
      else partShape.lineTo(sx, sy);
    });
    partShape.closePath();

    innerHoles.forEach((holeStroke) => {
      const holePath = new THREE.Path();
      holeStroke.forEach(([x, y], idx) => {
        const hx = x * scale;
        const hy = y * scaleY;
        if (idx === 0) holePath.moveTo(hx, hy);
        else holePath.lineTo(hx, hy);
      });
      holePath.closePath();
      partShape.holes.push(holePath);
    });

    const partGeometry = new THREE.ExtrudeGeometry(partShape, {
      depth: 0.076,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 2,
    });
    partGeometry.translate(0, 0, -0.038);

    const plateShape = new THREE.Shape();
    if (isWafer) {
      plateShape.absarc(0, 0, 1.2, 0, Math.PI * 2, false);
    } else {
      plateShape.moveTo(-1.2, -0.8);
      plateShape.lineTo(1.2, -0.8);
      plateShape.lineTo(1.2, 0.8);
      plateShape.lineTo(-1.2, 0.8);
      plateShape.closePath();
    }

    if (isCutMode) {
      const plateHole = new THREE.Path();
      outerContour.forEach(([x, y], idx) => {
        const sx = x * scale;
        const sy = y * scaleY;
        if (idx === 0) plateHole.moveTo(sx, sy);
        else plateHole.lineTo(sx, sy);
      });
      plateHole.closePath();
      plateShape.holes.push(plateHole);
    }

    const plateGeometry = new THREE.ExtrudeGeometry(plateShape, {
      depth: 0.08,
      bevelEnabled: !isWafer,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 2,
    });
    plateGeometry.translate(0, 0, -0.04);

    return { partGeometry, plateGeometry, outerContour };
  } catch (err) {
    console.error('buildCutoutMeshes error, falling back to box geometries:', err);
    return {
      partGeometry: new THREE.BoxGeometry(0.8, 0.076, 0.5),
      plateGeometry: new THREE.BoxGeometry(2.4, 0.08, 1.6),
      outerContour: [
        [-0.4, -0.25],
        [0.4, -0.25],
        [0.4, 0.25],
        [-0.4, 0.25],
        [-0.4, -0.25],
      ] as Point2D[],
    };
  }
}

function Specimen3DObject() {
  const lastProcessedJob = useLabStore((state) => state.lastProcessedJob);
  const selectedMaterial = useLabStore((state) => state.selectedMaterial);
  const customMaterials = useLabStore((state) => state.customMaterials);
  const currentToolpaths = useLabStore((state) => state.currentToolpaths);
  const currentDesignName = useLabStore((state) => state.currentDesignName);
  const cutProgress = useLabStore((state) => state.cutProgress);
  const processMode = useLabStore((state) => state.processMode);
  const isPartDetached = useLabStore((state) => state.isPartDetached);

  const effectiveMaterial = (lastProcessedJob ? lastProcessedJob.material : selectedMaterial) as MaterialType;
  const effectiveProcessMode = lastProcessedJob ? lastProcessedJob.processMode : processMode;

  const matConfig = resolveMaterialItem(effectiveMaterial, customMaterials);
  const isWafer = effectiveMaterial === 'SILICON';

  const scale = isWafer ? 0.9 : 1.0;
  const scaleY = isWafer ? 1 : 0.65;
  const isCut = effectiveProcessMode === 'CUT' || effectiveProcessMode === 'through-cut';

  const bbox = useMemo(() => computeBoundingBox(currentToolpaths), [currentToolpaths]);

  const { partGeometry, plateGeometry, outerContour } = useMemo(
    () => buildCutoutMeshes(currentToolpaths, scale, scaleY, isWafer, isCut),
    [currentToolpaths, scale, scaleY, isWafer, isCut]
  );

  useEffect(() => {
    return () => {
      partGeometry?.dispose();
      plateGeometry?.dispose();
    };
  }, [partGeometry, plateGeometry]);

  const liftGroupRef = useRef<THREE.Group>(null);
  const liftY = useRef(0);

  const isCutSuccess = isCut ? (lastProcessedJob ? lastProcessedJob.isCutThrough : true) : true;

  useFrame((_, delta) => {
    const targetY = isCut && isCutSuccess && isPartDetached ? 0.38 : 0;
    liftY.current = THREE.MathUtils.damp(liftY.current, targetY, 8, delta);
    if (liftGroupRef.current) {
      liftGroupRef.current.position.y = liftY.current;
    }
  });

  const kerfColor =
    selectedMaterial === 'WOOD'
      ? '#3b1c06'
      : selectedMaterial === 'ACRYLIC'
      ? '#38bdf8'
      : selectedMaterial === 'STEEL'
      ? '#f59e0b'
      : selectedMaterial === 'ALUMINUM'
      ? '#f8fafc'
      : selectedMaterial === 'GLASS'
      ? '#e2e8f0'
      : '#c084fc';

  return (
    <group rotation={[0.4, -0.6, 0]}>
      <mesh castShadow receiveShadow geometry={plateGeometry} rotation={[-Math.PI / 2, 0, 0]}>
        <meshStandardMaterial
          color={matConfig.color}
          metalness={matConfig.metalness}
          roughness={matConfig.roughness}
          transparent={matConfig.transparent}
          opacity={matConfig.opacity}
        />
      </mesh>

      {isCut && (
        <group position={[0, -0.045, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <mesh receiveShadow>
            <planeGeometry args={[2.38, 1.58]} />
            <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.4} />
          </mesh>
          <gridHelper args={[2.2, 22, '#475569', '#334155']} rotation={[Math.PI / 2, 0, 0]} />
        </group>
      )}

      <group position={[0, isWafer ? -1.02 : -0.72, 0.042]} rotation={[-Math.PI / 2, 0, 0]}>
        <Suspense fallback={null}>
          <Text fontSize={0.05} color={kerfColor} anchorX="center" anchorY="bottom">
            {`G-CODE: ${currentDesignName.toUpperCase()} • ${
              isCut ? 'CẮT XUYÊN' : 'KHẮC MẶT'
            } • ${cutProgress >= 100 ? '100% PASS' : `${cutProgress.toFixed(0)}%`}`}
          </Text>
        </Suspense>
      </group>

      {isCut ? (
        <group ref={liftGroupRef}>
          <mesh castShadow receiveShadow geometry={partGeometry} rotation={[-Math.PI / 2, 0, 0]}>
            <meshStandardMaterial
              color={matConfig.color}
              metalness={matConfig.metalness}
              roughness={matConfig.roughness}
              transparent={matConfig.transparent}
              opacity={matConfig.opacity}
            />
          </mesh>

          <group rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0.039]}>
            <line>
              <bufferGeometry>
                <bufferAttribute
                  attach="attributes-position"
                  args={[
                    new Float32Array(outerContour.flatMap(([px, py]) => [px * scale, py * scaleY, 0.001])),
                    3,
                  ]}
                />
              </bufferGeometry>
              <lineBasicMaterial color={kerfColor} linewidth={3} />
            </line>
          </group>

          <group position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            {currentToolpaths.map((stroke, sIdx) => {
              if (stroke.length < 2) return null;
              const pointsFlat: number[] = [];
              stroke.forEach(([px, py]) => {
                pointsFlat.push(px * scale, py * scaleY, 0.001);
              });
              return (
                <line key={`inspect-stroke-${sIdx}`}>
                  <bufferGeometry>
                    <bufferAttribute attach="attributes-position" args={[new Float32Array(pointsFlat), 3]} />
                  </bufferGeometry>
                  <lineBasicMaterial color={kerfColor} linewidth={3.0} />
                </line>
              );
            })}
          </group>

          {isPartDetached && (
            <group position={[bbox.centerX * scale, 0.16, -bbox.centerY * scaleY]}>
              <Suspense fallback={null}>
                <Text fontSize={0.055} color="#38bdf8" anchorX="center" anchorY="middle">
                  CHI TIẾT CẮT RỜI
                </Text>
              </Suspense>
            </group>
          )}
        </group>
      ) : (
        <group position={[0, isWafer ? 0.022 : 0.042, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          {currentToolpaths.map((stroke, sIdx) => {
            if (stroke.length < 2) return null;
            const pointsFlat: number[] = [];
            stroke.forEach(([px, py]) => {
              pointsFlat.push(px * scale, py * scaleY, 0.001);
            });
            return (
              <line key={`inspect-engrave-stroke-${sIdx}`}>
                <bufferGeometry>
                  <bufferAttribute attach="attributes-position" args={[new Float32Array(pointsFlat), 3]} />
                </bufferGeometry>
                <lineBasicMaterial color={kerfColor} linewidth={2.0} />
              </line>
            );
          })}
        </group>
      )}

      {isCut && isPartDetached && (
        <group>
          {[
            [bbox.minX * scale, -bbox.minY * scaleY],
            [bbox.maxX * scale, -bbox.minY * scaleY],
            [bbox.maxX * scale, -bbox.maxY * scaleY],
            [bbox.minX * scale, -bbox.maxY * scaleY],
          ].map(([gx, gz], gIdx) => (
            <line key={`guide-${gIdx}`}>
              <bufferGeometry>
                <bufferAttribute
                  attach="attributes-position"
                  args={[new Float32Array([gx, 0.04, gz, gx, 0.38, gz]), 3]}
                />
              </bufferGeometry>
              <lineDashedMaterial color="#06b6d4" dashSize={0.03} gapSize={0.02} linewidth={1.5} />
            </line>
          ))}
        </group>
      )}
    </group>
  );
}

export function downloadSpecimenSvg(paths: Point2D[][], designName: string, mode: ProcessMode) {
  let pathData = '';
  paths.forEach((stroke) => {
    if (stroke.length < 2) return;
    stroke.forEach(([x, y], idx) => {
      const px = (x * 360).toFixed(2);
      const py = (-y * 360).toFixed(2);
      pathData += idx === 0 ? `M ${px} ${py} ` : `L ${px} ${py} `;
    });
  });

  const isCut = mode === 'CUT' || mode === 'through-cut';
  const svgContent = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="-400 -400 800 800" width="800" height="800">
  <title>${designName} - ${mode}</title>
  <rect x="-400" y="-400" width="800" height="800" fill="#0b1329" rx="20" />
  <rect x="-350" y="-280" width="700" height="560" fill="none" stroke="#1e293b" stroke-dasharray="6 6" rx="8" />
  <path d="${pathData}" fill="none" stroke="${isCut ? '#f59e0b' : '#06b6d4'}" stroke-width="${isCut ? '4' : '2'}" stroke-linecap="round" stroke-linejoin="round" />
  <text x="0" y="360" font-family="monospace" font-size="16" fill="#94a3b8" text-anchor="middle">MODE: ${mode} | ${designName}</text>
</svg>`;

  const blob = new Blob([svgContent], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${designName.replace(/[^a-zA-Z0-9_-]/g, '_')}_${String(mode).toLowerCase()}.svg`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

interface Specimen3DViewerProps {
  isCut: boolean;
  isCutSuccess: boolean;
  actualDepth: number;
  targetThickness: number;
  cutPercentage: number;
  isPartDetached: boolean;
  onToggleDetach: () => void;
}

export const Specimen3DViewer: React.FC<Specimen3DViewerProps> = ({
  isCut,
  isCutSuccess,
  actualDepth,
  targetThickness,
  cutPercentage,
  isPartDetached,
  onToggleDetach,
}) => {
  return (
    <div className="w-full h-full min-h-[340px] relative bg-gradient-to-b from-slate-950 to-slate-900">
      <Canvas camera={{ position: [0, 1.8, 2.8], fov: 45 }} className="w-full h-full cursor-grab active:cursor-grabbing">
        <ambientLight intensity={1.2} />
        <directionalLight position={[3, 5, 2]} intensity={2.0} castShadow />
        <directionalLight position={[-3, -2, -2]} intensity={0.6} color="#06b6d4" />
        <pointLight position={[0, 2, 0]} intensity={1.0} color="#a855f7" />
        <Specimen3DObject />
        <OrbitControls
          enablePan={false}
          minDistance={1.2}
          maxDistance={4.2}
          autoRotate={!isPartDetached}
          autoRotateSpeed={0.8}
        />
      </Canvas>

      <div className="absolute bottom-3 left-3 flex items-center space-x-2 px-3 py-1.5 rounded-lg bg-slate-900/80 backdrop-blur-md border border-slate-700 text-[11px] text-slate-300 pointer-events-none">
        <Move3d className="w-3.5 h-3.5 text-lab-cyan animate-pulse" />
        <span>Rê chuột xoay 360° • Cuộn chuột phóng to</span>
      </div>

      {isCut && (
        <div className="absolute top-3 left-3 z-10">
          <button
            onClick={onToggleDetach}
            className={`flex items-center space-x-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all shadow-xl active:scale-95 border ${
              !isCutSuccess
                ? 'bg-rose-950/80 hover:bg-rose-900 border-rose-600/80 text-rose-300 shadow-rose-950/60'
                : isPartDetached
                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-300 shadow-amber-950/60'
                : 'bg-lab-cyan hover:bg-cyan-400 text-slate-950 border-cyan-300 shadow-cyan-950/60 animate-bounce'
            }`}
            title={
              !isCutSuccess
                ? `Chi tiết bị dính kẹt (độ sâu ${actualDepth}mm / ${targetThickness}mm).`
                : 'Nhấn phím Space hoặc X để nhấc rời / lắp lại'
            }
          >
            {!isCutSuccess ? (
              <>
                <AlertTriangle className="w-4 h-4 text-rose-400" />
                <span>Dính Kẹt (Cắt Chưa Đứt {cutPercentage}%)</span>
              </>
            ) : isPartDetached ? (
              <>
                <Box className="w-4 h-4" />
                <span>Lắp Lại Vào Phôi [Space]</span>
              </>
            ) : (
              <>
                <ArrowUpRight className="w-4 h-4" />
                <span>Nhấc Rời Chi Tiết [Space]</span>
              </>
            )}
          </button>
        </div>
      )}

      <div className="absolute top-3 right-3 px-2.5 py-1 rounded-md bg-slate-950/80 border border-slate-800 text-[10px] font-mono text-emerald-400 flex items-center space-x-1">
        <CheckCircle2 className="w-3 h-3" />
        <span>Buồng kiểm định Metrology</span>
      </div>
    </div>
  );
};
