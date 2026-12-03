import * as THREE from 'three';

export interface InstanceTransform {
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  color?: string | number;
}

const geometryCache = new Map<string, THREE.BufferGeometry>();
const materialCache = new Map<string, THREE.Material>();

const _dummy = new THREE.Object3D();
const _tempColor = new THREE.Color();

function getOrCreateGeometry<T extends THREE.BufferGeometry>(
  key: string,
  factory: () => T
): T {
  const existing = geometryCache.get(key);
  if (existing) {
    return existing as T;
  }
  const created = factory();
  geometryCache.set(key, created);
  return created;
}

export function getSharedBoxGeometry(
  width: number,
  height: number,
  depth: number
): THREE.BoxGeometry {
  const key = `box:${width}:${height}:${depth}`;
  return getOrCreateGeometry(key, () => new THREE.BoxGeometry(width, height, depth));
}

export function getSharedCylinderGeometry(
  radiusTop: number,
  radiusBottom: number,
  height: number,
  radialSegments = 16
): THREE.CylinderGeometry {
  const key = `cyl:${radiusTop}:${radiusBottom}:${height}:${radialSegments}`;
  return getOrCreateGeometry(
    key,
    () => new THREE.CylinderGeometry(radiusTop, radiusBottom, height, radialSegments)
  );
}

export function getSharedSphereGeometry(
  radius: number,
  widthSegments = 16,
  heightSegments = 12
): THREE.SphereGeometry {
  const key = `sph:${radius}:${widthSegments}:${heightSegments}`;
  return getOrCreateGeometry(
    key,
    () => new THREE.SphereGeometry(radius, widthSegments, heightSegments)
  );
}

export function getSharedTorusGeometry(
  radius: number,
  tube: number,
  radialSegments = 8,
  tubularSegments = 24,
  arc = Math.PI * 2
): THREE.TorusGeometry {
  const key = `torus:${radius}:${tube}:${radialSegments}:${tubularSegments}:${arc.toFixed(4)}`;
  return getOrCreateGeometry(
    key,
    () => new THREE.TorusGeometry(radius, tube, radialSegments, tubularSegments, arc)
  );
}

export function getSharedPlaneGeometry(
  width: number,
  height: number
): THREE.PlaneGeometry {
  const key = `plane:${width}:${height}`;
  return getOrCreateGeometry(key, () => new THREE.PlaneGeometry(width, height));
}

export function getSharedStandardMaterial(
  key: string,
  params: THREE.MeshStandardMaterialParameters
): THREE.MeshStandardMaterial {
  const existing = materialCache.get(key);
  if (existing && existing instanceof THREE.MeshStandardMaterial) {
    return existing;
  }
  const mat = new THREE.MeshStandardMaterial(params);
  materialCache.set(key, mat);
  return mat;
}

export function getSharedBasicMaterial(
  key: string,
  params: THREE.MeshBasicMaterialParameters
): THREE.MeshBasicMaterial {
  const existing = materialCache.get(key);
  if (existing && existing instanceof THREE.MeshBasicMaterial) {
    return existing;
  }
  const mat = new THREE.MeshBasicMaterial(params);
  materialCache.set(key, mat);
  return mat;
}

export function getSharedLineBasicMaterial(
  key: string,
  params: THREE.LineBasicMaterialParameters
): THREE.LineBasicMaterial {
  const existing = materialCache.get(key);
  if (existing && existing instanceof THREE.LineBasicMaterial) {
    return existing;
  }
  const mat = new THREE.LineBasicMaterial(params);
  materialCache.set(key, mat);
  return mat;
}

/**
 * Populates matrices (and optional per-instance colors) on an InstancedMesh and
 * refreshes its bounding sphere so frustum culling stays accurate.
 */
export function setInstanceTransforms(
  mesh: THREE.InstancedMesh | null,
  transforms: readonly InstanceTransform[]
): void {
  if (!mesh) return;
  const count = Math.min(mesh.count, transforms.length);
  let hasInstanceColors = false;

  for (let i = 0; i < count; i++) {
    const t = transforms[i];
    _dummy.position.set(t.position[0], t.position[1], t.position[2]);
    if (t.rotation) {
      _dummy.rotation.set(t.rotation[0], t.rotation[1], t.rotation[2]);
    } else {
      _dummy.rotation.set(0, 0, 0);
    }
    if (t.scale) {
      _dummy.scale.set(t.scale[0], t.scale[1], t.scale[2]);
    } else {
      _dummy.scale.set(1, 1, 1);
    }
    _dummy.updateMatrix();
    mesh.setMatrixAt(i, _dummy.matrix);

    if (t.color !== undefined) {
      _tempColor.set(t.color);
      mesh.setColorAt(i, _tempColor);
      hasInstanceColors = true;
    }
  }

  mesh.instanceMatrix.needsUpdate = true;
  if (hasInstanceColors && mesh.instanceColor) {
    mesh.instanceColor.needsUpdate = true;
  }
  mesh.computeBoundingSphere();
}

export function disposeObject3DResources(root: THREE.Object3D | null): void {
  if (!root) return;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !isSharedGeometry(mesh.geometry)) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      for (const m of mat) {
        if (m && !isSharedMaterial(m)) {
          m.dispose();
        }
      }
    } else if (mat && !isSharedMaterial(mat)) {
      mat.dispose();
    }
  });
}

function isSharedGeometry(geo: THREE.BufferGeometry): boolean {
  for (const cached of geometryCache.values()) {
    if (cached === geo) return true;
  }
  return false;
}

function isSharedMaterial(mat: THREE.Material): boolean {
  for (const cached of materialCache.values()) {
    if (cached === mat) return true;
  }
  return false;
}

export function getSharedResourceStats(): { geometries: number; materials: number } {
  return {
    geometries: geometryCache.size,
    materials: materialCache.size,
  };
}

export function disposeSharedThreeResources(): void {
  for (const geo of geometryCache.values()) {
    geo.dispose();
  }
  geometryCache.clear();

  for (const mat of materialCache.values()) {
    mat.dispose();
  }
  materialCache.clear();
}
