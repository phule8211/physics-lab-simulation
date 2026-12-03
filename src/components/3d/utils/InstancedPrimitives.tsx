import React, { useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import { InstanceTransform, setInstanceTransforms } from './sharedThreeResources';

export interface InstancedPrimitivesProps {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  transforms: readonly InstanceTransform[];
  castShadow?: boolean;
  receiveShadow?: boolean;
  frustumCulled?: boolean;
}

/**
 * Reusable R3F InstancedMesh wrapper backed by cached BufferGeometry + Material.
 * Collapses N identical static/semi-static meshes into 1 WebGL draw call.
 */
export function InstancedPrimitives({
  geometry,
  material,
  transforms,
  castShadow = false,
  receiveShadow = false,
  frustumCulled = false,
}: InstancedPrimitivesProps) {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    setInstanceTransforms(meshRef.current, transforms);
  }, [transforms]);

  if (transforms.length === 0) return null;

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, transforms.length]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
      frustumCulled={frustumCulled}
    />
  );
}
