import type { ChemicalBeakerState } from '../store/initialState';
import type { CoatingFinishId } from '../types/lab';
import { COATING_FINISHES } from '../data/coatingFinishes';
import { type MaterialItem, type MaterialType, resolveMaterialItem } from '../data/materialsConfig';

export type ReagentId =
  | 'WATER'
  | 'HCl'
  | 'HNO3'
  | 'H2O2'
  | 'HF_BOE'
  | 'ACETONE'
  | 'IPA'
  | 'PHOTORESIST';

export type EtchSolutionId =
  | 'HF_BOE'
  | 'HCl'
  | 'HNO3'
  | 'H2O2'
  | 'AQUA_REGIA'
  | 'HCl_H2O2'
  | 'HNO3_HF'
  | 'ACETONE'
  | 'IPA'
  | 'PHOTORESIST'
  | 'DI_WATER';

export interface ReagentSpec {
  id: ReagentId;
  formula: string;
  name: string;
  englishName: string;
  category: 'solvent' | 'acid' | 'oxidizer' | 'etchant' | 'polymer';
  defaultConcentrationPercent: number;
  maxConcentrationPercent: number;
  molarMassGPerMol: number;
  densityGPerMl: number;
  colorHex: string;
  ghsCodes: readonly string[];
  signalWord: 'DANGER' | 'WARNING' | 'SAFE';
  hazardSummary: string;
  requiresChemicalGloves: boolean;
  requiresSplashGoggles: boolean;
  requiresFumeHood: boolean;
  sinkWashProtocol: string;
  recommendedRinseMinutes: number;
}

export const REAGENT_DATABASE: Record<ReagentId, ReagentSpec> = {
  WATER: {
    id: 'WATER',
    formula: 'H₂O (DI)',
    name: 'Nước Khử Ion Siêu Tinh Khiết',
    englishName: 'Deionized Water (>18.2 MΩ·cm)',
    category: 'solvent',
    defaultConcentrationPercent: 100,
    maxConcentrationPercent: 100,
    molarMassGPerMol: 18.015,
    densityGPerMl: 1.0,
    colorHex: '#38bdf8',
    ghsCodes: [],
    signalWord: 'SAFE',
    hazardSummary: 'An toàn, dùng để pha loãng đúng quy tắc (đổ axit vào nước) và tráng rửa mẫu.',
    requiresChemicalGloves: false,
    requiresSplashGoggles: false,
    requiresFumeHood: false,
    sinkWashProtocol: 'Xả rửa tiêu chuẩn với DI Water.',
    recommendedRinseMinutes: 1,
  },
  HCl: {
    id: 'HCl',
    formula: 'HCl',
    name: 'Axit Clohidric',
    englishName: 'Hydrochloric Acid (37%)',
    category: 'acid',
    defaultConcentrationPercent: 37,
    maxConcentrationPercent: 38,
    molarMassGPerMol: 36.46,
    densityGPerMl: 1.18,
    colorHex: '#06b6d4',
    ghsCodes: ['GHS05', 'GHS07'],
    signalWord: 'DANGER',
    hazardSummary: 'H290, H314, H335: Ăn mòn kim loại & bỏng da/mắt nặng, bốc hơi khí HCl kích ứng hô hấp.',
    requiresChemicalGloves: true,
    requiresSplashGoggles: true,
    requiresFumeHood: true,
    sinkWashProtocol:
      'Xả ngay dưới vòi nước DI chảy mạnh ít nhất 15 phút; đổ axit dư từ từ vào bồn chứa nước trung hòa NaHCO₃.',
    recommendedRinseMinutes: 15,
  },
  HNO3: {
    id: 'HNO3',
    formula: 'HNO₃',
    name: 'Axit Nitric',
    englishName: 'Nitric Acid (68%)',
    category: 'oxidizer',
    defaultConcentrationPercent: 68,
    maxConcentrationPercent: 70,
    molarMassGPerMol: 63.01,
    densityGPerMl: 1.41,
    colorHex: '#f59e0b',
    ghsCodes: ['GHS03', 'GHS05', 'GHS06'],
    signalWord: 'DANGER',
    hazardSummary: 'H272, H314, H331: Axit oxy hóa cực mạnh, ăn mòn sâu và sinh khí NO₂ nâu đỏ độc.',
    requiresChemicalGloves: true,
    requiresSplashGoggles: true,
    requiresFumeHood: true,
    sinkWashProtocol:
      'Rửa trôi liên tục bằng nước DI lạnh >= 20 phút, bật tủ hút tối đa để đẩy hơi NOₓ.',
    recommendedRinseMinutes: 20,
  },
  H2O2: {
    id: 'H2O2',
    formula: 'H₂O₂',
    name: 'Hydro Peroxide (Oxy Già)',
    englishName: 'Hydrogen Peroxide (30%)',
    category: 'oxidizer',
    defaultConcentrationPercent: 30,
    maxConcentrationPercent: 50,
    molarMassGPerMol: 34.01,
    densityGPerMl: 1.11,
    colorHex: '#60a5fa',
    ghsCodes: ['GHS03', 'GHS05', 'GHS07'],
    signalWord: 'DANGER',
    hazardSummary: 'H271, H302, H318: Chất oxy hóa mạnh gây trắng bỏng mô, phân hủy sinh khí O₂ áp suất cao.',
    requiresChemicalGloves: true,
    requiresSplashGoggles: true,
    requiresFumeHood: false,
    sinkWashProtocol:
      'Xả loãng với lượng lớn nước DI trong >= 15 phút; tuyệt đối không đậy kín nắp khi đã trộn.',
    recommendedRinseMinutes: 15,
  },
  HF_BOE: {
    id: 'HF_BOE',
    formula: 'HF / BOE',
    name: 'Axit Flohydric / BOE (NH₄F:HF)',
    englishName: 'Buffered Oxide Etch / Hydrofluoric Acid',
    category: 'etchant',
    defaultConcentrationPercent: 49,
    maxConcentrationPercent: 49,
    molarMassGPerMol: 20.01,
    densityGPerMl: 1.15,
    colorHex: '#a855f7',
    ghsCodes: ['GHS05', 'GHS06'],
    signalWord: 'DANGER',
    hazardSummary:
      'H300/H310/H330, H314: Độc cấp tính chết người qua da — ion F⁻ thấm sâu làm tụt Ca²⁺ máu, ăn mòn thủy tinh.',
    requiresChemicalGloves: true,
    requiresSplashGoggles: true,
    requiresFumeHood: true,
    sinkWashProtocol:
      'KHẨN CẤP Y TẾ: Xả nước DI liên tục 15 phút và bôi ngay Gel Canxi Gluconat 2.5% vào vùng tiếp xúc!',
    recommendedRinseMinutes: 25,
  },
  ACETONE: {
    id: 'ACETONE',
    formula: '(CH₃)₂CO',
    name: 'Dung môi Acetone',
    englishName: 'Acetone (99.5% Semiconductor Grade)',
    category: 'solvent',
    defaultConcentrationPercent: 99.5,
    maxConcentrationPercent: 100,
    molarMassGPerMol: 58.08,
    densityGPerMl: 0.784,
    colorHex: '#ec4899',
    ghsCodes: ['GHS02', 'GHS07'],
    signalWord: 'WARNING',
    hazardSummary:
      'H225, H319, H336: Chất lỏng cực dễ cháy, tẩy photoresist mạnh nhưng tạo peroxide nổ nếu gặp H₂O₂/axit!',
    requiresChemicalGloves: true,
    requiresSplashGoggles: true,
    requiresFumeHood: true,
    sinkWashProtocol:
      'Thu hồi vào bình thải dung môi hữu cơ (không xả trực tiếp dung môi cháy vào cống nóng), rửa mẫu bằng IPA + DI.',
    recommendedRinseMinutes: 10,
  },
  IPA: {
    id: 'IPA',
    formula: 'C₃H₇OH',
    name: 'Isopropyl Alcohol (IPA)',
    englishName: 'Isopropanol (99.8% Cleanroom)',
    category: 'solvent',
    defaultConcentrationPercent: 99.8,
    maxConcentrationPercent: 100,
    molarMassGPerMol: 60.1,
    densityGPerMl: 0.786,
    colorHex: '#2dd4bf',
    ghsCodes: ['GHS02', 'GHS07'],
    signalWord: 'WARNING',
    hazardSummary: 'H225, H319, H336: Dung môi dễ bay hơi dễ cháy, dùng tráng sạch sau Acetone & lau wafer.',
    requiresChemicalGloves: true,
    requiresSplashGoggles: true,
    requiresFumeHood: false,
    sinkWashProtocol: 'Tráng mẫu bằng nước DI sạch để tránh vệt nước trên bề mặt.',
    recommendedRinseMinutes: 5,
  },
  PHOTORESIST: {
    id: 'PHOTORESIST',
    formula: 'AZ/SU-8 PR',
    name: 'Dung dịch Cảm quang Photoresist',
    englishName: 'Positive/Negative Photoresist Polymer',
    category: 'polymer',
    defaultConcentrationPercent: 100,
    maxConcentrationPercent: 100,
    molarMassGPerMol: 140.0,
    densityGPerMl: 1.04,
    colorHex: '#f97316',
    ghsCodes: ['GHS02', 'GHS07', 'GHS08'],
    signalWord: 'WARNING',
    hazardSummary: 'H226, H319, H351: Chứa dung môi PGMEA, cần hút khí dưới ánh sáng vàng phòng sạch.',
    requiresChemicalGloves: true,
    requiresSplashGoggles: true,
    requiresFumeHood: true,
    sinkWashProtocol: 'Làm sạch bằng Acetone/IPA rồi xả lại bằng DI Water.',
    recommendedRinseMinutes: 10,
  },
};

export interface PourSequenceItem {
  reagent: ReagentId;
  amountMl: number;
  timestamp: number;
}

export interface ChemicalSafetyPpeState {
  glovesChemical: boolean;
  gogglesSplash: boolean;
  fumeHoodActive: boolean;
  calciumGluconateReady: boolean;
}

export interface SdsSafetyAlert {
  id: string;
  severity: 'CRITICAL' | 'DANGER' | 'WARNING' | 'INFO';
  title: string;
  ghsCodes: string[];
  reactionEquation: string;
  mechanism: string;
  immediateAction: string;
  sinkWashProtocol: string;
  recommendedFlowPercent: number;
  recommendedRinseSeconds: number;
}

export interface ChemicalSafetyAssessment {
  overallRisk: 'CRITICAL' | 'DANGER' | 'WARNING' | 'SAFE';
  isSafeToOperate: boolean;
  detectedMixtureName: string;
  effectiveSolutionId: EtchSolutionId;
  totalVolumeMl: number;
  effectiveAcidConcentrationPercent: number;
  alerts: SdsSafetyAlert[];
  missingPpe: string[];
  recommendedSinkFlowPercent: number;
  requiresEmergencyWash: boolean;
}

export function getBeakerTotalMl(beaker: ChemicalBeakerState): number {
  return (
    beaker.hcl +
    beaker.hno3 +
    beaker.h2o2 +
    beaker.water +
    (beaker.hfBoe ?? 0) +
    (beaker.acetone ?? 0) +
    (beaker.ipa ?? 0) +
    (beaker.photoresist ?? 0)
  );
}

/**
 * Classifies active liquid mixture inside beaker and evaluates SDS chemical incompatibilities
 * plus laboratory PPE & fume hood compliance.
 */
export function evaluateChemicalSafety(
  beaker: ChemicalBeakerState,
  ppe: ChemicalSafetyPpeState,
  pourHistory: readonly PourSequenceItem[] = []
): ChemicalSafetyAssessment {
  const hcl = beaker.hcl || 0;
  const hno3 = beaker.hno3 || 0;
  const h2o2 = beaker.h2o2 || 0;
  const water = beaker.water || 0;
  const hfBoe = beaker.hfBoe || 0;
  const acetone = beaker.acetone || 0;
  const ipa = beaker.ipa || 0;
  const photoresist = beaker.photoresist || 0;

  const totalVolumeMl = getBeakerTotalMl(beaker);
  const alerts: SdsSafetyAlert[] = [];
  const missingPpe: string[] = [];

  const activeAcidsMl = hcl + hno3 + hfBoe;
  const hasCorrosive = activeAcidsMl > 0 || h2o2 > 0;
  const hasVolatileOrToxic = hcl > 0 || hno3 > 0 || hfBoe > 0 || acetone > 0 || photoresist > 0;

  if (hasCorrosive || acetone > 0 || ipa > 0 || photoresist > 0) {
    if (!ppe.glovesChemical) missingPpe.push('Găng tay chống hóa chất (Nitrile/Butyl)');
    if (!ppe.gogglesSplash) missingPpe.push('Kính bảo hộ chống bắn hóa chất');
  }
  if (hasVolatileOrToxic && !ppe.fumeHoodActive) {
    missingPpe.push('Quạt hút tủ hút khí độc (Fume Hood)');
  }
  if (hfBoe > 0 && !ppe.calciumGluconateReady) {
    missingPpe.push('Gel Canxi Gluconat 2.5% cấp cứu HF');
  }

  // 1. CRITICAL: H2O2 + Acetone (+ optional acid catalyst) -> Explosive Triacetone Triperoxide (TATP)
  if (h2o2 > 0 && acetone > 0) {
    alerts.push({
      id: 'PEROXIDE_ACETONE_EXPLOSIVE',
      severity: 'CRITICAL',
      title: 'NGUY CƠ NỔ PEROXIDE CỰC MẠNH (H₂O₂ + ACETONE → TATP)',
      ghsCodes: ['GHS01', 'GHS03', 'GHS05'],
      reactionEquation: '3 (CH₃)₂CO + 3 H₂O₂  ──[H⁺]──▶  C₉H₁₈O₆ (TATP nổ nhạy) + 3 H₂O',
      mechanism:
        'Hydro Peroxide tác dụng với Acetone (đặc biệt khi có mặt axit HCl/HNO₃ làm xúc tác) tạo thành tinh thể peroxide hữu cơ TATP dễ phát nổ do ma sát, rung động hoặc sấy khô.',
      immediateAction:
        'DỪNG KHUẤY NGAY! Tuyệt đối không đun nóng, không để bay hơi khô. Pha loãng cực lớn bằng nước lạnh ở bồn rửa trong tủ hút và thông báo cán bộ an toàn.',
      sinkWashProtocol:
        'Mở van DI Water 100% chảy tràn từ từ để pha loãng > 20 lần và trung hòa dưới luồng hút tủ độc tối đa.',
      recommendedFlowPercent: 100,
      recommendedRinseSeconds: 1200,
    });
  }

  // 2. CRITICAL: Strong Oxidizer (HNO3) + Flammable Organic Solvent (Acetone / IPA)
  if (hno3 > 0 && (acetone > 0 || ipa > 0)) {
    alerts.push({
      id: 'OXIDIZER_SOLVENT_RUNAWAY',
      severity: 'CRITICAL',
      title: 'TƯƠNG KỴ OXY HÓA + DUNG MÔI HỮU CƠ (HNO₃ + ACETONE/IPA)',
      ghsCodes: ['GHS02', 'GHS03', 'GHS06'],
      reactionEquation: 'HNO₃ (đậm đặc) + C₃H₆O / C₃H₇OH  ──▶  CO₂↑ + NO₂↑ + Nhiệt lượng cực lớn',
      mechanism:
        'Axit Nitric là chất oxy hóa mạnh phản ứng tỏa nhiệt dữ dội với cồn IPA/Acetone, gây sôi bùng, bắn axit và nguy cơ bắt cháy nổ bình chứa.',
      immediateAction:
        'Không đậy nắp kín bình! Đặt vào chậu nước đá làm mát trong tủ hút và pha loãng nhiều bước bằng DI Water.',
      sinkWashProtocol:
        'Xả làm mát xung quanh thành cốc bằng DI Water tốc độ cao (85–100%), tránh tia nước mạnh làm bắn giọt hóa chất.',
      recommendedFlowPercent: 90,
      recommendedRinseSeconds: 900,
    });
  }

  // 3. CRITICAL / DANGER: Pouring Water INTO Concentrated Acid (wrong dilution order)
  const effectivePourSeq: readonly PourSequenceItem[] =
    pourHistory.length > 0
      ? pourHistory
      : [];
  let waterAddedAfterConcentratedAcid = false;
  let runningAcidMl = 0;
  let runningWaterMl = 0;
  for (const step of effectivePourSeq) {
    if (step.reagent === 'HCl' || step.reagent === 'HNO3' || step.reagent === 'HF_BOE') {
      runningAcidMl += step.amountMl;
    } else if (step.reagent === 'WATER') {
      if (runningAcidMl >= 25 && runningWaterMl < runningAcidMl * 0.5) {
        waterAddedAfterConcentratedAcid = true;
        break;
      }
      runningWaterMl += step.amountMl;
    }
  }
  if (waterAddedAfterConcentratedAcid) {
    alerts.push({
      id: 'WATER_INTO_ACID_SPLASH',
      severity: 'CRITICAL',
      title: 'SAI TRÌNH TỰ PHA LOÃNG: ĐỔ NƯỚC VÀO AXIT ĐẬM ĐẶC!',
      ghsCodes: ['GHS05'],
      reactionEquation: 'HA(đặc) + H₂O (nổi trên mặt)  ──▶  ΔH_hydrat ≪ 0 (Sôi bắn axit!)',
      mechanism:
        'Nước nhẹ hơn nổi lên trên bề mặt axit đậm đặc, nhiệt hydrat hóa giải phóng tức thời tại lớp biên làm nước sôi bùng bắn tung tóe axit ra ngoài.',
      immediateAction:
        'Lùi lại, đóng cửa tủ hút! Luôn tuân thủ nguyên tắc AAA: "Always Add Acid to Water" — rót nước DI trước, rồi nhỏ từ từ axit men theo thành cốc.',
      sinkWashProtocol:
        'Nếu axit bắn lên da/tay, xả ngay dưới vòi nước DI tại bồn rửa ít nhất 15–20 phút.',
      recommendedFlowPercent: 85,
      recommendedRinseSeconds: 900,
    });
  }

  // 4. CRITICAL / DANGER: Aqua Regia (HNO3 + HCl) -> NOCl + Cl2 Toxic Gas
  const isAquaRegia = hcl > 0 && hno3 > 0;
  if (isAquaRegia) {
    const ratioNote = Math.abs(hcl / hno3 - 3) <= 1.2 ? 'tỉ lệ Cường Toan ~3:1' : 'hỗn hợp HCl + HNO₃';
    alerts.push({
      id: 'AQUA_REGIA_TOXIC_GAS',
      severity: ppe.fumeHoodActive ? 'DANGER' : 'CRITICAL',
      title: ppe.fumeHoodActive
        ? `NƯỚC CƯỜNG TOAN (${ratioNote}) — ĐANG BẬT TỦ HÚT`
        : `NGUY HIỂM NGẠT ĐỘC: TRỘN HNO₃ + HCl KHÔNG CÓ TỦ HÚT!`,
      ghsCodes: ['GHS05', 'GHS06', 'GHS03'],
      reactionEquation: 'HNO₃ + 3 HCl  ──▶  NOCl↑ (cam) + Cl₂↑ (độc) + 2 H₂O',
      mechanism:
        'Phản ứng tạo khí Nitrosyl Clorua (NOCl) tự phân hủy thành khí Clo (Cl₂) và NOₓ cực độc gây phù phổi cấp nếu hít phải, đồng thời tự sinh áp suất nổ nếu đậy kín nắp.',
      immediateAction: ppe.fumeHoodActive
        ? 'Giữ cửa tủ hút hạ thấp < 30cm, tuyệt đối không đậy kín nắp cốc thí nghiệm.'
        : 'BẬT NGAY TỦ HÚT KHÍ ĐỘC (Fume Hood) và sơ tán khỏi khu vực hơi bốc khói màu vàng cam!',
      sinkWashProtocol:
        'Rửa tráng nhiều lần trong tủ hút với DI Water chảy mạnh (>80%) trước khi thu gom nước thải axit.',
      recommendedFlowPercent: 90,
      recommendedRinseSeconds: 1200,
    });
  }

  // 5. CRITICAL / DANGER: Hydrofluoric Acid / BOE (HF_BOE)
  if (hfBoe > 0) {
    alerts.push({
      id: 'HF_BOE_SYSTEMIC_TOXICITY',
      severity: !ppe.glovesChemical || !ppe.calciumGluconateReady ? 'CRITICAL' : 'DANGER',
      title: 'CẢNH BÁO ĐỘC TÍNH CẤP TÍNH: AXIT FLOHYDRIC / BOE (F⁻ THẤM MÔ)',
      ghsCodes: ['GHS05', 'GHS06'],
      reactionEquation: 'HF + Ca²⁺(huyết tương)  ──▶  CaF₂↓ (Hoại tử xương & ngưng tim)',
      mechanism:
        'HF phân tử trung hòa thấm sâu qua da không gây đau rát tức thời nhưng liên kết chặt ion Canxi (Ca²⁺) và Magie (Mg²⁺), gây hoại tử mô sâu và rối loạn nhịp tim nguy hiểm tính mạng.',
      immediateAction: ppe.calciumGluconateReady
        ? 'Sử dụng găng butyl kép, kính chắn toàn mặt và không chạm vào cốc thủy tinh (HF ăn mòn thủy tinh — phải dùng cốc nhựa PP/PTFE!).'
        : 'TRANG BỊ NGAY GEL CANXI GLUCONAT 2.5% và găng chống hóa chất trước khi cầm HF/BOE!',
      sinkWashProtocol:
        'Nếu dính da: XẢ NƯỚC DI 15 PHÚT LIÊN TỤC tại bồn rửa + xoa ngay Gel Canxi Gluconat 2.5% và chuyển cấp cứu y tế.',
      recommendedFlowPercent: 100,
      recommendedRinseSeconds: 1500,
    });
  }

  // 6. Piranha-like Acid + H2O2 strong oxidizer
  if (h2o2 > 0 && (hcl > 0 || hno3 > 0 || hfBoe > 0)) {
    alerts.push({
      id: 'ACID_PEROXIDE_EXOTHERMIC',
      severity: 'DANGER',
      title: 'HỖN HỢP AXIT + H₂O₂ (OXY HÓA TỎA NHIỆT & SỦI BỌT KHÍ O₂)',
      ghsCodes: ['GHS03', 'GHS05'],
      reactionEquation: 'H₂O₂ + H⁺  ──▶  [O]* (gốc tự do oxy hóa mạnh) + H₂O + O₂↑',
      mechanism:
        'Dung dịch hoạt hóa gốc oxy tự do ăn mòn hữu cơ/kim loại rất nhanh và tỏa nhiệt tự phân hủy giải phóng khí O₂ liên tục.',
      immediateAction:
        'Tuyệt đối không trộn thêm dung môi hữu cơ (Acetone/IPA) vào bình này và không đậy nút kín.',
      sinkWashProtocol:
        'Để nguội về < 30°C trước khi xả loãng từng phần bằng DI Water (> 70% lưu lượng).',
      recommendedFlowPercent: 75,
      recommendedRinseSeconds: 900,
    });
  }

  // 7. PPE Warning for any hazardous substance
  if (missingPpe.length > 0) {
    alerts.push({
      id: 'PPE_OR_VENTILATION_MISSING',
      severity: hno3 > 0 || hfBoe > 0 || isAquaRegia ? 'DANGER' : 'WARNING',
      title: `THIẾU TRANG BỊ AN TOÀN BẮT BUỘC (${missingPpe.length} mục)`,
      ghsCodes: ['GHS07'],
      reactionEquation: 'Phơi nhiễm hơi hóa chất / Bắn giọt trực tiếp lên da & giác mạc',
      mechanism: `Đang thiếu: ${missingPpe.join('; ')}.`,
      immediateAction:
        'Bật đầy đủ công tắc Găng tay hóa chất, Kính chống bắn và Quạt tủ hút trước khi tiếp tục thao tác.',
      sinkWashProtocol: 'Nếu hóa chất bắn lên người/mắt, dùng ngay vòi nước bồn rửa xả sạch >= 15 phút.',
      recommendedFlowPercent: 80,
      recommendedRinseSeconds: 900,
    });
  }

  // Determine detected mixture name & effective EtchSolutionId
  let detectedMixtureName = 'Cốc Thí Nghiệm Trống';
  let effectiveSolutionId: EtchSolutionId = 'DI_WATER';

  if (totalVolumeMl > 0) {
    if (isAquaRegia) {
      detectedMixtureName =
        Math.abs(hcl / hno3 - 3) < 1.2
          ? 'Nước Cường Toan (Aqua Regia 3 HCl : 1 HNO₃)'
          : 'Hỗn hợp Axit HCl + HNO₃';
      effectiveSolutionId = 'AQUA_REGIA';
    } else if (hno3 > 0 && hfBoe > 0) {
      detectedMixtureName = 'Dung dịch Ăn mòn Silicon HNA (HNO₃ + HF)';
      effectiveSolutionId = 'HNO3_HF';
    } else if (hcl > 0 && h2o2 > 0) {
      detectedMixtureName = 'Hỗn hợp Acid-Peroxide (HCl + H₂O₂)';
      effectiveSolutionId = 'HCl_H2O2';
    } else if (hfBoe > 0) {
      detectedMixtureName = `Dung dịch HF / BOE ${water > 0 ? 'Pha loãng' : '49%'}`;
      effectiveSolutionId = 'HF_BOE';
    } else if (hcl > 0) {
      detectedMixtureName = `Dung dịch HCl ${water > 0 ? 'Pha loãng' : '37%'}`;
      effectiveSolutionId = 'HCl';
    } else if (hno3 > 0) {
      detectedMixtureName = `Dung dịch HNO₃ ${water > 0 ? 'Pha loãng' : '68%'}`;
      effectiveSolutionId = 'HNO3';
    } else if (h2o2 > 0) {
      detectedMixtureName = `Oxy già H₂O₂ ${water > 0 ? 'Pha loãng' : '30%'}`;
      effectiveSolutionId = 'H2O2';
    } else if (acetone > 0) {
      detectedMixtureName = 'Dung môi Acetone (99.5%)';
      effectiveSolutionId = 'ACETONE';
    } else if (ipa > 0) {
      detectedMixtureName = 'Dung môi IPA (99.8%)';
      effectiveSolutionId = 'IPA';
    } else if (photoresist > 0) {
      detectedMixtureName = 'Nhựa cảm quang Photoresist';
      effectiveSolutionId = 'PHOTORESIST';
    } else {
      detectedMixtureName = 'Nước khử ion siêu tinh khiết (DI Water)';
      effectiveSolutionId = 'DI_WATER';
    }
  }

  // Approximate effective active reagent concentration (%)
  const activeAgentMassFraction =
    totalVolumeMl > 0
      ? (hcl * 0.37 +
          hno3 * 0.68 +
          h2o2 * 0.3 +
          hfBoe * 0.49 +
          acetone * 0.995 +
          ipa * 0.998 +
          photoresist * 1.0) /
        totalVolumeMl
      : 0;
  const effectiveAcidConcentrationPercent = Number(
    Math.min(100, Math.max(0, activeAgentMassFraction * 100)).toFixed(1)
  );

  const hasCritical = alerts.some((a) => a.severity === 'CRITICAL');
  const hasDanger = alerts.some((a) => a.severity === 'DANGER');
  const hasWarning = alerts.some((a) => a.severity === 'WARNING');

  const overallRisk: ChemicalSafetyAssessment['overallRisk'] = hasCritical
    ? 'CRITICAL'
    : hasDanger
    ? 'DANGER'
    : hasWarning
    ? 'WARNING'
    : 'SAFE';

  const recommendedSinkFlowPercent =
    alerts.length > 0
      ? Math.max(...alerts.map((a) => a.recommendedFlowPercent))
      : 50;

  return {
    overallRisk,
    isSafeToOperate: !hasCritical && missingPpe.length === 0,
    detectedMixtureName,
    effectiveSolutionId,
    totalVolumeMl,
    effectiveAcidConcentrationPercent,
    alerts,
    missingPpe,
    recommendedSinkFlowPercent,
    requiresEmergencyWash: hasCritical || (hasDanger && missingPpe.length > 0),
  };
}

// =============================================================================
// ARRHENIUS WET ETCHING KINETICS & UNDERCUT / ISOTROPY MODEL
// =============================================================================

interface PairKineticsParam {
  r0UmPerMin: number; // Base etch rate at reference concentration and 25°C (um/min)
  refConcPercent: number;
  reactionOrderN: number; // Concentration exponent (typically 1.0 - 1.5)
  activationEnergyKJPerMol: number; // Ea for Arrhenius exp(-Ea/RT)
  isotropyRatio: number; // lateral undercut / vertical depth ratio (0.0 - 1.0)
  reactionNote: string;
}

const GAS_CONSTANT_KJ_MOL_K = 8.3144626e-3;
const T_REF_K = 298.15; // 25 °C

const PAIR_KINETICS_TABLE: Record<string, PairKineticsParam> = {
  // Silicon Wafer (Si & SiO2 native/thermal)
  'SILICON|HNO3_HF': {
    r0UmPerMin: 18.5,
    refConcPercent: 50,
    reactionOrderN: 1.35,
    activationEnergyKJPerMol: 32.0,
    isotropyRatio: 0.95,
    reactionNote: 'Ăn mòn đẳng hướng HNA: HNO₃ oxy hóa Si thành SiO₂, HF hòa tan thành H₂SiF₆.',
  },
  'SILICON|HF_BOE': {
    r0UmPerMin: 0.45,
    refConcPercent: 49,
    reactionOrderN: 1.15,
    activationEnergyKJPerMol: 28.0,
    isotropyRatio: 0.92,
    reactionNote: 'BOE bóc sạch lớp màng oxit SiO₂ bề mặt nhanh, dừng chọn lọc tại nền Silicon tinh thể.',
  },
  'SILICON|HCl_H2O2': {
    r0UmPerMin: 0.08,
    refConcPercent: 35,
    reactionOrderN: 1.0,
    activationEnergyKJPerMol: 25.0,
    isotropyRatio: 0.5,
    reactionNote: 'Làm sạch SC-2 khử ion kim loại nặng trên wafer Silicon với tổn hao nền tối thiểu.',
  },
  'SILICON|AQUA_REGIA': {
    r0UmPerMin: 0.35,
    refConcPercent: 50,
    reactionOrderN: 1.2,
    activationEnergyKJPerMol: 30.0,
    isotropyRatio: 0.85,
    reactionNote: 'Tẩy vết kim loại/lớp mạ vàng trên đế Silicon.',
  },

  // Borosilicate / Optical Glass
  'GLASS|HF_BOE': {
    r0UmPerMin: 6.8,
    refConcPercent: 49,
    reactionOrderN: 1.3,
    activationEnergyKJPerMol: 34.0,
    isotropyRatio: 1.0,
    reactionNote: 'SiO₂ + 6 HF → H₂SiF₆ + 2 H₂O: Ăn mòn đẳng hướng 1:1 (undercut = chiều sâu đứng).',
  },
  'GLASS|HNO3_HF': {
    r0UmPerMin: 9.2,
    refConcPercent: 50,
    reactionOrderN: 1.3,
    activationEnergyKJPerMol: 35.0,
    isotropyRatio: 1.0,
    reactionNote: 'Ăn mòn kính quang học tốc độ cao đẳng hướng hoàn toàn.',
  },

  // Black Anodized Aluminum 6061
  'ALUMINUM|HCl': {
    r0UmPerMin: 14.0,
    refConcPercent: 37,
    reactionOrderN: 1.25,
    activationEnergyKJPerMol: 38.0,
    isotropyRatio: 0.88,
    reactionNote: '2 Al + 6 HCl → 2 AlCl₃ + 3 H₂↑: Bóc màng Al₂O₃ & hòa tan nhôm sinh khí H₂.',
  },
  'ALUMINUM|AQUA_REGIA': {
    r0UmPerMin: 22.0,
    refConcPercent: 50,
    reactionOrderN: 1.3,
    activationEnergyKJPerMol: 36.0,
    isotropyRatio: 0.92,
    reactionNote: 'Hòa tan nhôm mãnh liệt kèm khói NOₓ & sủi bọt khí.',
  },
  'ALUMINUM|HCl_H2O2': {
    r0UmPerMin: 17.5,
    refConcPercent: 35,
    reactionOrderN: 1.25,
    activationEnergyKJPerMol: 34.0,
    isotropyRatio: 0.9,
    reactionNote: 'Tốc độ ăn mòn nhôm tăng nhờ chất oxy hóa H₂O₂ thúc đẩy hòa tan.',
  },
  'ALUMINUM|HF_BOE': {
    r0UmPerMin: 9.5,
    refConcPercent: 49,
    reactionOrderN: 1.2,
    activationEnergyKJPerMol: 31.0,
    isotropyRatio: 0.9,
    reactionNote: 'HF phá vỡ nhanh màng thụ động oxit Al₂O₃ bảo vệ.',
  },

  // Stainless Steel (Inox 304)
  'STEEL|AQUA_REGIA': {
    r0UmPerMin: 12.5,
    refConcPercent: 50,
    reactionOrderN: 1.3,
    activationEnergyKJPerMol: 42.0,
    isotropyRatio: 0.85,
    reactionNote: 'Nước Cường Toan phá hủy màng thụ động Cr₂O₃ của Inox 304 và hòa tan Fe/Cr/Ni.',
  },
  'STEEL|HCl': {
    r0UmPerMin: 3.8,
    refConcPercent: 37,
    reactionOrderN: 1.2,
    activationEnergyKJPerMol: 44.0,
    isotropyRatio: 0.8,
    reactionNote: 'Tẩy gỉ sét oxit sắt và ăn mòn chậm hợp kim thép Inox.',
  },
  'STEEL|HCl_H2O2': {
    r0UmPerMin: 7.4,
    refConcPercent: 35,
    reactionOrderN: 1.25,
    activationEnergyKJPerMol: 39.0,
    isotropyRatio: 0.85,
    reactionNote: 'Ăn mòn Fe/Cu hiệu quả nhờ ion Cl⁻ và chất oxy hóa H₂O₂.',
  },
  'STEEL|HNO3': {
    r0UmPerMin: 0.65,
    refConcPercent: 68,
    reactionOrderN: 1.0,
    activationEnergyKJPerMol: 30.0,
    isotropyRatio: 0.6,
    reactionNote: 'Thụ động hóa bề mặt Inox (tạo lớp Cr₂O₃ bảo vệ) với ăn mòn sắt tự do rất nhỏ.',
  },

  // Acrylic (PMMA)
  'ACRYLIC|ACETONE': {
    r0UmPerMin: 16.0,
    refConcPercent: 99.5,
    reactionOrderN: 1.4,
    activationEnergyKJPerMol: 24.0,
    isotropyRatio: 0.95,
    reactionNote: 'Acetone hòa tan & làm rạn nứt ứng suất (solvent crazing) mạnh nhựa PMMA Acrylic.',
  },
  'ACRYLIC|PHOTORESIST': {
    r0UmPerMin: 3.2,
    refConcPercent: 100,
    reactionOrderN: 1.1,
    activationEnergyKJPerMol: 22.0,
    isotropyRatio: 0.85,
    reactionNote: 'Dung môi PGMEA trong photoresist có thể làm mờ nhẹ bề mặt Acrylic.',
  },

  // Plywood (Wood)
  'WOOD|HNO3': {
    r0UmPerMin: 2.8,
    refConcPercent: 68,
    reactionOrderN: 1.15,
    activationEnergyKJPerMol: 29.0,
    isotropyRatio: 0.9,
    reactionNote: 'Axit Nitric oxy hóa phá hủy sợi cellulose tạo vết ố vàng nâu.',
  },
  'WOOD|AQUA_REGIA': {
    r0UmPerMin: 3.4,
    refConcPercent: 50,
    reactionOrderN: 1.2,
    activationEnergyKJPerMol: 31.0,
    isotropyRatio: 0.9,
    reactionNote: 'Axit mạnh phân hủy nhanh cấu trúc gỗ cellulose.',
  },
};

function resolveCategoryFallbackKinetics(
  mat: MaterialItem,
  solution: EtchSolutionId
): PairKineticsParam {
  if (solution === 'DI_WATER' || solution === 'IPA' || solution === 'PHOTORESIST') {
    return {
      r0UmPerMin: 0,
      refConcPercent: 100,
      reactionOrderN: 1.0,
      activationEnergyKJPerMol: 20,
      isotropyRatio: 0,
      reactionNote: `${solution} không phản ứng ăn mòn hóa học đáng kể trên ${mat.name}.`,
    };
  }
  if (mat.category === 'Kim loại') {
    if (solution === 'AQUA_REGIA' || solution === 'HCl_H2O2' || solution === 'HCl' || solution === 'HF_BOE') {
      return {
        r0UmPerMin: solution === 'AQUA_REGIA' ? 14.0 : solution === 'HCl_H2O2' ? 9.0 : 5.0,
        refConcPercent: 40,
        reactionOrderN: 1.25,
        activationEnergyKJPerMol: 38.0,
        isotropyRatio: 0.85,
        reactionNote: `Ăn mòn điện hóa nhóm kim loại (${mat.name}) trong dung dịch ${solution}.`,
      };
    }
  }
  if (mat.category === 'Phi kim hữu cơ' && solution === 'ACETONE') {
    return {
      r0UmPerMin: 8.5,
      refConcPercent: 99.5,
      reactionOrderN: 1.3,
      activationEnergyKJPerMol: 24.0,
      isotropyRatio: 0.9,
      reactionNote: `Dung môi hữu cơ Acetone hòa tan/trương nở polymer hữu cơ (${mat.name}).`,
    };
  }
  if (mat.category === 'Vật liệu vô cơ / Bán dẫn' && (solution === 'HF_BOE' || solution === 'HNO3_HF')) {
    return {
      r0UmPerMin: 7.0,
      refConcPercent: 49,
      reactionOrderN: 1.25,
      activationEnergyKJPerMol: 33.0,
      isotropyRatio: 0.96,
      reactionNote: `Flo hóa ăn mòn đẳng hướng vật liệu vô cơ/oxit (${mat.name}).`,
    };
  }
  return {
    r0UmPerMin: 0,
    refConcPercent: 50,
    reactionOrderN: 1.0,
    activationEnergyKJPerMol: 30,
    isotropyRatio: 0,
    reactionNote: `Tốc độ ăn mòn không đáng kể giữa ${mat.name} và ${solution}.`,
  };
}

export interface EtchSimulationInput {
  materialId: MaterialType;
  solutionId: EtchSolutionId;
  concentrationPercent: number; // 0 - 100 %
  bathTempC: number; // 5 - 100 °C
  immersionSeconds: number; // >= 0 s
  initialFeatureWidthUm?: number; // e.g., laser kerf / mask opening width in um
  customMaterials?: readonly MaterialItem[];
}

export interface EtchSimulationResult {
  etchRateUmPerMin: number;
  arrheniusFactor: number;
  concentrationFactor: number;
  verticalDepthUm: number;
  lateralUndercutUm: number;
  isotropyRatio: number;
  initialFeatureWidthUm: number;
  finalFeatureWidthUm: number;
  targetDepthFractionPercent: number;
  reactionMechanism: string;
}

/**
 * Computes wet chemical etching kinetics via simplified Arrhenius equation:
 * R(C, T) = R0 * (C / C_ref)^n * exp(-(Ea / R) * (1/T - 1/T_ref))
 * and isotropic undercut geometry for masked/laser-patterned substrates.
 */
export function computeEtchKinetics(input: EtchSimulationInput): EtchSimulationResult {
  const mat = resolveMaterialItem(input.materialId, input.customMaterials);
  const conc = Math.max(0, Math.min(100, Number.isFinite(input.concentrationPercent) ? input.concentrationPercent : 0));
  const tempC = Math.max(5, Math.min(110, Number.isFinite(input.bathTempC) ? input.bathTempC : 25));
  const timeSec = Math.max(0, Number.isFinite(input.immersionSeconds) ? input.immersionSeconds : 0);
  const initialFeatureWidthUm = Math.max(1, input.initialFeatureWidthUm ?? 120);

  const key = `${mat.id}|${input.solutionId}`;
  const params = PAIR_KINETICS_TABLE[key] ?? resolveCategoryFallbackKinetics(mat, input.solutionId);

  const tKelvin = tempC + 273.15;
  const arrheniusExponent = -(params.activationEnergyKJPerMol / GAS_CONSTANT_KJ_MOL_K) * (1 / tKelvin - 1 / T_REF_K);
  const arrheniusFactor = Math.exp(arrheniusExponent);

  const concRatio = conc <= 0 ? 0 : conc / Math.max(1, params.refConcPercent);
  const concentrationFactor = Math.pow(concRatio, params.reactionOrderN);

  const rawRate = params.r0UmPerMin * concentrationFactor * arrheniusFactor;
  const etchRateUmPerMin = Number(Math.max(0, rawRate).toFixed(3));

  const timeMin = timeSec / 60;
  const verticalDepthUm = Number((etchRateUmPerMin * timeMin).toFixed(2));
  const isotropyRatio = rawRate > 0 ? params.isotropyRatio : 0;
  const lateralUndercutUm = Number((verticalDepthUm * isotropyRatio).toFixed(2));
  const finalFeatureWidthUm = Number((initialFeatureWidthUm + 2 * lateralUndercutUm).toFixed(2));

  const plateThicknessUm = mat.physics.plateThicknessMm * 1000;
  const targetDepthFractionPercent = Number(
    Math.min(100, (verticalDepthUm / Math.max(1, plateThicknessUm)) * 100).toFixed(2)
  );

  return {
    etchRateUmPerMin,
    arrheniusFactor: Number(arrheniusFactor.toFixed(4)),
    concentrationFactor: Number(concentrationFactor.toFixed(4)),
    verticalDepthUm,
    lateralUndercutUm,
    isotropyRatio,
    initialFeatureWidthUm,
    finalFeatureWidthUm,
    targetDepthFractionPercent,
    reactionMechanism: params.reactionNote,
  };
}

export interface EtchTimeSeriesPoint {
  timeSec: number;
  timeMin: number;
  depthUm: number;
  undercutUm: number;
}

export function buildEtchDepthTimeSeries(
  input: EtchSimulationInput,
  steps = 12
): EtchTimeSeriesPoint[] {
  const maxSec = Math.max(60, input.immersionSeconds || 60);
  const kineticsAtZero = computeEtchKinetics({ ...input, immersionSeconds: 0 });
  const rate = kineticsAtZero.etchRateUmPerMin;
  const iso = kineticsAtZero.isotropyRatio;

  const series: EtchTimeSeriesPoint[] = [];
  for (let i = 0; i <= steps; i++) {
    const tSec = Math.round((maxSec * i) / steps);
    const tMin = tSec / 60;
    const depthUm = Number((rate * tMin).toFixed(2));
    const undercutUm = Number((depthUm * iso).toFixed(2));
    series.push({
      timeSec: tSec,
      timeMin: Number(tMin.toFixed(2)),
      depthUm,
      undercutUm,
    });
  }
  return series;
}

// =============================================================================
// SPRAY COATING FILM THICKNESS MODEL (SprayCoatingBooth)
// =============================================================================

export interface SprayCoatingInput {
  finishId: CoatingFinishId;
  pressureBar: number; // 1.0 - 5.0 bar (nominal 2.5 bar)
  nozzleDistanceCm: number; // 10 - 40 cm (nominal 20 cm)
  scanSpeedMmS: number; // 20 - 300 mm/s (nominal 100 mm/s)
  passes: number; // 1 - 10 layers
  coveragePercent?: number; // 0 - 100 % (default 100%)
}

export interface SprayCoatingThicknessResult {
  nominalFinishDftUm: number;
  wetFilmThicknessUm: number;
  dryFilmThicknessUm: number;
  transferEfficiencyPercent: number;
  uniformityScore: number;
  defectStatus: 'optimal' | 'under_coverage' | 'dry_spray' | 'sagging_run';
  defectMessage: string;
}

function parseNominalDftUm(finishId: CoatingFinishId): number {
  const conf = COATING_FINISHES[finishId] || COATING_FINISHES.CLEAR_GLOSS;
  const matched = parseFloat(conf.dryFilmThickness);
  return Number.isFinite(matched) && matched > 0 ? matched : 35;
}

/**
 * Models electrostatic / air-assisted spray coating dry film thickness (um)
 * as a function of atomization pressure, nozzle stand-off distance, scan speed, and passes.
 */
export function computeSprayCoatingThickness(
  input: SprayCoatingInput
): SprayCoatingThicknessResult {
  const nominalFinishDftUm = parseNominalDftUm(input.finishId);
  const pressure = Math.max(0.8, Math.min(6.0, Number.isFinite(input.pressureBar) ? input.pressureBar : 2.5));
  const distCm = Math.max(8, Math.min(50, Number.isFinite(input.nozzleDistanceCm) ? input.nozzleDistanceCm : 20));
  const speed = Math.max(15, Math.min(500, Number.isFinite(input.scanSpeedMmS) ? input.scanSpeedMmS : 100));
  const passes = Math.max(1, Math.min(15, Math.round(input.passes || 1)));
  const cov = Math.max(0, Math.min(100, input.coveragePercent ?? 100));

  // Reference conditions calibrated to match nominal finish DFT at 2 passes, 2.5 bar, 20 cm, 100 mm/s
  const pressureFactor = Math.sqrt(pressure / 2.5);
  const distanceAttenuation = Math.pow(20 / distCm, 0.72);
  const speedFactor = Math.pow(100 / speed, 0.82);

  // Overspray bounceback rises at high pressure (> 3.8 bar) or excessive distance (> 28 cm)
  const oversprayLoss =
    Math.max(0, (pressure - 3.2) * 0.06) + Math.max(0, (distCm - 24) * 0.015);
  const transferEfficiencyPercent = Number(
    Math.max(35, Math.min(94, 85 - oversprayLoss * 100)).toFixed(1)
  );

  // Per-pass dry thickness anchored so 2 passes at nominal yields nominalFinishDftUm
  const basePerPassUm = nominalFinishDftUm / 2;
  const dryFilmThicknessUm = Number(
    (basePerPassUm * passes * pressureFactor * distanceAttenuation * speedFactor * (cov / 100)).toFixed(2)
  );

  // Assume ~55% solid volume for industrial polyurethane / ceramic coatings (~1.8x wet-to-dry)
  const wetFilmThicknessUm = Number((dryFilmThicknessUm * 1.82).toFixed(2));

  let defectStatus: SprayCoatingThicknessResult['defectStatus'] = 'optimal';
  let defectMessage = 'Màng phủ mịn, đồng đều và bám dính tĩnh điện đạt chuẩn.';
  let uniformityPenalty = 0;

  if (cov < 90) {
    defectStatus = 'under_coverage';
    defectMessage = `Độ phủ mới đạt ${cov.toFixed(0)}%, cần phun thêm để kín bề mặt phôi.`;
    uniformityPenalty += 20;
  } else if (distCm > 30 || pressure > 4.2) {
    defectStatus = 'dry_spray';
    defectMessage =
      'Khoảng cách xa / áp lực khí quá mạnh khiến hạt sơn bị khô bay hơi giữa đường (nhám cam / dry spray).';
    uniformityPenalty += 24;
  } else if (
    (nominalFinishDftUm >= 10 && dryFilmThicknessUm > nominalFinishDftUm * 2.2) ||
    distCm < 12
  ) {
    defectStatus = 'sagging_run';
    defectMessage =
      'Màng sơn ướt quá dày / béc quá sát bề mặt — nguy cơ chảy xệ giọt (sagging) và nhăn màng khi sấy UV!';
    uniformityPenalty += 28;
  }

  const uniformityScore = Math.max(40, Math.min(99, Math.round(96 - uniformityPenalty - Math.abs(distCm - 20) * 0.5)));

  return {
    nominalFinishDftUm,
    wetFilmThicknessUm,
    dryFilmThicknessUm,
    transferEfficiencyPercent,
    uniformityScore,
    defectStatus,
    defectMessage,
  };
}
