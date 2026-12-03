import type { MachineId, OperatorPPE } from '../types/lab';
import type { MaterialType } from '../data/materialsConfig';
import type { ChemicalSafetyPpeState } from './chemistryEngine';

export type SopWorkflowId = 'CO2_LASER_CUT' | 'UV_LASER_PROCESS' | 'WET_CHEMICAL_ETCH';

export type SopStepKey =
  | 'power_check'
  | 'cooling_exhaust'
  | 'ppe_compliance'
  | 'workpiece_focus'
  | 'frame_test'
  | 'safety_interlock'
  | 'shutdown_cleanup';

export type SopViolationSeverity = 'MINOR' | 'MAJOR' | 'CRITICAL';

export type FaultId =
  | 'exhaust_failure'
  | 'chiller_overheat'
  | 'mirror_misalignment'
  | 'thermal_runaway_fire'
  | 'chemical_spill';

export interface SopViolation {
  id: string;
  stepKey: SopStepKey;
  severity: SopViolationSeverity;
  pointsDeducted: number;
  message: string;
  timestamp: number;
}

export interface SopAuditEntry {
  id: string;
  kind: 'INFO' | 'STEP_PASS' | 'VIOLATION' | 'FAULT_INJECTED' | 'FAULT_RESOLVED' | 'CERTIFIED';
  message: string;
  scoreAfter: number;
  timestamp: number;
}

export interface SopStepDefinition {
  order: number;
  key: SopStepKey;
  title: string;
  description: string;
  safetyHint: string;
}

export interface SopWorkflowDefinition {
  id: SopWorkflowId;
  title: string;
  shortTitle: string;
  stationId: MachineId | 'chemical_rack';
  requiredWavelengthLabel: string;
  requiredGogglesOD: number;
  steps: SopStepDefinition[];
}

export interface FaultScenarioDefinition {
  id: FaultId;
  title: string;
  shortTitle: string;
  severity: 'WARNING' | 'CRITICAL';
  category: 'OPTICS' | 'THERMAL' | 'EXHAUST' | 'FIRE' | 'CHEMICAL';
  symptom: string;
  physicalImpact: string;
  remediationSteps: string[];
  npcDungAdvice: string;
}

export interface GogglesPreset {
  id: string;
  label: string;
  wavelength: string;
  odRating: number;
  targetDescription: string;
}

export const GOGGLES_PRESETS: GogglesPreset[] = [
  {
    id: 'CO2_OD4',
    label: 'Kính CO₂ 10.6 µm (OD4+)',
    wavelength: '10.6um',
    odRating: 4,
    targetDescription: 'Chuyên dụng Laser CO₂ 10.6 µm (Polycarbonate OD4+)',
  },
  {
    id: 'UV_OD6',
    label: 'Kính UV 355 nm (OD6+)',
    wavelength: '355nm',
    odRating: 6,
    targetDescription: 'Chuyên dụng Laser UV 355 nm (Lọc tử ngoại OD6+)',
  },
  {
    id: 'FIBER_OD6',
    label: 'Kính Fiber 1064 nm (OD6+)',
    wavelength: '1064nm',
    odRating: 6,
    targetDescription: 'Chuyên dụng Laser Fiber 1064 nm (Cận hồng ngoại OD6+)',
  },
  {
    id: 'MULTI_OD7',
    label: 'Kính Đa Phổ EN 207 (OD7+)',
    wavelength: 'all-wavelength',
    odRating: 7,
    targetDescription: 'Bảo vệ toàn dải bước sóng UV / NIR / CO₂ (OD7+)',
  },
];

export const SOP_WORKFLOWS: Record<SopWorkflowId, SopWorkflowDefinition> = {
  CO2_LASER_CUT: {
    id: 'CO2_LASER_CUT',
    title: 'SOP-01: Vận Hành & Cắt Khắc Laser CO₂ (10.6 µm)',
    shortTitle: 'Laser CO₂ (10.6µm)',
    stationId: 'CO2_LASER',
    requiredWavelengthLabel: '10.6 µm',
    requiredGogglesOD: 4,
    steps: [
      {
        order: 1,
        key: 'power_check',
        title: '1. Kiểm tra & đóng Aptomat + Nguồn máy',
        description: 'Đóng Aptomat CB-01/CB-02 và xoay công tắc nguồn máy CO₂ sang ON.',
        safetyHint: 'Kiểm tra điện áp ổn định trước khi cấp cao áp ống phóng CO₂.',
      },
      {
        order: 2,
        key: 'cooling_exhaust',
        title: '2. Bật Chiller & Quạt hút khói',
        description: 'Đảm bảo lưu lượng Chiller >= 2.0 L/min (Normal) và bật quạt hút khói.',
        safetyHint: 'Ống phóng thủy tinh CO₂ sẽ nứt vỡ nếu thiếu nước làm mát.',
      },
      {
        order: 3,
        key: 'ppe_compliance',
        title: '3. Đeo đúng PPE: Kính OD4+ @ 10.6 µm',
        description: 'Chọn kính bảo hộ đúng bước sóng 10.6 µm mật độ quang OD4+ và găng tay bảo hộ.',
        safetyHint: 'Bức xạ 10.6 µm gây bỏng giác mạc tức thì nếu dùng sai kính.',
      },
      {
        order: 4,
        key: 'workpiece_focus',
        title: '4. Cố định phôi & Lấy nét tiêu cự trục Z',
        description: 'Kẹp chặt phôi lên bàn tổ ong và căn chỉnh |Δz| <= 1.0 mm đúng tiêu cự.',
        safetyHint: 'Phôi cong vênh hoặc lệch tiêu cự làm cháy bề mặt và mất nét cắt.',
      },
      {
        order: 5,
        key: 'frame_test',
        title: '5. Chạy thử khung biên (Frame Test)',
        description: 'Bấm Frame Test [F] để xác nhận đầu laser quét gọn trong phạm vi phôi.',
        safetyHint: 'Tránh va chạm đầu cắt với ngàm kẹp phôi.',
      },
      {
        order: 6,
        key: 'safety_interlock',
        title: '6. Đóng nắp Interlock & Phát tia cắt',
        description: 'Đóng kín nắp bảo vệ (Safety Interlock) trước khi bấm Start Cut [C].',
        safetyHint: 'Khóa liên động bắt buộc ngắt tia khi khoang cắt còn mở.',
      },
      {
        order: 7,
        key: 'shutdown_cleanup',
        title: '7. Tắt nguồn đúng trình tự & Vệ sinh sau gia công',
        description: 'Đợi quá trình hoàn tất, ngắt nguồn máy CO₂ và vệ sinh thấu kính/bàn cắt.',
        safetyHint: 'Giữ quạt hút chạy thêm trước khi tắt nguồn để xả hết khí khói.',
      },
    ],
  },
  UV_LASER_PROCESS: {
    id: 'UV_LASER_PROCESS',
    title: 'SOP-02: Vi Gia Công Lạnh Laser UV DPSS (355 nm)',
    shortTitle: 'Laser UV (355nm)',
    stationId: 'UV_LASER',
    requiredWavelengthLabel: '355 nm',
    requiredGogglesOD: 6,
    steps: [
      {
        order: 1,
        key: 'power_check',
        title: '1. Đóng Aptomat & Nguồn nguồn DPSS UV',
        description: 'Đóng Aptomat phòng sạch và bật nguồn cụm Laser UV 355 nm.',
        safetyHint: 'Tinh thể nhân tần UV nhạy cảm với dao động điện áp.',
      },
      {
        order: 2,
        key: 'cooling_exhaust',
        title: '2. Bật Chiller ổn nhiệt & Quạt hút nano',
        description: 'Duy trì Chiller Normal (>= 2.0 L/min) và bật quạt hút bụi mịn/hơi quang hóa.',
        safetyHint: 'Nhiệt độ Chiller lệch làm suy giảm công suất hòa âm bậc 3.',
      },
      {
        order: 3,
        key: 'ppe_compliance',
        title: '3. Đeo đúng PPE: Kính OD6+ @ 355 nm',
        description: 'Chọn kính chống tia tử ngoại 355 nm chuẩn OD6+ và găng ESD chống tĩnh điện.',
        safetyHint: 'Tia UV 355 nm vô hình với mắt người nhưng tổn thương võng mạc vĩnh viễn.',
      },
      {
        order: 4,
        key: 'workpiece_focus',
        title: '4. Kẹp wafer/phôi & Lấy nét chính xác Δz',
        description: 'Cố định phôi chính xác và lấy nét |Δz| <= 0.5 mm trên bàn máy UV.',
        safetyHint: 'Độ sâu trường hội tụ UV rất hẹp (~vài trăm micromet).',
      },
      {
        order: 5,
        key: 'frame_test',
        title: '5. Chạy thử khung biên định vị (Frame Test)',
        description: 'Quét tia dẫn đường kiểm tra biên dạng trước khi phát xung UV.',
        safetyHint: 'Bảo đảm tọa độ khắc nằm đúng vùng die wafer.',
      },
      {
        order: 6,
        key: 'safety_interlock',
        title: '6. Khóa nắp Interlock & Thực thi vi gia công',
        description: 'Đóng kín nắp chống tia UV trước khi bấm phát tia [C].',
        safetyHint: 'Tuyệt đối không mở nắp khoang khi đèn báo UV đang hoạt động.',
      },
      {
        order: 7,
        key: 'shutdown_cleanup',
        title: '7. Tắt nguồn DPSS & Vệ sinh buồng sạch',
        description: 'Ngắt nguồn máy UV sau khi hoàn tất và vệ sinh sạch bàn gá/quang học.',
        safetyHint: 'Bảo vệ bề mặt gương quét Galvo khỏi bụi bám.',
      },
    ],
  },
  WET_CHEMICAL_ETCH: {
    id: 'WET_CHEMICAL_ETCH',
    title: 'SOP-03: Quy Trình Ăn Mòn Hóa Chất Ướt & An Toàn SDS',
    shortTitle: 'Ăn mòn ướt (SDS)',
    stationId: 'chemical_rack',
    requiredWavelengthLabel: 'Hóa chất SDS',
    requiredGogglesOD: 4,
    steps: [
      {
        order: 1,
        key: 'power_check',
        title: '1. Kiểm tra nguồn tủ hút & Chiếu sáng khu ướt',
        description: 'Đảm bảo Aptomat chiếu sáng ON và cấp điện hệ thống khu vực bồn hóa chất.',
        safetyHint: 'Không thao tác hóa chất ăn mòn khi thiếu ánh sáng hoặc mất điện tủ hút.',
      },
      {
        order: 2,
        key: 'cooling_exhaust',
        title: '2. Bật tủ hút khí độc (Fume Hood) & Nước DI',
        description: 'Kích hoạt tủ hút khí độc (`fumeHoodActive`) và kiểm tra nguồn nước DI.',
        safetyHint: 'Hơi axit HCl/HNO₃/HF phải được hút liên tục khỏi vùng hô hấp.',
      },
      {
        order: 3,
        key: 'ppe_compliance',
        title: '3. Trang bị đủ PPE hóa chất (Găng + Kính chống bắn)',
        description: 'Bật đủ găng chịu axit, kính chống văng bắn hóa chất và sẵn sàng Ca-gluconate.',
        safetyHint: 'HF/BOE thấm qua da rất nguy hiểm nếu thiếu găng bảo hộ chuyên dụng.',
      },
      {
        order: 4,
        key: 'workpiece_focus',
        title: '4. Cố định mẫu wafer & Cài thông số bể ăn mòn',
        description: 'Kẹp/giữ mẫu wafer và kiểm soát nhiệt độ bể <= 70°C trước khi pha dung dịch.',
        safetyHint: 'Nhiệt độ bể quá cao làm tăng tốc độ bay hơi axit và ăn mòn ngang.',
      },
      {
        order: 5,
        key: 'frame_test',
        title: '5. Kiểm tra thứ tự pha & Tương thích hóa chất SDS',
        description: 'Pha chế đúng trình tự an toàn (Axit vào Nước) không gây phản ứng CRITICAL.',
        safetyHint: 'Tuyệt đối không trộn H₂O₂ + Acetone hoặc đổ Nước vào Axit đặc.',
      },
      {
        order: 6,
        key: 'safety_interlock',
        title: '6. Vận hành ngâm ăn mòn trong vùng an toàn',
        description: 'Thực hiện chu trình ngâm không phát sinh cảnh báo tràn hoặc tương kỵ.',
        safetyHint: 'Giữ kính chắn tủ hút hạ thấp trong suốt thời gian phản ứng.',
      },
      {
        order: 7,
        key: 'shutdown_cleanup',
        title: '7. Trung hòa, xả rửa DI & Vệ sinh bàn hóa chất',
        description: 'Thực hiện xả rửa bồn DI (`performEmergencySinkRinse`) và dọn sạch cốc hóa chất.',
        safetyHint: 'Không để tồn dư axit trên bề mặt bàn thí nghiệm sau ca thực hành.',
      },
    ],
  },
};

export const FAULT_SCENARIOS: Record<FaultId, FaultScenarioDefinition> = {
  exhaust_failure: {
    id: 'exhaust_failure',
    title: 'Sự cố Quạt Hút Khói Tắt / Nghẽn (Exhaust Failure)',
    shortTitle: 'Nghẽn hút khói',
    severity: 'WARNING',
    category: 'EXHAUST',
    symptom: 'Quạt hút ngừng hoạt động, mật độ khói tăng vọt (> 75 ppm) và muội bám lên thấu kính ZnSe.',
    physicalImpact: 'Muội khói hấp thụ tia laser, làm suy giảm tới ~35% hiệu suất quang học và tăng nhiệt thấu kính.',
    remediationSteps: [
      'Bật lại quạt hút khói công nghiệp (Fume Extractor ON)',
      'Lau sạch muội bám trên thấu kính hội tụ (Clean Optics)',
      'Reset cảm biến Tyndall về mức bình thường',
    ],
    npcDungAdvice:
      'KS. Dũng: "Tắt ngay chu trình cắt, bật lại quạt hút khói rồi vệ sinh muội trên thấu kính trước khi chạy lại để tránh nứt thấu kính do quá nhiệt!"',
  },
  chiller_overheat: {
    id: 'chiller_overheat',
    title: 'Sự cố Quá Nhiệt Nước Làm Mát Chiller (Chiller Overheat)',
    shortTitle: 'Chiller quá nhiệt',
    severity: 'CRITICAL',
    category: 'THERMAL',
    symptom: 'Lưu lượng Chiller tụt xuống < 1.5 L/min, cảnh báo nhiệt độ nước vượt ngưỡng an toàn.',
    physicalImpact: 'Suy giảm công suất laser và kích hoạt Interlock dừng máy khẩn cấp để bảo vệ nguồn phát.',
    remediationSteps: [
      'Dừng chu trình cắt hiện tại (Stop / E-Stop)',
      'Kiểm tra & đưa Chiller về trạng thái Normal (4.8 L/min)',
      'Reset cụm cảm biến an toàn',
    ],
    npcDungAdvice:
      'KS. Dũng: "Ngừng phát tia ngay! Không bao giờ ép máy chạy khi Chiller Overheat vì có thể hỏng ống phóng CO₂ hoặc tinh thể DPSS UV."',
  },
  mirror_misalignment: {
    id: 'mirror_misalignment',
    title: 'Sự cố Lệch Gương Quang Học (Mirror Misalignment)',
    shortTitle: 'Lệch gương tia',
    severity: 'WARNING',
    category: 'OPTICS',
    symptom: 'Tia laser bị lệch khỏi tâm đầu cắt (ΔX = +2.8mm, ΔY = -1.9mm), rãnh cắt bị vát và méo biên dạng.',
    physicalImpact: 'Mất đồng trục quang học khiến một phần chùm tia chạm thành vòi béc, giảm chất lượng vết cắt.',
    remediationSteps: [
      'Tạm dừng gia công (không cắt tiếp khi chùm tia lệch tâm)',
      'Thực hiện căn chỉnh đồng trục 3 gương phản xạ (Align Mirrors)',
      'Chạy lại Frame Test kiểm tra đường dẫn tia',
    ],
    npcDungAdvice:
      'KS. Dũng: "Khi rãnh cắt bị méo lệch một bên, hãy dùng nút Căn Chỉnh Gương Đồng Trục để đưa chùm tia về đúng tâm thấu kính hội tụ."',
  },
  thermal_runaway_fire: {
    id: 'thermal_runaway_fire',
    title: 'Sự cố Cháy Phôi Nhiệt Tích Tụ (Thermal Runaway Fire)',
    shortTitle: 'Cháy phôi khẩn cấp',
    severity: 'CRITICAL',
    category: 'FIRE',
    symptom: 'Cắt nhựa/gỗ với công suất cao & tốc độ quá chậm khiến nhiệt độ phôi vọt > 200°C và bùng khói dày đặc!',
    physicalImpact: 'Ngọn lửa bùng phát trên bàn cắt, kích hoạt còi báo động khẩn cấp và đe dọa cháy buồng máy.',
    remediationSteps: [
      'BẤM NGAY NÚT DỪNG KHẨN CẤP (Emergency Stop / E-Stop)',
      'Bật quạt hút khói hết công suất để xả khói độc',
      'Xác nhận dập lửa & reset cảm biến an toàn (chỉ được reset SAU khi đã bấm E-Stop)',
    ],
    npcDungAdvice:
      'KS. Dũng: "KHẨN CẤP! Bấm E-STOP ngay lập tức để ngắt toàn bộ nguồn điện laser, sau đó giữ quạt hút chạy sạch khói trước khi reset cảm biến!"',
  },
  chemical_spill: {
    id: 'chemical_spill',
    title: 'Sự cố Tràn Hóa Chất Bàn Thí Nghiệm (Chemical Spill SDS)',
    shortTitle: 'Tràn hóa chất SDS',
    severity: 'CRITICAL',
    category: 'CHEMICAL',
    symptom: 'Hóa chất ăn mòn bị văng/tràn ra mặt bàn ướt tầng 2, phát cảnh báo nguy hiểm SDS!',
    physicalImpact: 'Nguy cơ ăn mòn bề mặt và phát sinh khí độc hại nếu không xử lý trung hòa tức thì.',
    remediationSteps: [
      'Đảm bảo bật Tủ hút khí độc & đeo đủ PPE hóa chất (găng + kính chống bắn)',
      'Thực hiện xả rửa trung hòa DI khẩn cấp theo hướng dẫn SDS (`Xả Rửa / Trung Hòa`)',
    ],
    npcDungAdvice:
      'KS. Dũng: "Giữ tủ hút khí độc luôn bật, kiểm tra găng tay chống hóa chất rồi nhấn Xả Rửa / Trung Hòa SDS ngay lập tức!"',
  },
};

export interface SopHardwareStateSnapshot {
  machineId: MachineId;
  isAptomatOn: boolean;
  isCeilingLampsAptomatOn: boolean;
  machinePowerOn: boolean;
  isMachineRunning: boolean;
  isCuttingJob: boolean;
  chillerStatus: 'normal' | 'overheat';
  chillerFlowRate: number;
  isFumeExtractorOn: boolean;
  smokeDensity: number;
  sampleTemperature: number;
  operatorPPE: OperatorPPE;
  chemicalSafetyPpe: ChemicalSafetyPpeState;
  isWorkpieceClamped: boolean;
  focalOffsetMm: number;
  hasRunFrameTest: boolean;
  isLidOpen: boolean;
  interlockTriggered: boolean;
  workstationCleaned: boolean;
  lensContaminationFactor: number;
  mirrorMisalignmentMm: { dx: number; dy: number };
  activeFaults: FaultId[];
  chemicalHasCriticalAlert: boolean;
  chemicalTotalMl: number;
  etchBathTempC: number;
  emergencyWashCompleted: boolean;
}

export interface EvaluatedSopStep {
  definition: SopStepDefinition;
  completed: boolean;
  blockedReason: string | null;
}

export function normalizeWavelengthTag(raw: string): string {
  const s = String(raw || '').toLowerCase().replace(/\s+/g, '');
  if (s === '10600nm' || s === '10.6um' || s === '10.6µm' || s === 'co2') return '10.6um';
  if (s === '355nm' || s === 'uv') return '355nm';
  if (s === '1064nm' || s === 'fiber') return '1064nm';
  if (s === 'all-wavelength' || s === 'all' || s === 'multi') return 'all-wavelength';
  return s;
}

export function getRequiredOpticalSpec(target: SopWorkflowId | MachineId): {
  wavelength: string | null;
  minOD: number;
} {
  if (target === 'CO2_LASER_CUT' || target === 'CO2_LASER') {
    return { wavelength: '10.6um', minOD: 4 };
  }
  if (target === 'UV_LASER_PROCESS' || target === 'UV_LASER') {
    return { wavelength: '355nm', minOD: 6 };
  }
  if (target === 'FIBER_LASER') {
    return { wavelength: '1064nm', minOD: 6 };
  }
  return { wavelength: null, minOD: 0 };
}

/**
 * Validates optical wavelength matching & Optical Density (OD) certification for laser operation.
 */
export function isLaserGogglesCompliant(
  target: SopWorkflowId | MachineId,
  operatorPPE: OperatorPPE
): { compliant: boolean; reason: string | null } {
  const req = getRequiredOpticalSpec(target);
  if (!req.wavelength) return { compliant: true, reason: null };

  const wornTag = normalizeWavelengthTag(operatorPPE.gogglesWavelength);
  const wavelengthOk = wornTag === 'all-wavelength' || wornTag === req.wavelength;

  if (!wavelengthOk) {
    return {
      compliant: false,
      reason: `Đeo sai kính bảo hộ (${operatorPPE.gogglesWavelength}): cần kính bước sóng ${req.wavelength} (OD${req.minOD}+).`,
    };
  }

  if (operatorPPE.gogglesODRating !== undefined && operatorPPE.gogglesODRating < req.minOD) {
    return {
      compliant: false,
      reason: `Mật độ quang học không đủ (OD${operatorPPE.gogglesODRating} < yêu cầu OD${req.minOD}+ cho ${req.wavelength}).`,
    };
  }

  return { compliant: true, reason: null };
}

/**
 * Detects dangerous parameter regime on flammable organics (Acrylic / Wood) that causes thermal runaway fire.
 */
export function detectThermalRunawayCondition(
  machineId: MachineId,
  materialId: MaterialType,
  powerWatts: number,
  speedMmS: number,
  nominalPowerWatts = 80
): boolean {
  if (machineId === 'SENSOR_STATION' || machineId === 'COATING_STATION') return false;
  const isFlammableOrganic = materialId === 'WOOD' || materialId === 'ACRYLIC';
  if (!isFlammableOrganic) return false;
  const powerRatio = nominalPowerWatts > 0 ? powerWatts / nominalPowerWatts : 0;
  const highPower = powerWatts >= 65 || powerRatio >= 0.78;
  const verySlowSpeed = speedMmS <= 6;
  return highPower && verySlowSpeed;
}

export function evaluateSopChecklist(
  workflowId: SopWorkflowId,
  snap: SopHardwareStateSnapshot
): EvaluatedSopStep[] {
  const wf = SOP_WORKFLOWS[workflowId];

  if (workflowId === 'WET_CHEMICAL_ETCH') {
    const step1 = snap.isAptomatOn && snap.isCeilingLampsAptomatOn;
    const step2 = snap.chemicalSafetyPpe.fumeHoodActive;
    const step3 =
      snap.chemicalSafetyPpe.glovesChemical &&
      snap.chemicalSafetyPpe.gogglesSplash &&
      snap.chemicalSafetyPpe.calciumGluconateReady;
    const step4 = snap.isWorkpieceClamped && snap.etchBathTempC <= 70;
    const step5 = !snap.chemicalHasCriticalAlert;
    const step6 = !snap.activeFaults.includes('chemical_spill') && !snap.chemicalHasCriticalAlert && snap.chemicalTotalMl > 0;
    const step7 =
      snap.workstationCleaned &&
      snap.emergencyWashCompleted &&
      !snap.activeFaults.includes('chemical_spill') &&
      snap.chemicalTotalMl === 0;

    const results: [boolean, string | null][] = [
      [step1, step1 ? null : 'Đóng Aptomat CB-01 & CB-02 cho khu vực bàn ướt'],
      [step2, step2 ? null : 'Bật tủ hút khí độc (Fume Hood)'],
      [step3, step3 ? null : 'Bật đủ Găng hóa chất, Kính chống bắn & Ca-gluconate'],
      [step4, step4 ? null : 'Cố định mẫu wafer & đảm bảo nhiệt độ bể <= 70°C'],
      [step5, step5 ? null : 'Tránh phản ứng/pha chế sai thứ tự SDS CRITICAL'],
      [step6, step6 ? null : 'Pha dung dịch hợp lệ và không có tràn hóa chất'],
      [step7, step7 ? null : 'Xả rửa khử ion DI (`performEmergencySinkRinse`) & vệ sinh bàn'],
    ];

    return wf.steps.map((def, idx) => ({
      definition: def,
      completed: results[idx][0],
      blockedReason: results[idx][1],
    }));
  }

  // Laser SOP workflows (CO2_LASER_CUT | UV_LASER_PROCESS)
  const targetMachine: MachineId = workflowId === 'UV_LASER_PROCESS' ? 'UV_LASER' : 'CO2_LASER';
  const step1 =
    (snap.isAptomatOn && snap.isCeilingLampsAptomatOn && snap.machinePowerOn) ||
    (snap.workstationCleaned && !snap.machinePowerOn && snap.hasRunFrameTest);
  const step2 =
    snap.chillerStatus === 'normal' &&
    snap.chillerFlowRate >= 2.0 &&
    snap.isFumeExtractorOn &&
    snap.smokeDensity <= 60;
  const ppeEval = isLaserGogglesCompliant(workflowId, snap.operatorPPE);
  const step3 =
    ppeEval.compliant &&
    (workflowId === 'UV_LASER_PROCESS' ? snap.operatorPPE.glovesESD : true);
  const focusTol = workflowId === 'UV_LASER_PROCESS' ? 0.5 : 1.0;
  const step4 = snap.isWorkpieceClamped && Math.abs(snap.focalOffsetMm) <= focusTol;
  const step5 = snap.hasRunFrameTest;
  const step6 = !snap.isLidOpen && !snap.interlockTriggered && snap.activeFaults.length === 0;
  const step7 =
    snap.workstationCleaned &&
    !snap.isCuttingJob &&
    !snap.machinePowerOn &&
    snap.lensContaminationFactor <= 0.05;

  const reasons: (string | null)[] = [
    step1 ? null : 'Đóng Aptomat và bật công tắc nguồn máy',
    step2 ? null : 'Bật Chiller (>= 2.0 L/min) và Quạt hút khói (khói <= 60 ppm)',
    step3
      ? null
      : ppeEval.reason || 'Cần đeo găng ESD khi thao tác hệ Laser UV phòng sạch',
    step4 ? null : `Cố định phôi & đưa trục Z về tiêu cự (|Δz| <= ${focusTol} mm)`,
    step5 ? null : 'Chạy thử khung biên (Frame Test [F]) trong phạm vi phôi',
    step6
      ? null
      : snap.isLidOpen
        ? 'Đóng nắp bảo vệ (Safety Interlock [O]) trước khi phát tia'
        : snap.activeFaults.length > 0
          ? `Xử lý sự cố đang hoạt động: ${snap.activeFaults.join(', ')}`
          : 'Khóa liên động Interlock đang ngắt',
    step7 ? null : 'Hoàn tất gia công, tắt công tắc nguồn máy & vệ sinh bàn/thấu kính',
  ];

  const completedFlags = [step1, step2, step3, step4, step5, step6, step7];
  void targetMachine;

  return wf.steps.map((def, idx) => ({
    definition: def,
    completed: completedFlags[idx],
    blockedReason: reasons[idx],
  }));
}

export interface PreFireSafetyGateResult {
  allowed: boolean;
  blockingViolations: Omit<SopViolation, 'id' | 'timestamp'>[];
  minorWarnings: Omit<SopViolation, 'id' | 'timestamp'>[];
}

/**
 * Evaluates all SOP interlocks & PPE requirements before laser emission starts.
 */
export function evaluatePreFireSafetyGate(
  target: SopWorkflowId | MachineId,
  snap: SopHardwareStateSnapshot
): PreFireSafetyGateResult {
  const blockingViolations: Omit<SopViolation, 'id' | 'timestamp'>[] = [];
  const minorWarnings: Omit<SopViolation, 'id' | 'timestamp'>[] = [];

  if (!snap.isAptomatOn || !snap.machinePowerOn) {
    blockingViolations.push({
      stepKey: 'power_check',
      severity: 'MINOR',
      pointsDeducted: 10,
      message: 'Chưa đóng Aptomat hoặc chưa bật công tắc nguồn máy trước khi chạy.',
    });
  }

  if (snap.chillerStatus === 'overheat' || snap.chillerFlowRate < 2.0) {
    blockingViolations.push({
      stepKey: 'cooling_exhaust',
      severity: 'CRITICAL',
      pointsDeducted: 20,
      message: 'Hệ thống làm mát Chiller quá nhiệt hoặc thiếu lưu lượng nước (< 2.0 L/min).',
    });
  }

  if (!snap.isFumeExtractorOn || snap.smokeDensity > 60) {
    blockingViolations.push({
      stepKey: 'cooling_exhaust',
      severity: 'MAJOR',
      pointsDeducted: 15,
      message: 'Quạt hút khói đang tắt hoặc mật độ khói khoang cắt vượt ngưỡng 60 ppm.',
    });
  }

  const ppe = isLaserGogglesCompliant(target, snap.operatorPPE);
  if (!ppe.compliant) {
    blockingViolations.push({
      stepKey: 'ppe_compliance',
      severity: 'CRITICAL',
      pointsDeducted: 25,
      message: `VI PHẠM PPE NGHIÊM TRỌNG: ${ppe.reason}`,
    });
  }

  if (!snap.isWorkpieceClamped) {
    blockingViolations.push({
      stepKey: 'workpiece_focus',
      severity: 'MAJOR',
      pointsDeducted: 10,
      message: 'Phôi gia công chưa được kẹp cố định lên bàn máy!',
    });
  }

  if (snap.isLidOpen) {
    blockingViolations.push({
      stepKey: 'safety_interlock',
      severity: 'CRITICAL',
      pointsDeducted: 20,
      message: 'VI PHẠM SAFETY INTERLOCK: Nắp khoang bảo vệ đang mở — chặn phát tia laser!',
    });
  }

  if (snap.activeFaults.length > 0) {
    blockingViolations.push({
      stepKey: 'safety_interlock',
      severity: 'CRITICAL',
      pointsDeducted: 15,
      message: `Không thể phát tia khi chưa khắc phục sự cố: ${snap.activeFaults.join(', ')}.`,
    });
  }

  if (!snap.hasRunFrameTest) {
    minorWarnings.push({
      stepKey: 'frame_test',
      severity: 'MINOR',
      pointsDeducted: 5,
      message: 'Bỏ qua bước kiểm tra khung biên (Frame Test) trước khi cắt.',
    });
  }

  return {
    allowed: blockingViolations.length === 0,
    blockingViolations,
    minorWarnings,
  };
}
