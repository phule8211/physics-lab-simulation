import React, { useMemo } from 'react';
import {
  EffectComposer,
  Bloom,
  Vignette,
  SMAA,
  N8AO,
} from '@react-three/postprocessing';
import { useLabStore } from '../../store/useLabStore';

export function PostProcessingEffects() {
  const graphicsQuality = useLabStore((state) => state.graphicsQuality);

  // In LOW mode (Cấu hình yếu / Siêu mượt):
  // Completely bypass EffectComposer to eliminate fullscreen render-target passes,
  // raymarching SSAO, and bloom downscale pyramids. Directly renders to screen buffer at 60 FPS.
  if (graphicsQuality === 'LOW') {
    return null;
  }

  // In MEDIUM mode (Cân bằng - Khuyên dùng):
  // Zero multisampling overhead, crisp selective HDR bloom (> 1.0 luminance so lasers & LEDs glow without white surface haze),
  // and subtle vignette. Smooth 60 FPS without GPU lag.
  if (graphicsQuality === 'MEDIUM') {
    return (
      <EffectComposer multisampling={0} enableNormalPass={false}>
        <Bloom
          intensity={0.55}
          luminanceThreshold={1.08}
          luminanceSmoothing={0.2}
          mipmapBlur={false}
        />
        <Vignette offset={0.2} darkness={0.32} />
      </EffectComposer>
    );
  }

  // In HIGH mode (Đồ họa cao):
  // N8AO contact shadows (halfRes), selective HDR bloom with mipmapBlur, subtle vignette, and SMAA.
  return (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      {/* 1. Next-Gen Contact Shadows & Deep Crevices (Half-resolution for optimal speed) */}
      <N8AO
        aoRadius={0.9}
        distanceFalloff={0.25}
        intensity={1.65}
        color="#020617"
        quality="low"
        halfRes
      />

      {/* 2. Selective Multi-Layer HDR Bloom (lasers & LEDs only, keeps white surfaces & 3D text crisp) */}
      <Bloom
        intensity={0.65}
        luminanceThreshold={1.05}
        luminanceSmoothing={0.22}
        mipmapBlur
      />

      {/* 3. Gentle Edge Vignette */}
      <Vignette offset={0.18} darkness={0.36} />

      {/* 4. Subpixel Morphological Anti-Aliasing */}
      <SMAA />
    </EffectComposer>
  );
}
