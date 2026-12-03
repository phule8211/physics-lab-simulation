import type { MachineCalibrationProfile, MachineId, MaterialCategory, ProcessMode } from '../types/lab';
import {
  MATERIALS_CATALOG,
  type MaterialItem,
  type MaterialType,
  resolveMaterialItem,
} from '../data/materialsConfig';
import { computeCalibratedBeamOptics } from '../data/calibrationProfiles';

/**
 * Optical and Thermal Constants per Laser Machine Type
 * Source: Báo cáo kỹ thuật Mô phỏng Vật lý Cắt & Khắc Laser Đa Vật Liệu
 */
export interface MachineOpticalSpec {
  wavelengthNm: number;
  beamWaferRadiusW0Mm: number; // w0 (mm) -> focused spot diameter = 2*w0
  mSquared: number; // Beam propagation quality factor M^2 (>= 1.0)
  rayleighLengthZrMm: number; // z_R = pi * w0^2 / (M^2 * lambda) in mm
  photonEnergyEv: number;
  operationMode: 'CW' | 'PULSED';
  defaultPulseWidthNs: number; // Nominal pulse width tau (ns) for pulsed sources, 0 for CW
  interactionMechanism: string;
}

/**
 * Computes exact Gaussian beam Rayleigh range z_R in mm:
 * z_R = (pi * w0^2) / (M^2 * lambda_mm)
 */
export function computeRayleighLengthMm(
  beamWaistRadiusW0Mm: number,
  wavelengthNm: number,
  mSquared = 1.1
): number {
  const w0 = Math.max(1e-4, beamWaistRadiusW0Mm);
  const wavelengthMm = Math.max(1e-7, wavelengthNm * 1e-6);
  const m2 = Math.max(1.0, mSquared);
  return (Math.PI * w0 * w0) / (m2 * wavelengthMm);
}

/**
 * Computes Gaussian beam radius w(z) at axial focal offset deltaZ (mm):
 * w(z) = w0 * sqrt(1 + (deltaZ / z_R)^2)
 */
export function computeGaussianSpotRadiusMm(
  beamWaistRadiusW0Mm: number,
  focalOffsetMm: number,
  rayleighLengthZrMm: number
): number {
  const w0 = Math.max(1e-4, beamWaistRadiusW0Mm);
  const zR = Math.max(1e-4, rayleighLengthZrMm);
  const ratio = focalOffsetMm / zR;
  return w0 * Math.sqrt(1 + ratio * ratio);
}

/**
 * Computes thermal diffusivity alpha = k / (rho * c_p) in mm^2/s.
 */
export function computeThermalDiffusivityMm2PerS(
  thermalConductivityWPerMK: number,
  densityKgM3: number,
  heatCapacityCp: number
): number {
  const denom = Math.max(1, densityKgM3 * heatCapacityCp);
  const alphaM2PerS = thermalConductivityWPerMK / denom;
  return alphaM2PerS * 1e6;
}

export const MACHINE_OPTICAL_SPECS: Record<MachineId, MachineOpticalSpec> = {
  CO2_LASER: {
    wavelengthNm: 10600,
    beamWaferRadiusW0Mm: 0.075, // 2w0 = 0.15 mm
    mSquared: 1.2,
    rayleighLengthZrMm: Number(computeRayleighLengthMm(0.075, 10600, 1.2).toFixed(4)),
    photonEnergyEv: 0.117,
    operationMode: 'CW',
    defaultPulseWidthNs: 0,
    interactionMechanism: 'Kích thích dao động nhiệt phân tử mạnh (Photothermal CW heating & vaporization)',
  },
  FIBER_LASER: {
    wavelengthNm: 1064,
    beamWaferRadiusW0Mm: 0.0175, // 2w0 = 0.035 mm
    mSquared: 1.08,
    rayleighLengthZrMm: Number(computeRayleighLengthMm(0.0175, 1064, 1.08).toFixed(4)),
    photonEnergyEv: 1.165,
    operationMode: 'PULSED',
    defaultPulseWidthNs: 45,
    interactionMechanism: 'Hấp thụ điện tử tự do trong kim loại bằng xung MOPA/Q-Switched (Free-electron plasma & annealing)',
  },
  UV_LASER: {
    wavelengthNm: 355,
    beamWaferRadiusW0Mm: 0.0075, // 2w0 = 0.015 mm
    mSquared: 1.15,
    rayleighLengthZrMm: Number(computeRayleighLengthMm(0.0075, 355, 1.15).toFixed(4)),
    photonEnergyEv: 3.493,
    operationMode: 'PULSED',
    defaultPulseWidthNs: 15,
    interactionMechanism: 'Quang phân bẻ gãy liên kết hóa học trực tiếp bằng xung tử ngoại DPSS (Photolytic cold ablation, HAZ <= 5 um)',
  },
  SENSOR_STATION: {
    wavelengthNm: 650,
    beamWaferRadiusW0Mm: 0.1,
    mSquared: 1.2,
    rayleighLengthZrMm: Number(computeRayleighLengthMm(0.1, 650, 1.2).toFixed(4)),
    photonEnergyEv: 1.9,
    operationMode: 'CW',
    defaultPulseWidthNs: 0,
    interactionMechanism: 'Cảm biến quang học đo lường & thử nghiệm',
  },
  COATING_STATION: {
    wavelengthNm: 365,
    beamWaferRadiusW0Mm: 0.2,
    mSquared: 1.5,
    rayleighLengthZrMm: Number(computeRayleighLengthMm(0.2, 365, 1.5).toFixed(4)),
    photonEnergyEv: 3.4,
    operationMode: 'CW',
    defaultPulseWidthNs: 0,
    interactionMechanism: 'Sấy trùng hợp màng sơn UV',
  },
};

/**
 * Material Thermal & Optical Physical Parameters
 */
export interface MaterialPhysicalSpec {
  materialId: MaterialType;
  name: string;
  category?: MaterialCategory;
  plateThicknessMm: number; // Standard workpiece stock thickness (mm)
  densityKgM3: number; // rho (kg/m^3)
  ablationThresholdFthJPerCm2: number; // F_th (J/cm^2)
  heatCapacityCp: number; // c_p (J / (kg * K))
  vaporizationEnergyJPerMm3: number; // Enthalpy to vaporize (c_p * deltaT + L_m + L_v) in J/mm^3
  meltingPointC?: number;
  vaporizationTempC?: number;
  absorptivity: Record<MachineId, number>; // A(lambda) = 1 - R(lambda)
  thermalConductivityWPerMK: number; // k (W / (m * K))
}

export function materialItemToPhysicalSpec(item: MaterialItem): MaterialPhysicalSpec {
  const { physics } = item;
  const abs = physics.absorptionByWavelength;
  return {
    materialId: item.id,
    name: item.name,
    category: item.category,
    plateThicknessMm: physics.plateThicknessMm,
    densityKgM3: physics.densityKgM3,
    ablationThresholdFthJPerCm2: physics.ablationThresholdFthJPerCm2,
    heatCapacityCp: physics.heatCapacityCp,
    vaporizationEnergyJPerMm3: physics.vaporizationEnergyJPerMm3,
    meltingPointC: physics.meltingPointC,
    vaporizationTempC: physics.vaporizationTempC,
    absorptivity: {
      CO2_LASER: abs.nm10600,
      UV_LASER: abs.nm355,
      FIBER_LASER: abs.nm1064,
      SENSOR_STATION: abs.nm532,
      COATING_STATION: abs.nm355,
    },
    thermalConductivityWPerMK: physics.thermalConductivityWPerMK,
  };
}

export function resolveMaterialPhysicalSpec(
  materialId: MaterialType,
  customMaterials: readonly MaterialItem[] = []
): MaterialPhysicalSpec {
  const custom = customMaterials.find((m) => m.id === materialId);
  if (custom) {
    return materialItemToPhysicalSpec(custom);
  }
  if (MATERIAL_PHYSICAL_SPECS[materialId]) {
    return MATERIAL_PHYSICAL_SPECS[materialId]!;
  }
  const fallbackItem = resolveMaterialItem(materialId, customMaterials);
  return materialItemToPhysicalSpec(fallbackItem);
}

export type BuiltinPhysicalSpecsMap = Record<
  'WOOD' | 'ACRYLIC' | 'STEEL' | 'ALUMINUM' | 'SILICON' | 'GLASS',
  MaterialPhysicalSpec
> &
  Record<string, MaterialPhysicalSpec | undefined>;

export const MATERIAL_PHYSICAL_SPECS: BuiltinPhysicalSpecsMap = {
  WOOD: {
    materialId: 'WOOD',
    name: 'Gỗ Dán Tự Nhiên (Plywood)',
    plateThicknessMm: 3.0,
    densityKgM3: 650,
    ablationThresholdFthJPerCm2: 1.8,
    heatCapacityCp: 1700,
    vaporizationEnergyJPerMm3: 8.5, // Cellulose carbonization & vaporization
    absorptivity: {
      CO2_LASER: 0.92,
      UV_LASER: 0.90,
      FIBER_LASER: 0.05,
      SENSOR_STATION: 0.85,
      COATING_STATION: 0.90,
    },
    thermalConductivityWPerMK: 0.25,
  },
  ACRYLIC: {
    materialId: 'ACRYLIC',
    name: 'Mica Trong Suốt (Cast Acrylic PMMA)',
    plateThicknessMm: 5.0,
    densityKgM3: 1190,
    ablationThresholdFthJPerCm2: 2.4,
    heatCapacityCp: 1460,
    vaporizationEnergyJPerMm3: 6.2, // Depolymerization into boiling MMA monomer
    absorptivity: {
      CO2_LASER: 0.95,
      UV_LASER: 0.75,
      FIBER_LASER: 0.03, // Optical transmission window
      SENSOR_STATION: 0.75,
      COATING_STATION: 0.80,
    },
    thermalConductivityWPerMK: 0.19,
  },
  STEEL: {
    materialId: 'STEEL',
    name: 'Thép Không Gỉ (Inox 304)',
    plateThicknessMm: 1.0,
    densityKgM3: 7930,
    ablationThresholdFthJPerCm2: 6.0,
    heatCapacityCp: 500,
    vaporizationEnergyJPerMm3: 54.0, // High melting & vaporization latent heat
    absorptivity: {
      CO2_LASER: 0.04, // Highly reflective at 10.6 um
      FIBER_LASER: 0.38,
      UV_LASER: 0.60,
      SENSOR_STATION: 0.40,
      COATING_STATION: 0.60,
    },
    thermalConductivityWPerMK: 16.2,
  },
  ALUMINUM: {
    materialId: 'ALUMINUM',
    name: 'Nhôm Đen Anot Hóa (Black Anodized 6061)',
    plateThicknessMm: 1.5,
    densityKgM3: 2700,
    ablationThresholdFthJPerCm2: 1.1, // Dye bleaching threshold
    heatCapacityCp: 897,
    vaporizationEnergyJPerMm3: 29.0,
    absorptivity: {
      CO2_LASER: 0.30,
      FIBER_LASER: 0.82, // Black dye strongly absorbs 1064 nm
      UV_LASER: 0.88,
      SENSOR_STATION: 0.70,
      COATING_STATION: 0.85,
    },
    thermalConductivityWPerMK: 167.0,
  },
  SILICON: {
    materialId: 'SILICON',
    name: 'Tấm Bán Dẫn (Silicon Wafer)',
    plateThicknessMm: 0.5,
    densityKgM3: 2330,
    ablationThresholdFthJPerCm2: 1.5,
    heatCapacityCp: 712,
    vaporizationEnergyJPerMm3: 38.0,
    absorptivity: {
      CO2_LASER: 0.05, // Thermal shock hazard
      UV_LASER: 0.88,
      FIBER_LASER: 0.45,
      SENSOR_STATION: 0.50,
      COATING_STATION: 0.80,
    },
    thermalConductivityWPerMK: 148.0,
  },
  GLASS: {
    materialId: 'GLASS',
    name: 'Kính Quang Học Borosilicate',
    plateThicknessMm: 1.0,
    densityKgM3: 2230,
    ablationThresholdFthJPerCm2: 2.2,
    heatCapacityCp: 830,
    vaporizationEnergyJPerMm3: 26.0,
    absorptivity: {
      CO2_LASER: 0.90, // Surface micro-fracture frosted
      UV_LASER: 0.75, // Cold ablation micro-cutting
      FIBER_LASER: 0.02, // 100% transparent
      SENSOR_STATION: 0.70,
      COATING_STATION: 0.75,
    },
    thermalConductivityWPerMK: 1.14,
  },
};

/**
 * Recommended Process Parameters Standard based on PDF Scenarios (KB-01 to KB-06)
 */
export interface RecommendedSettings {
  powerWatts: number;
  speedMmS: number;
  frequencyKhz: number;
  mode: 'CUT' | 'ENGRAVE';
  expectedDepthMm: number;
  expectedKerfMm: number;
  expectedRoughnessRaUm: number;
  expectedContrastCm: number;
  surfaceFinishDescription: string;
  scientificRationale: string;
  standardScenarioCode: string; // e.g. KB-02
  isCompatible: boolean;
  warningNote?: string;
}

export const RECOMMENDED_PROCESS_MATRIX: Record<
  string, // Key: `${MachineId}_${MaterialType}_${'CUT'|'ENGRAVE'}`
  RecommendedSettings
> = {
  // 1. CO2 LASER
  CO2_LASER_WOOD_CUT: {
    powerWatts: 45,
    speedMmS: 12,
    frequencyKhz: 10,
    mode: 'CUT',
    expectedDepthMm: 3.15,
    expectedKerfMm: 0.18,
    expectedRoughnessRaUm: 1.8,
    expectedContrastCm: 0.91,
    surfaceFinishDescription: 'Cắt đứt 100% vách thẳng đứng, cạnh than hóa nâu đen đậm đồng nhất',
    scientificRationale:
      'Bước sóng 10.6 µm hấp thụ cực đại trên xenlulôzơ (A = 0.92). Năng lượng tuyến tính E_L = 3.75 J/mm đủ để bốc hơi hoàn toàn chiều dày 3.0mm phôi dán Plywood mà không để lại xơ gỗ. Vách cắt nghiêng < 1.8° với viền than hóa c_char = 0.89 bảo vệ mép cắt sắc bén.',
    standardScenarioCode: 'KB-02',
    isCompatible: true,
  },
  CO2_LASER_WOOD_ENGRAVE: {
    powerWatts: 15,
    speedMmS: 220,
    frequencyKhz: 25,
    mode: 'ENGRAVE',
    expectedDepthMm: 0.22,
    expectedKerfMm: 0.14,
    expectedRoughnessRaUm: 2.1,
    expectedContrastCm: 0.86,
    surfaceFinishDescription: 'Khắc màu nâu cánh gián sang trọng, chuyển sắc độ mịn màng, không cháy lan',
    scientificRationale:
      'Nhiệt độ bề mặt đạt xấp xỉ 320 °C kích hoạt động học than hóa Arrhenius c_char ≈ 0.85. Albedo giảm từ 0.68 xuống 0.08 tạo độ tương phản Michelson C_M = 0.86. Tốc độ quét 220 mm/s ngăn hiện tượng quá nhiệt tích tụ gây ám khói vàng.',
    standardScenarioCode: 'KB-01',
    isCompatible: true,
  },
  CO2_LASER_ACRYLIC_CUT: {
    powerWatts: 55,
    speedMmS: 8,
    frequencyKhz: 5,
    mode: 'CUT',
    expectedDepthMm: 5.15,
    expectedKerfMm: 0.22,
    expectedRoughnessRaUm: 0.35,
    expectedContrastCm: 0.12,
    surfaceFinishDescription: 'Cắt đứt 5.0mm mép cắt bóng gương trong suốt như đánh bóng lửa (Flame-polished)',
    scientificRationale:
      'Nhiệt lượng bốc hơi polymer PMMA thành khí monomer MMA. Vận tốc thấp 8 mm/s duy trì nhiệt lượng làm lớp nhựa mỏng trên vách cắt chảy lỏng và tự làm phẳng phẳng tuyệt đối do sức căng bề mặt (Flame-polished), độ nhám Ra đạt chuẩn quang học 0.35 µm.',
    standardScenarioCode: 'KB-04',
    isCompatible: true,
  },
  CO2_LASER_ACRYLIC_ENGRAVE: {
    powerWatts: 12,
    speedMmS: 300,
    frequencyKhz: 20,
    mode: 'ENGRAVE',
    expectedDepthMm: 0.09,
    expectedKerfMm: 0.24,
    expectedRoughnessRaUm: 1.2,
    expectedContrastCm: 0.78,
    surfaceFinishDescription: 'Khắc trắng mờ sương tuyết (Frosted White, độ đục 86%), bề mặt mịn không bavia',
    scientificRationale:
      'Nhiệt độ cục bộ làm đứt gãy chuỗi polymer giải phóng hàng triệu vi bọt khí (micro-voids) nằm ngay dưới bề mặt. Ánh sáng chiếu vào bị tán xạ Mie toàn phần tạo ra màu trắng đục như tuyết tương phản cực cao trên nền mica trong suốt.',
    standardScenarioCode: 'KB-03',
    isCompatible: true,
  },
  CO2_LASER_STEEL_CUT: {
    powerWatts: 90,
    speedMmS: 10,
    frequencyKhz: 20,
    mode: 'CUT',
    expectedDepthMm: 0.0,
    expectedKerfMm: 0.35,
    expectedRoughnessRaUm: 8.0,
    expectedContrastCm: 0.05,
    surfaceFinishDescription: 'CẮT THẤT BẠI: Bề mặt kim loại trần phản xạ 96% tia 10.6 µm',
    scientificRationale:
      'NGUY HIỂM QUANG HỌC: Inox 304 phản xạ > 96% bước sóng 10.6 µm. Tia laser bị dội ngược có thể phá hủy thấu kính ZnSe và cháy buồng quang học. Không nên dùng CO2 cho kim loại trần!',
    standardScenarioCode: 'KB-REFLECTIVE-HAZARD',
    isCompatible: false,
    warningNote: 'Kim loại trần phản xạ 96% tia CO2 gây nguy cơ hỏng thấu kính ZnSe!',
  },
  CO2_LASER_STEEL_ENGRAVE: {
    powerWatts: 80,
    speedMmS: 30,
    frequencyKhz: 20,
    mode: 'ENGRAVE',
    expectedDepthMm: 0.0,
    expectedKerfMm: 0.25,
    expectedRoughnessRaUm: 6.5,
    expectedContrastCm: 0.1,
    surfaceFinishDescription: 'Không hiệu quả: Vết xước mờ nhiệt không rõ nét do hệ số hấp thụ A < 0.04',
    scientificRationale:
      'Hệ số hấp thụ của Inox trần ở 10.6 µm chỉ đạt 4%. Năng lượng gần như không truyền được vào tinh thể kim loại mà chỉ gây phản xạ nguy hiểm.',
    standardScenarioCode: 'KB-REFLECTIVE-HAZARD',
    isCompatible: false,
    warningNote: 'Khuyến nghị chuyển sang máy Laser Fiber để khắc kim loại!',
  },
  CO2_LASER_ALUMINUM_ENGRAVE: {
    powerWatts: 30,
    speedMmS: 180,
    frequencyKhz: 25,
    mode: 'ENGRAVE',
    expectedDepthMm: 0.04,
    expectedKerfMm: 0.16,
    expectedRoughnessRaUm: 1.5,
    expectedContrastCm: 0.82,
    surfaceFinishDescription: 'Bóc lớp phẩm màu nhuộm đen, để lộ nền nhôm oxit trắng sáng tương phản cao',
    scientificRationale:
      'Lớp màng Al2O3 xốp chứa phẩm nhuộm hữu cơ hấp thụ tốt nhiệt lượng, làm phân hủy phẩm nhuộm ở 350 °C, tạo nét chữ trắng sắc sảo.',
    standardScenarioCode: 'KB-ANODIZED-CO2',
    isCompatible: true,
  },
  CO2_LASER_ALUMINUM_CUT: {
    powerWatts: 90,
    speedMmS: 10,
    frequencyKhz: 10,
    mode: 'CUT',
    expectedDepthMm: 0.1,
    expectedKerfMm: 0.3,
    expectedRoughnessRaUm: 8.0,
    expectedContrastCm: 0.05,
    surfaceFinishDescription: 'Không cắt được nhôm: Độ dẫn nhiệt của nhôm quá cao (167 W/m·K)',
    scientificRationale:
      'Nhôm tản nhiệt cực nhanh và phản xạ mạnh ở 10.6 µm. Máy CO2 tiêu chuẩn không thể cắt đứt tấm nhôm dày.',
    standardScenarioCode: 'KB-ALU-UNCUT',
    isCompatible: false,
    warningNote: 'Độ dẫn nhiệt nhôm quá cao, năng lượng bị tản mát tức thời!',
  },

  // 2. FIBER LASER (1064 nm)
  FIBER_LASER_STEEL_ENGRAVE: {
    powerWatts: 20,
    speedMmS: 150,
    frequencyKhz: 80,
    mode: 'ENGRAVE',
    expectedDepthMm: 0.003,
    expectedKerfMm: 0.07,
    expectedRoughnessRaUm: 0.25,
    expectedContrastCm: 0.88,
    surfaceFinishDescription: 'Khắc đen ủ nhiệt Annealing (Dark Annealing), bề mặt mịn phẳng không gờ nhám',
    scientificRationale:
      'Tần số xung siêu cao 80 kHz tạo tỷ lệ chồng lấp xung η_overlap = 94.6%. Nhiệt độ đỉnh duy trì 820 °C kích thích hình thành màng oxit sắt từ Fe3O4 / Cr2O3 dày ~260 nm cho màu đen tuyền sang trọng, hoàn toàn không làm lõm hay ăn mòn kim loại.',
    standardScenarioCode: 'KB-05',
    isCompatible: true,
  },
  FIBER_LASER_STEEL_CUT: {
    powerWatts: 95,
    speedMmS: 15,
    frequencyKhz: 25,
    mode: 'CUT',
    expectedDepthMm: 1.05,
    expectedKerfMm: 0.08,
    expectedRoughnessRaUm: 2.2,
    expectedContrastCm: 0.75,
    surfaceFinishDescription: 'Cắt đứt tấm Inox 304 mỏng 1.0mm, rãnh cắt siêu hẹp 0.08mm, gờ xỉ dross mỏng',
    scientificRationale:
      'Chùm tia Fiber hội tụ siêu nhỏ (2w0 = 0.035mm) tạo mật độ công suất đỉnh cực lớn làm nóng chảy tức thời kim loại ở 1450 °C, cắt đứt ngọt qua phôi 1.0mm.',
    standardScenarioCode: 'KB-FIBER-CUT',
    isCompatible: true,
  },
  FIBER_LASER_ALUMINUM_ENGRAVE: {
    powerWatts: 22,
    speedMmS: 400,
    frequencyKhz: 50,
    mode: 'ENGRAVE',
    expectedDepthMm: 0.015,
    expectedKerfMm: 0.05,
    expectedRoughnessRaUm: 0.6,
    expectedContrastCm: 0.95,
    surfaceFinishDescription: 'Bóc lớp anodize siêu tốc, đường nét trắng tinh xảo, HAZ < 10 µm sắc nét tuyệt đối',
    scientificRationale:
      'Quét gương Galvo tốc độ cao 400 mm/s vượt ngưỡng F_th = 1.1 J/cm2 bóc tách lớp oxit nhộm màu đen, để lộ cốt oxit nhôm trắng bạc sáng loáng với độ phân giải vi mô.',
    standardScenarioCode: 'KB-ALU-FIBER',
    isCompatible: true,
  },
  FIBER_LASER_ACRYLIC_CUT: {
    powerWatts: 50,
    speedMmS: 50,
    frequencyKhz: 30,
    mode: 'CUT',
    expectedDepthMm: 0.0,
    expectedKerfMm: 0.0,
    expectedRoughnessRaUm: 0.0,
    expectedContrastCm: 0.0,
    surfaceFinishDescription: 'KHÔNG HIỆU QUẢ: Tia 1064 nm xuyên qua Mica trong suốt 100%',
    scientificRationale:
      'Mica PMMA hoàn toàn trong suốt với bước sóng hồng ngoại gần 1064 nm (độ truyền quang > 96%). Không có photon nào bị hấp thụ để chuyển thành nhiệt.',
    standardScenarioCode: 'KB-TRANSPARENT-INEFFECTIVE',
    isCompatible: false,
    warningNote: 'Chuyển sang máy CO2 Laser để cắt/khắc Mica!',
  },
  FIBER_LASER_WOOD_ENGRAVE: {
    powerWatts: 30,
    speedMmS: 100,
    frequencyKhz: 30,
    mode: 'ENGRAVE',
    expectedDepthMm: 0.1,
    expectedKerfMm: 0.12,
    expectedRoughnessRaUm: 4.5,
    expectedContrastCm: 0.4,
    surfaceFinishDescription: 'Cháy sém loang lổ không đều do gỗ hấp thụ kém dải 1064 nm',
    scientificRationale:
      'Gỗ hữu cơ thiếu electron tự do để hấp thụ bước sóng 1.064 µm. Quá trình đốt nhiệt diễn ra bất đối xứng và tạo nhiều khói đen không sạch.',
    standardScenarioCode: 'KB-POOR-ORGANIC',
    isCompatible: false,
    warningNote: 'Nên dùng máy Laser CO2 chuyên dụng cho vật liệu phi kim hữu cơ!',
  },

  // 3. UV LASER (355 nm)
  UV_LASER_SILICON_ENGRAVE: {
    powerWatts: 8,
    speedMmS: 180,
    frequencyKhz: 60,
    mode: 'ENGRAVE',
    expectedDepthMm: 0.008,
    expectedKerfMm: 0.02,
    expectedRoughnessRaUm: 0.15,
    expectedContrastCm: 0.85,
    surfaceFinishDescription: 'Khắc vi mô bán dẫn sắc nét hoàn hảo, gia công lạnh quang hóa HAZ = 0',
    scientificRationale:
      'Năng lượng photon 3.49 eV vượt năng lượng liên kết hóa học Si-Si (2.3 eV), kích hoạt quá trình quang phân (Cold Ablation) bẻ gãy mạng tinh thể mà không sinh nhiệt lan truyền. Không nứt vi mô, đạt chuẩn wafer vi điện tử.',
    standardScenarioCode: 'KB-UV-SILICON',
    isCompatible: true,
  },
  UV_LASER_SILICON_CUT: {
    powerWatts: 15,
    speedMmS: 25,
    frequencyKhz: 40,
    mode: 'CUT',
    expectedDepthMm: 0.52,
    expectedKerfMm: 0.025,
    expectedRoughnessRaUm: 0.35,
    expectedContrastCm: 0.9,
    surfaceFinishDescription: 'Cắt dicing rãnh vi mạch xuyên tấm wafer 0.5mm, mép cắt nhẵn bóng không mẻ mép',
    scientificRationale:
      'Chùm tia UV hội tụ điểm cực nhỏ 15 µm cắt chính xác từng vi rãnh tách chip silicon (Wafer dicing), không biến tính cấu trúc bán dẫn xung quanh.',
    standardScenarioCode: 'KB-UV-DICING',
    isCompatible: true,
  },
  UV_LASER_GLASS_CUT: {
    powerWatts: 18,
    speedMmS: 20,
    frequencyKhz: 50,
    mode: 'CUT',
    expectedDepthMm: 1.05,
    expectedKerfMm: 0.028,
    expectedRoughnessRaUm: 0.4,
    expectedContrastCm: 0.8,
    surfaceFinishDescription: 'Cắt lạnh kính mỏng 1.0mm không rạn nứt (Zero-chip cold cut)',
    scientificRationale:
      'Quang phân phá vỡ liên kết Si-O mà không tạo vùng tập trung ứng suất nhiệt. Cắt đứt tấm kính borosilicate mà không gây mẻ vi mô dọc mép cắt.',
    standardScenarioCode: 'KB-UV-GLASS',
    isCompatible: true,
  },
  UV_LASER_ACRYLIC_ENGRAVE: {
    powerWatts: 6,
    speedMmS: 250,
    frequencyKhz: 50,
    mode: 'ENGRAVE',
    expectedDepthMm: 0.03,
    expectedKerfMm: 0.022,
    expectedRoughnessRaUm: 0.2,
    expectedContrastCm: 0.88,
    surfaceFinishDescription: 'Khắc mờ siêu nét, không bavia, không ố vàng mép cắt',
    scientificRationale:
      'Gia công lạnh UV triệt tiêu hoàn toàn vùng ảnh hưởng nhiệt HAZ. Vết khắc đạt độ mịn micromet cao nhất trong tất cả các dòng máy laser.',
    standardScenarioCode: 'KB-UV-ACRYLIC',
    isCompatible: true,
  },
  UV_LASER_WOOD_ENGRAVE: {
    powerWatts: 10,
    speedMmS: 120,
    frequencyKhz: 40,
    mode: 'ENGRAVE',
    expectedDepthMm: 0.08,
    expectedKerfMm: 0.03,
    expectedRoughnessRaUm: 1.0,
    expectedContrastCm: 0.92,
    surfaceFinishDescription: 'Khắc tranh gỗ vi mô siêu sắc nét, nét mảnh bằng sợi tóc',
    scientificRationale:
      'Bóc lớp tế vi mà không sinh ngọn lửa than hóa. Rất thích hợp cho các sản phẩm thủ công mỹ nghệ kích thước micro.',
    standardScenarioCode: 'KB-UV-WOOD',
    isCompatible: true,
  },
};

export type CutEdgeStatus =
  | 'clean'
  | 'charring'
  | 'melting_burr'
  | 'cracking'
  | 'insufficient_energy';

export interface LaserSimulationOptions {
  /** Axial focal plane offset deltaZ (mm); 0 = focused on workpiece surface */
  focalOffsetMm?: number;
  /** Multi-pass scan count (>= 1) */
  passes?: number;
  /** Pulse duration tau (ns) for pulsed lasers (UV/Fiber) */
  pulseWidthNs?: number;
  /** Real machine calibration profile (power efficiency, M^2, focal length, limits) */
  calibrationProfile?: MachineCalibrationProfile;
  /** Optional custom materials catalog for custom MaterialType lookup */
  customMaterials?: readonly MaterialItem[];
  /** Optional direct thermophysical override for arbitrary custom specimens */
  materialSpecOverride?: MaterialPhysicalSpec;
}

/**
 * Result of Quantitative Dynamic Physics Simulation for Given Parameters
 */
export interface LaserPhysicsResult {
  actualDepthMm: number;
  targetThicknessMm: number;
  isCutThrough: boolean;
  cutThroughPercentage: number;
  kerfWidthMm: number;
  pulseOverlapPercent: number;
  surfaceRoughnessRaUm: number;
  energyDensityJPerMm: number;
  contrastRatioCm: number;
  hazQuality: string;
  surfaceFinishDescription: string;
  qualityRating: 'PERFECT' | 'OPTIMAL' | 'ACCEPTABLE' | 'POOR_OVERBURNT' | 'FAILED_UNCUT';
  scientificFeedback: string;

  // Quantitative Gaussian & Thermal Physics Outputs
  beamWaistRadiusW0Mm: number;
  rayleighLengthZrMm: number;
  focalOffsetMm: number;
  spotRadiusMm: number;
  spotDiameterMm: number;
  peakPowerDensityWPerCm2: number;
  fluenceJPerCm2: number;
  absorbedFluenceJPerCm2: number;
  ablationThresholdFthJPerCm2: number;
  isAboveAblationThreshold: boolean;
  thermalDiffusivityMm2PerS: number;
  interactionTimeMs: number;
  depthPerPassMm: number;
  passes: number;
  passAttenuationEfficiency: number;
  hazWidthUm: number;
  thermalRiskScore: number;
  edgeStatus: CutEdgeStatus;

  // Real Machine Calibration Outputs
  nominalPowerWatts: number;
  powerEfficiencyFactor: number;
  effectivePowerWatts: number;
  activeCalibrationName?: string;
}

/**
 * Computes Quantitative Gaussian Beam + Photothermal/Photolytic Ablation Physics.
 *
 * Units:
 * - powerWatts: W (J/s)
 * - speedMmS: mm/s
 * - frequencyKhz: kHz
 * - focalOffsetMm: mm
 * - w0, w(z), zR, depth, kerf: mm
 * - hazWidthUm: um
 * - peakPowerDensityWPerCm2: W/cm^2
 * - fluenceJPerCm2, F_th: J/cm^2
 * - thermalDiffusivityMm2PerS: mm^2/s
 */
export function simulateLaserPhysics(
  powerWatts: number,
  speedMmS: number,
  frequencyKhz: number,
  machineId: MachineId,
  materialId: MaterialType,
  mode: ProcessMode | 'CUT' | 'ENGRAVE',
  options: LaserSimulationOptions = {}
): LaserPhysicsResult {
  const baseMachine = MACHINE_OPTICAL_SPECS[machineId] || MACHINE_OPTICAL_SPECS.CO2_LASER;
  const cal = options.calibrationProfile;
  const calibratedOptics = cal ? computeCalibratedBeamOptics(cal) : null;

  const machine = calibratedOptics
    ? {
        ...baseMachine,
        wavelengthNm: calibratedOptics.wavelengthNm,
        beamWaferRadiusW0Mm: calibratedOptics.beamWaistRadiusW0Mm,
        mSquared: calibratedOptics.mSquared,
        rayleighLengthZrMm: calibratedOptics.rayleighLengthZrMm,
        operationMode: calibratedOptics.operationMode,
        defaultPulseWidthNs: calibratedOptics.defaultPulseWidthNs,
      }
    : baseMachine;

  const mat =
    options.materialSpecOverride ||
    resolveMaterialPhysicalSpec(materialId, options.customMaterials);
  const normalizedMode: 'CUT' | 'ENGRAVE' =
    mode === 'CUT' || mode === 'through-cut' ? 'CUT' : 'ENGRAVE';

  const powerEfficiencyFactor = cal
    ? Math.max(0.5, Math.min(1.0, cal.powerEfficiencyFactor))
    : 1.0;
  const nominalPowerWatts = cal ? cal.nominalPowerWatts : Math.max(100, powerWatts);
  const clampedSetpointP = cal ? Math.min(cal.nominalPowerWatts, Math.max(0, powerWatts)) : Math.max(0, powerWatts);
  const P = Number((clampedSetpointP * powerEfficiencyFactor).toFixed(4));
  const v = Math.max(0.1, speedMmS);
  const fKhz = Math.max(1, frequencyKhz);
  const f = fKhz * 1000; // Hz
  const focalOffsetMm = options.focalOffsetMm ?? 0;
  const passes = Math.max(1, Math.round(options.passes ?? 1));

  // 1. Gaussian Beam Propagation: z_R & w(z)
  const w0 = machine.beamWaferRadiusW0Mm;
  const zRMm = computeRayleighLengthMm(w0, machine.wavelengthNm, machine.mSquared);
  const spotRadiusMm = computeGaussianSpotRadiusMm(w0, focalOffsetMm, zRMm);
  const spotDiameterMm = 2 * spotRadiusMm;

  const wCm = spotRadiusMm * 0.1;
  const vCm = v * 0.1;
  const spotAreaCm2 = Math.PI * wCm * wCm;

  // 2. Linear Energy Density E_L = P / v (J/mm)
  const energyDensityJPerMm = Number((P / v).toFixed(4));

  // 3. Interaction time t_int = 2w(z) / v (s) & Pulse Overlap
  const interactionTimeSec = spotDiameterMm / v;
  const interactionTimeMs = Number((interactionTimeSec * 1000).toFixed(4));
  const spatialPitch = v / f; // mm
  const overlapRatio = 1 - spatialPitch / spotDiameterMm;
  const pulseOverlapPercent = Number(
    Math.max(-100, Math.min(99.9, overlapRatio * 100)).toFixed(1)
  );

  // 4. Peak Power Density I0 (W/cm^2) & Incident Fluence F (J/cm^2): CW vs Pulsed
  let peakPowerDensityWPerCm2 = 0;
  let fluenceJPerCm2 = 0;

  if (machine.operationMode === 'CW') {
    // CW Gaussian beam: I0 = 2P / (pi * w(z)^2), centerline dwell fluence = sqrt(2/pi) * P / (w * v)
    peakPowerDensityWPerCm2 = (2 * P) / spotAreaCm2;
    fluenceJPerCm2 = Math.sqrt(2 / Math.PI) * (P / (wCm * vCm));
  } else {
    // Pulsed Q-Switched / MOPA / UV-DPSS regime
    const pulseWidthNs = Math.max(1, options.pulseWidthNs ?? machine.defaultPulseWidthNs ?? 20);
    const tauSec = pulseWidthNs * 1e-9;
    const pulseEnergyJ = P / f;
    const peakPulsePowerW = pulseEnergyJ / tauSec;
    peakPowerDensityWPerCm2 = (2 * peakPulsePowerW) / spotAreaCm2;
    fluenceJPerCm2 = (2 * pulseEnergyJ) / spotAreaCm2;
  }

  // 5. Wavelength-Specific Absorptivity A(lambda) & Threshold Check
  const A = mat.absorptivity[machineId] ?? 0.1;
  const absorbedFluenceJPerCm2 = A * fluenceJPerCm2;
  const resolvedCategory = mat.category ?? MATERIALS_CATALOG[materialId]?.category;
  const isReflective =
    A <= 0.05 &&
    (materialId === 'STEEL' ||
      materialId === 'SILICON' ||
      (resolvedCategory !== undefined &&
        resolvedCategory !== 'Phi kim hữu cơ' &&
        machine.wavelengthNm >= 5000));
  const isTransparent = A <= 0.05 && !isReflective;
  const ablationThreshold = mat.ablationThresholdFthJPerCm2;
  const isAboveAblationThreshold =
    !isReflective && !isTransparent && P > 0 && absorbedFluenceJPerCm2 > ablationThreshold;

  // 6. Thermal Diffusivity alpha = k / (rho * c_p) & Thermal Diffusion Length
  const thermalDiffusivityMm2PerS = computeThermalDiffusivityMm2PerS(
    mat.thermalConductivityWPerMK,
    mat.densityKgM3,
    mat.heatCapacityCp
  );
  const thermalDiffusionLengthMm = Math.sqrt(
    4 * thermalDiffusivityMm2PerS * interactionTimeSec
  );

  // 7. Kerf Width (mm): optical spot 2w(z) + lateral thermal expansion (strictly grows with |deltaZ|)
  const thermalCouplingKerf =
    machineId === 'UV_LASER' ? 0.03 : machineId === 'FIBER_LASER' ? 0.25 : 0.24;
  const effectiveLinePowerRatio = Math.min(2.0, (A * P) / Math.max(0.5, v * 0.2));
  const thermalKerfMm =
    !isReflective && !isTransparent && P > 0
      ? thermalDiffusionLengthMm * thermalCouplingKerf * effectiveLinePowerRatio
      : 0;
  const kerfWidthMm = Number((spotDiameterMm + thermalKerfMm).toFixed(4));

  // 8. Ablation Depth per Pass & Multi-Pass Aspect-Ratio Attenuation
  let depthPerPassRaw = 0;
  let cumulativeDepthRaw = 0;
  let passAttenuationEfficiency = 0;

  if (isAboveAblationThreshold) {
    const excessRatio = 1 - ablationThreshold / absorbedFluenceJPerCm2;
    depthPerPassRaw =
      (A * P * excessRatio) / (spotDiameterMm * v * mat.vaporizationEnergyJPerMm3);

    // Pulse overlap heat accumulation coupling (> 75%)
    if (pulseOverlapPercent > 75) {
      const heatAccumulationFactor = 1.0 + ((pulseOverlapPercent - 75) / 25) * 0.25;
      depthPerPassRaw *= heatAccumulationFactor;
    }

    // Aspect-ratio & Rayleigh defocus attenuation across multi-pass deep trenching
    const aspectAttenuationK = 0.14;
    const effectiveKerfForAR = Math.max(0.02, kerfWidthMm);
    for (let passIdx = 0; passIdx < passes; passIdx++) {
      const aspectRatio = cumulativeDepthRaw / effectiveKerfForAR;
      const depthDefocusFactor = 1 + Math.pow(cumulativeDepthRaw / (2 * zRMm), 2);
      const passEfficiency =
        1 / ((1 + aspectAttenuationK * aspectRatio) * depthDefocusFactor);
      cumulativeDepthRaw += depthPerPassRaw * passEfficiency;
    }

    passAttenuationEfficiency =
      passes > 0 && depthPerPassRaw > 0
        ? cumulativeDepthRaw / (passes * depthPerPassRaw)
        : 0;
  }

  const depthPerPassMm = Number(depthPerPassRaw.toFixed(4));
  const actualDepthMm = Number(cumulativeDepthRaw.toFixed(4));
  const targetThicknessMm = mat.plateThicknessMm;

  const cutThroughPercentage = Number(
    Math.min(100, Math.max(0, (actualDepthMm / targetThicknessMm) * 100)).toFixed(1)
  );
  const isCutThrough =
    normalizedMode === 'CUT' &&
    isAboveAblationThreshold &&
    cutThroughPercentage >= 98.0 &&
    !isReflective;

  // 9. Heat-Affected Zone (HAZ) Width in micrometers (um)
  let hazWidthUm = 0;
  if (!isReflective && !isTransparent && P > 0) {
    const diffusionUm = thermalDiffusionLengthMm * 1000;
    const regimeFactor =
      machineId === 'UV_LASER'
        ? 0.025
        : machineId === 'FIBER_LASER'
        ? 0.22 + 0.18 * (Math.max(0, pulseOverlapPercent) / 100)
        : 1.0;

    const linearAbsorbedEnergy = (A * P) / v;
    const energyLoadFactor = isAboveAblationThreshold
      ? Math.min(3.2, Math.max(0.45, 0.45 + 0.35 * linearAbsorbedEnergy))
      : 0.25 * Math.min(1.0, absorbedFluenceJPerCm2 / Math.max(1e-4, ablationThreshold));
    const multiPassThermalFactor = 1 + 0.14 * Math.log(passes);

    hazWidthUm = Number(
      (diffusionUm * regimeFactor * energyLoadFactor * multiPassThermalFactor).toFixed(2)
    );
  }

  // 10. Surface Roughness Ra (um)
  let roughnessRaUm = 1.5;
  if (!isAboveAblationThreshold || isReflective) {
    roughnessRaUm = isReflective ? 8.0 : 0.2;
  } else if (pulseOverlapPercent < 30) {
    roughnessRaUm = 4.2 + (1 - pulseOverlapPercent / 30) * 3.5;
  } else if (pulseOverlapPercent > 80) {
    if (materialId === 'ACRYLIC' && machineId === 'CO2_LASER' && normalizedMode === 'CUT') {
      roughnessRaUm = 0.25 + (100 - pulseOverlapPercent) * 0.01;
    } else if (materialId === 'STEEL' && machineId === 'FIBER_LASER') {
      roughnessRaUm = 0.2 + (100 - pulseOverlapPercent) * 0.008;
    } else if (machineId === 'UV_LASER') {
      roughnessRaUm = 0.15 + (100 - pulseOverlapPercent) * 0.005;
    } else {
      roughnessRaUm = 0.8 + (100 - pulseOverlapPercent) * 0.02;
    }
  } else {
    roughnessRaUm = 1.5 + ((80 - pulseOverlapPercent) / 50) * 1.5;
  }
  roughnessRaUm = Number(Math.max(0.1, roughnessRaUm).toFixed(2));

  // 11. Thermal Risk Score (0 - 100) & Cut Edge Status
  const resolvedMatCategory = mat.category ?? MATERIALS_CATALOG[materialId]?.category;
  const isBrittle =
    materialId === 'GLASS' ||
    materialId === 'SILICON' ||
    resolvedMatCategory === 'Vật liệu vô cơ / Bán dẫn';
  const isOrganic =
    materialId === 'WOOD' ||
    (resolvedMatCategory === 'Phi kim hữu cơ' && mat.densityKgM3 < 950);

  const hazToleranceByMaterial: Record<string, number> = {
    WOOD: 260,
    ACRYLIC: 180,
    STEEL: 120,
    ALUMINUM: 80,
    SILICON: 35,
    GLASS: 45,
  };
  const categoryFallbackTolerance = isBrittle ? 45 : isOrganic ? 240 : 120;
  const hazTolerance = hazToleranceByMaterial[materialId] ?? categoryFallbackTolerance;

  let thermalRiskScore = 0;
  if (isReflective) {
    thermalRiskScore = 95;
  } else if (P > 0 && isAboveAblationThreshold) {
    const hazRisk = Math.min(50, (hazWidthUm / hazTolerance) * 28);
    const overloadBase = Math.max(
      0,
      Math.log10(Math.max(1, absorbedFluenceJPerCm2 / Math.max(1e-4, ablationThreshold))) * 12
    );
    const uvColdScale = machineId === 'UV_LASER' ? 0.15 : 1.0;
    const fluenceOverloadRisk = Math.min(35, overloadBase * uvColdScale);
    const dwellRisk = Math.min(
      20,
      (interactionTimeMs * 0.4 + (passes - 1) * 1.2) *
        (machineId === 'UV_LASER' ? 0.2 : machineId === 'FIBER_LASER' ? 0.5 : 1.0)
    );
    const brittleThermalShock =
      isBrittle && machineId === 'CO2_LASER' ? 35 : 0;

    thermalRiskScore = Math.round(
      Math.min(100, Math.max(0, hazRisk + fluenceOverloadRisk + dwellRisk + brittleThermalShock))
    );
  } else if (P > 0) {
    // Sub-threshold harmless surface warming
    thermalRiskScore = Math.round(
      Math.min(10, (absorbedFluenceJPerCm2 / Math.max(1e-4, ablationThreshold)) * 10)
    );
  }

  let edgeStatus: CutEdgeStatus = 'clean';
  if (
    isReflective ||
    !isAboveAblationThreshold ||
    (normalizedMode === 'CUT' && !isCutThrough)
  ) {
    edgeStatus = 'insufficient_energy';
  } else if (isBrittle && machineId !== 'UV_LASER' && thermalRiskScore >= 45) {
    edgeStatus = 'cracking';
  } else if (isOrganic && (thermalRiskScore >= 60 || (energyDensityJPerMm > 5.5 && normalizedMode === 'CUT'))) {
    edgeStatus = 'charring';
  } else if (!isOrganic && !isBrittle && thermalRiskScore >= 60) {
    edgeStatus = 'melting_burr';
  } else if (isBrittle && thermalRiskScore >= 60) {
    edgeStatus = 'cracking';
  }

  // 12. Optical Contrast CM & Surface Appearance Descriptions
  let contrastRatioCm = 0.85;
  let hazQuality = 'Tối ưu (Mép cắt sắc nét, không biến tính)';
  let surfaceFinishDescription = 'Đường nét gia công chuẩn xác theo mô hình vật lý quang học';
  let qualityRating: LaserPhysicsResult['qualityRating'] = 'OPTIMAL';
  let scientificFeedback = '';

  if (isReflective) {
    qualityRating = 'FAILED_UNCUT';
    contrastRatioCm = 0.05;
    hazQuality = 'NGUY HIỂM: Phản xạ quang học > 95%';
    surfaceFinishDescription =
      'Tia laser dội ngược, không hấp thụ năng lượng. Nguy cơ hỏng thấu kính!';
    scientificFeedback = `Hệ số hấp thụ A(λ) của ${mat.name} tại bước sóng của máy chỉ đạt ${(A * 100).toFixed(0)}%. Hầu như toàn bộ chùm tia bị phản xạ.`;
  } else if (!isAboveAblationThreshold) {
    qualityRating = 'FAILED_UNCUT';
    contrastRatioCm = 0.05;
    hazQuality = `Dưới ngưỡng bốc bay (F_abs = ${absorbedFluenceJPerCm2.toFixed(2)} < F_th = ${ablationThreshold} J/cm²)`;
    surfaceFinishDescription =
      'Mật độ năng lượng chưa đạt ngưỡng phá vỡ liên kết/bốc bay (depth = 0 mm).';
    scientificFeedback = `Fluence hấp thụ đạt ${absorbedFluenceJPerCm2.toFixed(2)} J/cm², thấp hơn ngưỡng vật liệu F_th = ${ablationThreshold} J/cm². Cần tăng công suất P, giảm tốc độ v hoặc đưa tiêu cự về Δz ≈ 0.`;
  } else if (normalizedMode === 'CUT') {
    if (isCutThrough) {
      if (edgeStatus === 'charring' || (energyDensityJPerMm > 5.5 && materialId === 'WOOD')) {
        qualityRating = 'POOR_OVERBURNT';
        contrastRatioCm = 0.95;
        hazQuality = `Quá nhiệt (Cháy sém nặng HAZ = ${hazWidthUm.toFixed(0)} µm, rủi ro ${thermalRiskScore}/100)`;
        surfaceFinishDescription =
          'Cắt đứt hoàn toàn nhưng mép cắt bị than hóa sâu và ám khói đậm do năng lượng tuyến tính E_L quá cao.';
        scientificFeedback = `Mật độ năng lượng đường E_L = ${energyDensityJPerMm} J/mm vượt ngưỡng tối ưu, HAZ đạt ${hazWidthUm.toFixed(1)} µm. Khuyên giảm P hoặc tăng v.`;
      } else if (materialId === 'ACRYLIC' && roughnessRaUm <= 0.4 && edgeStatus === 'clean') {
        qualityRating = 'PERFECT';
        contrastRatioCm = 0.12;
        hazQuality = `Hoàn hảo (Mép cắt bóng gương Flame-polished, HAZ = ${hazWidthUm.toFixed(0)} µm)`;
        surfaceFinishDescription =
          'Cắt đứt 100% cực đẹp, nhiệt độ làm phẳng thành vách tự nhiên, độ nhám Ra = 0.35 µm như kính.';
        scientificFeedback = `Vận tốc và công suất duy trì trạng thái nóng chảy êm dịu, sức căng bề mặt tự làm phẳng vách cắt PMMA theo cơ chế Flame-polished chuẩn kịch bản KB-04.`;
      } else {
        qualityRating = 'PERFECT';
        contrastRatioCm = 0.9;
        hazQuality = `Chuẩn công nghiệp (Vách cắt thẳng đứng, HAZ = ${hazWidthUm.toFixed(1)} µm)`;
        surfaceFinishDescription = `Cắt đứt xuyên thấu 100% (${actualDepthMm.toFixed(2)}mm / ${targetThicknessMm}mm). Chi tiết tách rời nhẹ nhàng.`;
        scientificFeedback = `Năng lượng nạp vừa đủ để hóa hơi toàn bộ tiết diện rãnh cắt (${(A * 100).toFixed(0)}% hấp thụ). Chồng lấp xung η = ${pulseOverlapPercent}% đảm bảo vách thẳng.`;
      }
    } else {
      qualityRating = 'FAILED_UNCUT';
      contrastRatioCm = 0.6;
      hazQuality = `CẮT KHÔNG ĐỨT (Độ sâu chỉ đạt ${actualDepthMm.toFixed(2)}mm / ${targetThicknessMm}mm - ${cutThroughPercentage}%)`;
      surfaceFinishDescription =
        'Chi tiết bị dính kẹt trong phôi, không thể nhấc rời do năng lượng không đủ xuyên thủng tấm!';
      scientificFeedback = `Fluence hấp thụ ${absorbedFluenceJPerCm2.toFixed(1)} J/cm² chưa đủ cắt xuyên ${targetThicknessMm}mm (độ sâu ${actualDepthMm.toFixed(2)}mm). Cần tăng P, giảm v, chỉnh tiêu cự Δz về 0 hoặc tăng số lượt passes.`;
    }
  } else {
    // ENGRAVE MODE
    if (edgeStatus === 'charring' || (energyDensityJPerMm > 1.2 && materialId === 'WOOD')) {
      qualityRating = 'POOR_OVERBURNT';
      contrastRatioCm = 0.92;
      hazQuality = `Khắc quá sâu & cháy đen mép biên (HAZ = ${hazWidthUm.toFixed(0)} µm)`;
      surfaceFinishDescription = `Rãnh khắc sâu ${actualDepthMm.toFixed(3)}mm với viền ám khói rộng do nhiệt phân quá mức.`;
      scientificFeedback = `Năng lượng E_L quá cao làm than hóa không kiểm soát. Nên giảm P xuống 10-18W hoặc tăng v lên 200-300mm/s.`;
    } else if (materialId === 'STEEL' && machineId === 'FIBER_LASER' && fKhz >= 60) {
      qualityRating = 'PERFECT';
      contrastRatioCm = 0.88;
      hazQuality = `Đạt chuẩn Dark Annealing (Màng oxit mịn bóng, HAZ = ${hazWidthUm.toFixed(1)} µm)`;
      surfaceFinishDescription = `Vết khắc màu đen sâu sang trọng, lớp oxit Fe3O4/Cr2O3 dày ~260nm bảo vệ kim loại, Ra = ${roughnessRaUm} µm.`;
      scientificFeedback = `Tần số cao ${fKhz} kHz (η_overlap = ${pulseOverlapPercent}%) tạo trường nhiệt đồng nhất 820 °C, kích hoạt màng mỏng oxit chống gỉ chuẩn kịch bản KB-05.`;
    } else if (materialId === 'ACRYLIC' && machineId === 'CO2_LASER') {
      qualityRating = 'PERFECT';
      contrastRatioCm = 0.78;
      hazQuality = `Khắc sương tuyết Frosted White (HAZ = ${hazWidthUm.toFixed(1)} µm)`;
      surfaceFinishDescription = `Vết khắc trắng đục mịn màng từ hàng triệu vi bọt khí tán xạ Mie, độ sâu ${actualDepthMm.toFixed(3)}mm.`;
      scientificFeedback = `Mật độ năng lượng bóc tách vừa đủ kích hoạt monomer MMA sôi mà không làm chảy dính thành vách, chuẩn kịch bản KB-03.`;
    } else if (machineId === 'UV_LASER') {
      qualityRating = 'PERFECT';
      contrastRatioCm = 0.9;
      hazQuality = `Gia công lạnh quang hóa Cold Ablation (HAZ = ${hazWidthUm.toFixed(2)} µm)`;
      surfaceFinishDescription = `Rãnh khắc vi mô ${actualDepthMm.toFixed(3)}mm sắc sảo từng nanomet, không sinh nhiệt lan truyền.`;
      scientificFeedback = `Năng lượng photon 3.49 eV phá vỡ trực tiếp liên kết hóa học mà không cần nung nóng mạng tinh thể.`;
    } else {
      qualityRating = 'OPTIMAL';
      contrastRatioCm = 0.82;
      hazQuality = `Đạt yêu cầu tương phản quang học (HAZ = ${hazWidthUm.toFixed(1)} µm)`;
      surfaceFinishDescription = `Độ sâu vết khắc ${actualDepthMm.toFixed(3)}mm, độ nhám Ra = ${roughnessRaUm} µm.`;
      scientificFeedback = `Động học nhiệt phân diễn ra ổn định với hệ số chồng lấp xung η_overlap = ${pulseOverlapPercent}%.`;
    }
  }

  return {
    actualDepthMm,
    targetThicknessMm,
    isCutThrough,
    cutThroughPercentage,
    kerfWidthMm,
    pulseOverlapPercent,
    surfaceRoughnessRaUm: roughnessRaUm,
    energyDensityJPerMm,
    contrastRatioCm,
    hazQuality,
    surfaceFinishDescription,
    qualityRating,
    scientificFeedback,

    beamWaistRadiusW0Mm: w0,
    rayleighLengthZrMm: Number(zRMm.toFixed(4)),
    focalOffsetMm,
    spotRadiusMm: Number(spotRadiusMm.toFixed(5)),
    spotDiameterMm: Number(spotDiameterMm.toFixed(5)),
    peakPowerDensityWPerCm2: Number(peakPowerDensityWPerCm2.toFixed(2)),
    fluenceJPerCm2: Number(fluenceJPerCm2.toFixed(4)),
    absorbedFluenceJPerCm2: Number(absorbedFluenceJPerCm2.toFixed(4)),
    ablationThresholdFthJPerCm2: ablationThreshold,
    isAboveAblationThreshold,
    thermalDiffusivityMm2PerS: Number(thermalDiffusivityMm2PerS.toFixed(4)),
    interactionTimeMs,
    depthPerPassMm,
    passes,
    passAttenuationEfficiency: Number(passAttenuationEfficiency.toFixed(4)),
    hazWidthUm,
    thermalRiskScore,
    edgeStatus,

    nominalPowerWatts,
    powerEfficiencyFactor,
    effectivePowerWatts: Number(P.toFixed(2)),
    activeCalibrationName: cal?.name,
  };
}

/**
 * Returns the recommended parameters and rationale for a given machine, material, and mode
 */
export function getRecommendedParameters(
  machineId: MachineId,
  materialId: MaterialType,
  mode: ProcessMode | 'CUT' | 'ENGRAVE',
  options?: {
    customMaterials?: readonly MaterialItem[];
    calibrationProfile?: MachineCalibrationProfile;
  }
): RecommendedSettings {
  const normalizedMode: 'CUT' | 'ENGRAVE' =
    mode === 'CUT' || mode === 'through-cut' ? 'CUT' : 'ENGRAVE';
  const key = `${machineId}_${materialId}_${normalizedMode}`;
  const cal = options?.calibrationProfile;
  const clampToCalibration = (rec: RecommendedSettings): RecommendedSettings => {
    if (!cal) return rec;
    const adjustedPower = Math.min(
      cal.nominalPowerWatts,
      Math.max(1, Number((rec.powerWatts / Math.max(0.5, cal.powerEfficiencyFactor)).toFixed(1)))
    );
    const clampedSpeed = Math.min(cal.speedRangeMmS.max, Math.max(cal.speedRangeMmS.min, rec.speedMmS));
    const clampedFreq = Math.min(cal.frequencyRangeKhz.max, Math.max(cal.frequencyRangeKhz.min, rec.frequencyKhz));
    return {
      ...rec,
      powerWatts: adjustedPower,
      speedMmS: clampedSpeed,
      frequencyKhz: clampedFreq,
    };
  };

  const directMatch = RECOMMENDED_PROCESS_MATRIX[key];
  if (directMatch) return clampToCalibration(directMatch);

  // Dynamic defaults for custom materials
  const mat = resolveMaterialPhysicalSpec(materialId, options?.customMaterials);
  const abs = Math.max(0.02, mat.absorptivity[machineId] ?? 0.5);
  const isCompatible = abs > 0.08;
  const maxAllowedPower = cal ? cal.nominalPowerWatts : 100;

  if (normalizedMode === 'CUT') {
    const rawP = Math.round((mat.vaporizationEnergyJPerMm3 * mat.plateThicknessMm * 1.1) / Math.max(0.15, abs));
    const powerWatts = Math.min(maxAllowedPower, Math.max(2, rawP));
    const speedMmS = isCompatible ? Math.max(5, Math.min(35, Math.round(18 * abs))) : 15;
    return clampToCalibration({
      powerWatts,
      speedMmS,
      frequencyKhz: machineId === 'CO2_LASER' ? 12 : 40,
      mode: 'CUT',
      expectedDepthMm: isCompatible ? Number((mat.plateThicknessMm * 1.05).toFixed(2)) : 0,
      expectedKerfMm: 0.16,
      expectedRoughnessRaUm: 1.8,
      expectedContrastCm: 0.85,
      surfaceFinishDescription: isCompatible
        ? `Cắt đứt xuyên phôi ${mat.plateThicknessMm}mm (${mat.name})`
        : `Hấp thụ quá thấp tại bước sóng này (A = ${(abs * 100).toFixed(0)}%)`,
      scientificRationale: `Tính toán từ ngưỡng F_th = ${mat.ablationThresholdFthJPerCm2} J/cm², enthalpy = ${mat.vaporizationEnergyJPerMm3} J/mm³ và hệ số hấp thụ A = ${(abs * 100).toFixed(0)}%.`,
      standardScenarioCode: 'CUSTOM-CUT',
      isCompatible,
    });
  }
  return clampToCalibration({
    powerWatts: Math.min(maxAllowedPower, Math.max(2, Math.round(maxAllowedPower * 0.28))),
    speedMmS: machineId === 'CO2_LASER' ? 180 : 600,
    frequencyKhz: machineId === 'CO2_LASER' ? 20 : 50,
    mode: 'ENGRAVE',
    expectedDepthMm: 0.08,
    expectedKerfMm: 0.12,
    expectedRoughnessRaUm: 1.2,
    expectedContrastCm: 0.82,
    surfaceFinishDescription: isCompatible
      ? `Khắc bề mặt sắc nét trên ${mat.name}`
      : `Không tương thích do A = ${(abs * 100).toFixed(0)}%`,
    scientificRationale: `Tốc độ quét cao giúp giới hạn HAZ trong giới hạn an toàn cho ${mat.name}.`,
    standardScenarioCode: 'CUSTOM-ENGRAVE',
    isCompatible,
  });
}
