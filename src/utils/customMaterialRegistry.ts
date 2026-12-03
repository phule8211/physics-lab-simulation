import {
  BUILTIN_MATERIAL_IDS,
  MaterialItem,
  buildMaterialInteractions,
} from '../data/materialsConfig';
import type {
  MaterialCategory,
  MaterialWavelengthAbsorption,
} from '../types/lab';

export const CUSTOM_MATERIALS_STORAGE_KEY = 'phanulab.customMaterials.v1';
export const CUSTOM_MATERIALS_JSON_SCHEMA = 'phanulab-custom-materials-v1';

export interface CustomMaterialDraft {
  id?: string;
  name: string;
  category: MaterialCategory;
  color: string;
  metalness: number;
  roughness: number;
  opacity: number;
  transparent: boolean;
  textureLabel: string;
  description: string;
  plateThicknessMm: number;
  densityKgM3: number;
  heatCapacityCp: number;
  thermalConductivityWPerMK: number;
  meltingPointC: number;
  vaporizationTempC: number;
  vaporizationEnergyJPerMm3: number;
  ablationThresholdFthJPerCm2: number;
  absorptionByWavelength: MaterialWavelengthAbsorption;
  clonedFromId?: string;
}

export interface MaterialValidationResult {
  ok: boolean;
  material?: MaterialItem;
  errors: string[];
}

export interface MaterialImportResult {
  ok: boolean;
  validMaterials: MaterialItem[];
  rejectedCount: number;
  errors: string[];
}

function isValidHexColor(color: unknown): color is string {
  return typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color.trim());
}

function checkFiniteInRange(
  val: unknown,
  label: string,
  min: number,
  max: number,
  errors: string[],
  inclusiveMin = true
): number | null {
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    errors.push(`${label} phải là số hữu hạn (không nhận NaN/Infinity).`);
    return null;
  }
  const minFailed = inclusiveMin ? val < min : val <= min;
  if (minFailed || val > max) {
    errors.push(
      inclusiveMin
        ? `${label} (${val}) nằm ngoài miền hợp lệ [${min}, ${max}].`
        : `${label} (${val}) nằm ngoài miền hợp lệ (${min}, ${max}].`
    );
    return null;
  }
  return val;
}

function slugifyMaterialId(name: string, preferredId?: string): string {
  const baseSource = preferredId && preferredId.trim().length > 0 ? preferredId : name;
  const normalized = baseSource
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  const core = normalized || 'MATERIAL';
  return core.startsWith('CUSTOM_') ? core.slice(0, 48) : `CUSTOM_${core.slice(0, 40)}`;
}

function resolveUniqueMaterialId(
  candidateId: string,
  disallowBuiltin: boolean,
  occupiedIds?: ReadonlySet<string>
): string {
  let base = candidateId;
  if (disallowBuiltin && (BUILTIN_MATERIAL_IDS as readonly string[]).includes(base)) {
    base = `CUSTOM_${base}`;
  }
  if (!occupiedIds || !occupiedIds.has(base)) {
    return base;
  }
  let suffix = 2;
  while (occupiedIds.has(`${base}_${suffix}`)) {
    suffix++;
  }
  return `${base}_${suffix}`;
}

/**
 * Validates raw user or JSON material payload and builds a safe, strictly typed MaterialItem.
 */
export function validateAndBuildCustomMaterial(
  raw: unknown,
  options?: {
    preserveIdIfCustom?: boolean;
    occupiedIds?: ReadonlySet<string>;
  }
): MaterialValidationResult {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['Dữ liệu vật liệu phải là một object JSON hợp lệ.'] };
  }

  const obj = raw as Record<string, unknown>;
  // Support both flat CustomMaterialDraft and exported MaterialItem (with nested physics)
  const physicsObj =
    obj.physics && typeof obj.physics === 'object' && !Array.isArray(obj.physics)
      ? (obj.physics as Record<string, unknown>)
      : obj;

  const rawName = typeof obj.name === 'string' ? obj.name.trim() : '';
  if (rawName.length < 2) {
    errors.push('Tên vật liệu phải có ít nhất 2 ký tự.');
  }

  const allowedCategories: readonly MaterialCategory[] = [
    'Phi kim hữu cơ',
    'Kim loại',
    'Vật liệu vô cơ / Bán dẫn',
  ];
  const category = allowedCategories.includes(obj.category as MaterialCategory)
    ? (obj.category as MaterialCategory)
    : (() => {
        errors.push('Nhóm vật liệu không hợp lệ.');
        return 'Phi kim hữu cơ' as MaterialCategory;
      })();

  const color = isValidHexColor(obj.color) ? obj.color.trim() : '#38bdf8';
  if (!isValidHexColor(obj.color)) {
    errors.push('Màu sắc hiển thị phải là mã hex hợp lệ (VD: #38bdf8).');
  }

  const metalness = checkFiniteInRange(obj.metalness ?? 0.1, 'Độ ánh kim (metalness)', 0, 1, errors) ?? 0.1;
  const roughness = checkFiniteInRange(obj.roughness ?? 0.5, 'Độ nhám bề mặt (roughness)', 0, 1, errors) ?? 0.5;
  const opacity = checkFiniteInRange(obj.opacity ?? 1.0, 'Độ đục (opacity)', 0.05, 1, errors) ?? 1.0;

  const plateThicknessMm =
    checkFiniteInRange(physicsObj.plateThicknessMm, 'Độ dày phôi (mm)', 0, 200, errors, false) ?? 1.0;
  const densityKgM3 =
    checkFiniteInRange(physicsObj.densityKgM3, 'Khối lượng riêng ρ (kg/m³)', 0, 30000, errors, false) ?? 1000;
  const heatCapacityCp =
    checkFiniteInRange(physicsObj.heatCapacityCp, 'Nhiệt dung riêng c_p (J/(kg·K))', 0, 20000, errors, false) ?? 1000;
  const thermalConductivityWPerMK =
    checkFiniteInRange(physicsObj.thermalConductivityWPerMK, 'Độ dẫn nhiệt k (W/(m·K))', 0, 5000, errors, false) ?? 1.0;
  const meltingPointC =
    checkFiniteInRange(physicsObj.meltingPointC, 'Nhiệt độ nóng chảy / phân hủy (°C)', 20, 6000, errors) ?? 200;
  const vaporizationTempC =
    checkFiniteInRange(physicsObj.vaporizationTempC, 'Nhiệt độ hóa hơi (°C)', 20, 10000, errors) ?? 400;

  if (
    typeof physicsObj.meltingPointC === 'number' &&
    typeof physicsObj.vaporizationTempC === 'number' &&
    Number.isFinite(meltingPointC) &&
    Number.isFinite(vaporizationTempC) &&
    vaporizationTempC < meltingPointC
  ) {
    errors.push('Nhiệt độ hóa hơi (°C) phải lớn hơn hoặc bằng nhiệt độ nóng chảy (°C).');
  }

  const vaporizationEnergyJPerMm3 =
    checkFiniteInRange(
      physicsObj.vaporizationEnergyJPerMm3,
      'Enthalpy bốc bay (J/mm³)',
      0,
      500,
      errors,
      false
    ) ?? 10;
  const ablationThresholdFthJPerCm2 =
    checkFiniteInRange(
      physicsObj.ablationThresholdFthJPerCm2,
      'Ngưỡng bốc bay F_th (J/cm²)',
      0,
      500,
      errors,
      false
    ) ?? 1.5;

  const absRaw = physicsObj.absorptionByWavelength;
  if (!absRaw || typeof absRaw !== 'object' || Array.isArray(absRaw)) {
    errors.push('Thiếu bảng hệ số hấp thụ theo bước sóng (355nm, 532nm, 1064nm, 10600nm).');
  }
  const absObj = (absRaw && typeof absRaw === 'object' ? absRaw : {}) as Record<string, unknown>;
  const nm355 = checkFiniteInRange(absObj.nm355, 'Hệ số hấp thụ A(355nm)', 0, 1, errors) ?? 0.5;
  const nm532 = checkFiniteInRange(absObj.nm532, 'Hệ số hấp thụ A(532nm)', 0, 1, errors) ?? 0.3;
  const nm1064 = checkFiniteInRange(absObj.nm1064, 'Hệ số hấp thụ A(1064nm)', 0, 1, errors) ?? 0.2;
  const nm10600 = checkFiniteInRange(absObj.nm10600, 'Hệ số hấp thụ A(10600nm)', 0, 1, errors) ?? 0.5;

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const preferredId = typeof obj.id === 'string' ? obj.id.trim() : undefined;
  let finalId: string;
  if (
    options?.preserveIdIfCustom &&
    preferredId &&
    !(BUILTIN_MATERIAL_IDS as readonly string[]).includes(preferredId)
  ) {
    finalId = slugifyMaterialId(rawName, preferredId);
  } else {
    const slug = slugifyMaterialId(rawName, preferredId);
    finalId = resolveUniqueMaterialId(slug, true, options?.occupiedIds);
  }

  const absorptionByWavelength: MaterialWavelengthAbsorption = {
    nm355: Number(nm355.toFixed(4)),
    nm532: Number(nm532.toFixed(4)),
    nm1064: Number(nm1064.toFixed(4)),
    nm10600: Number(nm10600.toFixed(4)),
  };

  const textureLabel =
    typeof obj.textureLabel === 'string' && obj.textureLabel.trim().length > 0
      ? obj.textureLabel.trim()
      : `${rawName} (${plateThicknessMm}mm)`;
  const description =
    typeof obj.description === 'string' && obj.description.trim().length > 0
      ? obj.description.trim()
      : `Vật liệu tùy chỉnh thuộc nhóm ${category} với ngưỡng bốc bay F_th = ${ablationThresholdFthJPerCm2} J/cm².`;

  const transparent = Boolean(obj.transparent ?? opacity < 0.99);

  const material: MaterialItem = {
    id: finalId,
    name: rawName,
    category,
    color,
    metalness,
    roughness,
    opacity,
    transparent,
    textureLabel,
    description,
    physics: {
      plateThicknessMm,
      densityKgM3,
      heatCapacityCp,
      thermalConductivityWPerMK,
      meltingPointC,
      vaporizationTempC,
      vaporizationEnergyJPerMm3,
      ablationThresholdFthJPerCm2,
      absorptionByWavelength,
    },
    interactions: buildMaterialInteractions(category, absorptionByWavelength, rawName),
    isCustom: true,
    clonedFromId: typeof obj.clonedFromId === 'string' ? obj.clonedFromId : undefined,
    updatedAt: typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : Date.now(),
  };

  return { ok: true, material, errors: [] };
}

export function createDraftFromMaterial(
  mat: MaterialItem,
  mode: 'clone' | 'edit'
): CustomMaterialDraft {
  return {
    id: mode === 'edit' ? mat.id : undefined,
    name: mode === 'clone' ? `${mat.name} (Bản sao)` : mat.name,
    category: mat.category,
    color: mat.color,
    metalness: mat.metalness,
    roughness: mat.roughness,
    opacity: mat.opacity,
    transparent: mat.transparent,
    textureLabel: mat.textureLabel,
    description: mat.description,
    plateThicknessMm: mat.physics.plateThicknessMm,
    densityKgM3: mat.physics.densityKgM3,
    heatCapacityCp: mat.physics.heatCapacityCp,
    thermalConductivityWPerMK: mat.physics.thermalConductivityWPerMK,
    meltingPointC: mat.physics.meltingPointC,
    vaporizationTempC: mat.physics.vaporizationTempC,
    vaporizationEnergyJPerMm3: mat.physics.vaporizationEnergyJPerMm3,
    ablationThresholdFthJPerCm2: mat.physics.ablationThresholdFthJPerCm2,
    absorptionByWavelength: { ...mat.physics.absorptionByWavelength },
    clonedFromId: mode === 'clone' ? mat.id : mat.clonedFromId,
  };
}

export function exportCustomMaterialsToJson(materials: readonly MaterialItem[]): string {
  const payload = {
    schema: CUSTOM_MATERIALS_JSON_SCHEMA,
    version: 1,
    exportedAt: new Date().toISOString(),
    materials: materials.map((m) => ({
      id: m.id,
      name: m.name,
      category: m.category,
      color: m.color,
      metalness: m.metalness,
      roughness: m.roughness,
      opacity: m.opacity,
      transparent: m.transparent,
      textureLabel: m.textureLabel,
      description: m.description,
      plateThicknessMm: m.physics.plateThicknessMm,
      densityKgM3: m.physics.densityKgM3,
      heatCapacityCp: m.physics.heatCapacityCp,
      thermalConductivityWPerMK: m.physics.thermalConductivityWPerMK,
      meltingPointC: m.physics.meltingPointC,
      vaporizationTempC: m.physics.vaporizationTempC,
      vaporizationEnergyJPerMm3: m.physics.vaporizationEnergyJPerMm3,
      ablationThresholdFthJPerCm2: m.physics.ablationThresholdFthJPerCm2,
      absorptionByWavelength: m.physics.absorptionByWavelength,
      clonedFromId: m.clonedFromId,
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function importCustomMaterialsFromJson(
  jsonText: string,
  existingIds: readonly string[] = []
): MaterialImportResult {
  if (typeof jsonText !== 'string' || jsonText.trim().length === 0) {
    return {
      ok: false,
      validMaterials: [],
      rejectedCount: 0,
      errors: ['Nội dung tệp JSON trống.'],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (err) {
    return {
      ok: false,
      validMaterials: [],
      rejectedCount: 0,
      errors: [`JSON không đúng cú pháp: ${(err as Error).message}`],
    };
  }

  let items: unknown[] | null = null;
  if (Array.isArray(parsed)) {
    items = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const record = parsed as Record<string, unknown>;
    if (Array.isArray(record.materials)) {
      if (record.schema !== undefined && record.schema !== CUSTOM_MATERIALS_JSON_SCHEMA) {
        return {
          ok: false,
          validMaterials: [],
          rejectedCount: 0,
          errors: [`Schema JSON không khớp ("${String(record.schema)}"). Cần "${CUSTOM_MATERIALS_JSON_SCHEMA}".`],
        };
      }
      items = record.materials;
    }
  }

  if (!items) {
    return {
      ok: false,
      validMaterials: [],
      rejectedCount: 0,
      errors: ['Cấu trúc JSON không hợp lệ: cần mảng vật liệu hoặc object { materials: [...] }.'],
    };
  }

  if (items.length === 0) {
    return {
      ok: false,
      validMaterials: [],
      rejectedCount: 0,
      errors: ['Danh sách vật liệu import không chứa bản ghi nào.'],
    };
  }

  const occupiedIds = new Set<string>([...BUILTIN_MATERIAL_IDS, ...existingIds]);
  const validMaterials: MaterialItem[] = [];
  const errors: string[] = [];
  let rejectedCount = 0;

  items.forEach((entry, idx) => {
    const res = validateAndBuildCustomMaterial(entry, { occupiedIds });
    if (res.ok && res.material) {
      occupiedIds.add(res.material.id);
      validMaterials.push(res.material);
    } else {
      rejectedCount++;
      errors.push(`Mục #${idx + 1}: ${res.errors.join(' ')}`);
    }
  });

  return {
    ok: validMaterials.length > 0 && rejectedCount === 0,
    validMaterials,
    rejectedCount,
    errors,
  };
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
  return null;
}

export function loadCustomMaterialsFromStorage(): MaterialItem[] {
  const storage = getSafeStorage();
  if (!storage) return [];

  try {
    const raw = storage.getItem(CUSTOM_MATERIALS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).materials)
      ? ((parsed as Record<string, unknown>).materials as unknown[])
      : null;

    if (!list) return [];
    const occupied = new Set<string>(BUILTIN_MATERIAL_IDS);
    const valid: MaterialItem[] = [];
    for (const item of list) {
      const checked = validateAndBuildCustomMaterial(item, {
        preserveIdIfCustom: true,
        occupiedIds: occupied,
      });
      if (checked.ok && checked.material && !occupied.has(checked.material.id)) {
        occupied.add(checked.material.id);
        valid.push(checked.material);
      }
    }
    return valid;
  } catch {
    return [];
  }
}

export function saveCustomMaterialsToStorage(materials: readonly MaterialItem[]): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.setItem(CUSTOM_MATERIALS_STORAGE_KEY, exportCustomMaterialsToJson(materials));
  } catch {
    // Ignore quota or private-mode errors gracefully
  }
}

// =============================================================================
// SMOOTH MONOTONE CUBIC SPLINE (PCHIP) FOR WAVELENGTH ABSORPTION SPECTRUM
// =============================================================================

interface AnchorPoint {
  wl: number;
  logWl: number;
  percent: number;
}

function clampPercent(val: number): number {
  return Math.max(0, Math.min(100, val));
}

function buildSpectrumAnchors(
  absorption: MaterialWavelengthAbsorption,
  category: MaterialCategory
): AnchorPoint[] {
  const p355 = clampPercent(absorption.nm355 * 100);
  const p532 = clampPercent(absorption.nm532 * 100);
  const p1064 = clampPercent(absorption.nm1064 * 100);
  const p10600 = clampPercent(absorption.nm10600 * 100);

  // UV (200nm) & Mid-IR (2500nm, 5000nm) & Far-IR (12000nm) physically bounded anchors
  const p200 =
    category === 'Kim loại'
      ? clampPercent(p355 + 6)
      : clampPercent(Math.max(p355, p355 * 1.06 + 4));

  const midWeight2500 = category === 'Phi kim hữu cơ' ? 0.55 : category === 'Vật liệu vô cơ / Bán dẫn' ? 0.35 : 0.25;
  const p2500 = clampPercent(p1064 + (p10600 - p1064) * midWeight2500);
  const p5000 = clampPercent(p1064 + (p10600 - p1064) * (category === 'Kim loại' ? 0.85 : 0.78));
  const p12000 = clampPercent(p10600 + (category === 'Kim loại' ? -0.5 : 0.5));

  const rawPoints = [
    { wl: 200, percent: p200 },
    { wl: 355, percent: p355 },
    { wl: 532, percent: p532 },
    { wl: 1064, percent: p1064 },
    { wl: 2500, percent: p2500 },
    { wl: 5000, percent: p5000 },
    { wl: 10600, percent: p10600 },
    { wl: 12000, percent: p12000 },
  ];

  return rawPoints.map((pt) => ({
    wl: pt.wl,
    logWl: Math.log10(pt.wl),
    percent: pt.percent,
  }));
}

function computePchipTangents(points: readonly AnchorPoint[]): number[] {
  const n = points.length;
  const slopes = new Array<number>(n).fill(0);
  const h: number[] = [];
  const delta: number[] = [];

  for (let i = 0; i < n - 1; i++) {
    const dx = points[i + 1].logWl - points[i].logWl;
    h.push(dx);
    delta.push((points[i + 1].percent - points[i].percent) / dx);
  }

  slopes[0] = delta[0];
  slopes[n - 1] = delta[n - 2];

  for (let i = 1; i < n - 1; i++) {
    const d0 = delta[i - 1];
    const d1 = delta[i];
    if (d0 === 0 || d1 === 0 || Math.sign(d0) !== Math.sign(d1)) {
      slopes[i] = 0;
    } else {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      slopes[i] = (w1 + w2) / (w1 / d0 + w2 / d1);
    }
  }
  return slopes;
}

/**
 * Evaluates smooth monotone cubic Hermite (PCHIP) absorption percentage (%)
 * in log10(wavelength) space, preserving exact measured values at 355/532/1064/10600nm.
 */
export function interpolateAbsorptionPercentAtWavelength(
  absorption: MaterialWavelengthAbsorption,
  category: MaterialCategory,
  wavelengthNm: number
): number {
  const anchors = buildSpectrumAnchors(absorption, category);
  const clampedWl = Math.max(200, Math.min(12000, wavelengthNm));

  // Return exact measured points without floating-point drift
  if (Math.abs(clampedWl - 355) < 1e-6) return clampPercent(absorption.nm355 * 100);
  if (Math.abs(clampedWl - 532) < 1e-6) return clampPercent(absorption.nm532 * 100);
  if (Math.abs(clampedWl - 1064) < 1e-6) return clampPercent(absorption.nm1064 * 100);
  if (Math.abs(clampedWl - 10600) < 1e-6) return clampPercent(absorption.nm10600 * 100);

  const slopes = computePchipTangents(anchors);
  const x = Math.log10(clampedWl);

  let seg = 0;
  for (let i = 0; i < anchors.length - 1; i++) {
    if (x >= anchors[i].logWl && x <= anchors[i + 1].logWl) {
      seg = i;
      break;
    }
  }

  const p0 = anchors[seg];
  const p1 = anchors[seg + 1];
  const h = p1.logWl - p0.logWl;
  const t = (x - p0.logWl) / h;
  const t2 = t * t;
  const t3 = t2 * t;

  const h00 = 2 * t3 - 3 * t2 + 1;
  const h10 = t3 - 2 * t2 + t;
  const h01 = -2 * t3 + 3 * t2;
  const h11 = t3 - t2;

  const y =
    h00 * p0.percent +
    h10 * h * slopes[seg] +
    h01 * p1.percent +
    h11 * h * slopes[seg + 1];

  return Number(clampPercent(y).toFixed(2));
}

/**
 * Samples a dense log-uniform absorption curve containing all exact laser/key anchor points
 * for smooth plotting in AbsorptionCurvesChart.
 */
export function buildSmoothAbsorptionCurvePoints(
  absorption: MaterialWavelengthAbsorption,
  category: MaterialCategory,
  sampleCount = 28
): { wl: number; val: number; isKeyAnchor?: boolean }[] {
  const minLog = Math.log10(200);
  const maxLog = Math.log10(12000);
  const keyWavelengths = new Set([355, 532, 1064, 10600]);
  const wlSet = new Set<number>([200, 355, 532, 1064, 10600, 12000]);

  for (let i = 0; i < sampleCount; i++) {
    const frac = i / Math.max(1, sampleCount - 1);
    const wl = Math.round(Math.pow(10, minLog + frac * (maxLog - minLog)));
    wlSet.add(wl);
  }

  return Array.from(wlSet)
    .sort((a, b) => a - b)
    .map((wl) => ({
      wl,
      val: interpolateAbsorptionPercentAtWavelength(absorption, category, wl),
      isKeyAnchor: keyWavelengths.has(wl),
    }));
}
