import React, { useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useLabStore } from '../../store/useLabStore';
import { FAULT_SCENARIOS, SOP_WORKFLOWS } from '../../utils/sopEngine';
import {
  MessageSquare,
  Sparkles,
  Zap,
  Activity,
  Layers,
  FlaskConical,
  Award,
  ChevronRight,
  ShieldAlert,
  ArrowLeft,
} from 'lucide-react';
import { LabModalShell, MetricTile, LabAccordionItem } from './primitives/LabUI';

interface TopicData {
  id: string;
  title: string;
  category: string;
  icon: any;
  accent: string;
  speech: string[];
  keySpecs: { label: string; value: string }[];
}

const NPC_TOPICS: TopicData[] = [
  {
    id: 'CO2_LASER',
    title: 'Laser CO₂ Công Nghiệp (10.6 µm)',
    category: 'Cắt nhiệt phi kim',
    icon: Zap,
    accent: 'text-cyan-300 border-cyan-500/30 bg-cyan-500/[0.06]',
    speech: [
      'Laser CO₂ chủ lực gia công vật liệu phi kim và hữu cơ như gỗ, mica (acrylic), cao su và thủy tinh.',
      'Kích thích hỗn hợp khí CO₂, N₂, He bằng cao tần để phát bước sóng 10.6 µm hồng ngoại xa, hấp thụ mạnh bởi liên kết phân tử phi kim.',
      'Không cắt kim loại phản xạ cao (đồng, nhôm trần) thiếu khí trợ lực áp suất cao để tránh phản xạ ngược làm hỏng thấu kính ZnSe.',
    ],
    keySpecs: [
      { label: 'Bước sóng', value: '10.6 µm' },
      { label: 'Cơ chế', value: 'Bốc hơi nhiệt' },
      { label: 'Vật liệu', value: 'Gỗ, Mica, Kính' },
      { label: 'Khí trợ lực', value: 'Air / O₂' },
    ],
  },
  {
    id: 'UV_LASER',
    title: 'Laser Tử Ngoại UV (355 nm)',
    category: 'Gia công lạnh quang hóa',
    icon: Sparkles,
    accent: 'text-purple-300 border-purple-500/30 bg-purple-500/[0.06]',
    speech: [
      'Công nghệ Cold Ablation sử dụng tinh thể DPSS nhân tần 3 phát bức xạ tử ngoại bước sóng 355 nm.',
      'Photon 3.49 eV bẻ gãy trực tiếp liên kết hóa học, loại bỏ vật liệu với vùng ảnh hưởng nhiệt (HAZ) gần bằng 0.',
      'Tối ưu để vi gia công wafer Silicon, khoan micro-vias mạch dẻo FPC và đánh dấu kính quang học.',
    ],
    keySpecs: [
      { label: 'Bước sóng', value: '355 nm' },
      { label: 'Năng lượng', value: '3.49 eV' },
      { label: 'Đặc tính', value: 'Zero HAZ' },
      { label: 'Ứng dụng', value: 'Silicon, PCB' },
    ],
  },
  {
    id: 'FIBER_LASER',
    title: 'Laser Fiber & Đầu Galvo (1064 nm)',
    category: 'Khắc kim loại tốc độ cao',
    icon: Zap,
    accent: 'text-amber-300 border-amber-500/30 bg-amber-500/[0.06]',
    speech: [
      'Sợi quang pha tạp Ytterbium phát bước sóng 1064 nm chất lượng chùm tia đơn mốt M² < 1.3.',
      'Đầu quét điện từ Galvanometer xoay gương siêu nhẹ đạt tốc độ quét 7.000 – 10.000 mm/s.',
      'Chuyên khắc sâu, serial, mã QR và đánh dấu kim loại Inox SUS304, Titan, Nhôm.',
    ],
    keySpecs: [
      { label: 'Bước sóng', value: '1064 nm' },
      { label: 'Tốc độ Galvo', value: '≤ 7.000 mm/s' },
      { label: 'Tuổi thọ', value: '> 100.000 h' },
      { label: 'Vật liệu', value: 'Inox, Ti, Al' },
    ],
  },
  {
    id: 'SENSOR_STATION',
    title: 'Cụm Cảm Biến & Interlock',
    category: 'Quang học, nhiệt & VOC',
    icon: Activity,
    accent: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/[0.06]',
    speech: [
      'Giám sát an toàn phòng thí nghiệm laser công suất cao theo thời gian thực.',
      'Tích hợp Thermopile đo công suất, Pyrometer hồng ngoại 0–1000°C, lưu lượng Chiller và cảm biến khí độc VOC.',
      'Safety Interlock tự động ngắt phát tia dưới 15 ms khi quá nhiệt hoặc nắp buồng cắt mở.',
    ],
    keySpecs: [
      { label: 'Công suất', value: 'Thermopile' },
      { label: 'Nhiệt độ', value: '0–1000°C IR' },
      { label: 'Ngắt Interlock', value: '< 15 ms' },
      { label: 'Khí & khói', value: 'VOC, CO' },
    ],
  },
  {
    id: 'COATING_STATION',
    title: 'Buồng Phủ & Sấy UV (395 nm)',
    category: 'Hoàn thiện bề mặtCleanroom',
    icon: Layers,
    accent: 'text-sky-300 border-sky-500/30 bg-sky-500/[0.06]',
    speech: [
      'Xử lý bảo vệ chống oxy hóa và hoàn thiện bề mặt phôi sau gia công laser.',
      'Bàn xoay 360° kết hợp đèn LED UV 395 nm đóng rắn màng polymer trong 5–15 giây.',
      'Hỗ trợ các lớp phủ Clear Gloss, Matte Black, Metallic Cyan và chống tĩnh điện ESD.',
    ],
    keySpecs: [
      { label: 'Đèn UV', value: '395 nm LED' },
      { label: 'Bàn xoay', value: '360° tự động' },
      { label: 'Thời gian sấy', value: '5 – 15 s' },
      { label: 'Vật liệu phủ', value: 'Gloss, ESD' },
    ],
  },
  {
    id: 'CHEMISTRY_WET_ETCH',
    title: 'Khu Hóa Chất & Khắc Ướt',
    category: 'Ăn mòn & tẩy rửa Wafer',
    icon: FlaskConical,
    accent: 'text-amber-300 border-amber-500/30 bg-amber-500/[0.06]',
    speech: [
      'Khu pha chế dung dịch khắc ướt và tẩy rửa wafer bán dẫn trên tầng 2.',
      'Bao gồm HCl 37%, HNO₃ 68%, H₂O₂ 30%; tỉ lệ 3 HCl : 1 HNO₃ tạo Aqua Regia, kết hợp H₂O₂ tẩy cặn hữu cơ.',
      'Quy tắc bắt buộc: luôn đổ axit vào nước, dùng bồn rửa DI Water tráng sạch sau thao tác.',
    ],
    keySpecs: [
      { label: 'Hóa chất', value: 'HCl, HNO₃, H₂O₂' },
      { label: 'Hỗn hợp', value: 'Aqua Regia' },
      { label: 'Nước rửa', value: 'DI Water' },
      { label: 'Bảo hộ GHS', value: 'Găng & Kính' },
    ],
  },
];

export function NpcDialogModal({ previewOpen = false }: { previewOpen?: boolean } = {}) {
  const {
    isNpcDialogOpen,
    closeNpcDialog,
    npcCurrentTopic,
    setNpcTopic,
    sopWorkflowId,
    sopScore,
    activeFaults,
    sopViolations,
    resolveFault,
    triggerEmergencyStop,
  } = useLabStore(
    useShallow((s) => ({
      isNpcDialogOpen: s.isNpcDialogOpen,
      closeNpcDialog: s.closeNpcDialog,
      npcCurrentTopic: s.npcCurrentTopic,
      setNpcTopic: s.setNpcTopic,
      sopWorkflowId: s.sopWorkflowId,
      sopScore: s.sopScore,
      activeFaults: s.activeFaults,
      sopViolations: s.sopViolations,
      resolveFault: s.resolveFault,
      triggerEmergencyStop: s.triggerEmergencyStop,
    }))
  );

  useEffect(() => {
    if (isNpcDialogOpen && typeof document !== 'undefined' && document.pointerLockElement) {
      document.exitPointerLock();
    }
  }, [isNpcDialogOpen]);

  const handleCloseDialog = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    closeNpcDialog();
    if (useLabStore.getState().appMode === 'sandbox') {
      try {
        const canvas = document.querySelector('canvas');
        if (canvas && typeof canvas.requestPointerLock === 'function') {
          const p = canvas.requestPointerLock();
          if (p && typeof p.catch === 'function') {
            p.catch(() => {});
          }
        }
      } catch {
        // Safe fallback if browser blocks pointer lock
      }
    }
  };

  if (!previewOpen && !isNpcDialogOpen) return null;

  const isSopDiagnosticView = npcCurrentTopic === 'SOP_FAULT_DIAGNOSTICS';
  const currentTopicData = NPC_TOPICS.find((t) => t.id === npcCurrentTopic) || null;
  const headerTitle = isSopDiagnosticView
    ? 'Chẩn đoán sự cố & SOP'
    : currentTopicData
    ? currentTopicData.title
    : 'KS. Nguyễn Văn Dũng';

  return (
    <LabModalShell
      isOpen={previewOpen || isNpcDialogOpen}
      onClose={() => handleCloseDialog()}
      title={headerTitle}
      icon={<MessageSquare className="w-4 h-4" />}
      badge={
        activeFaults.length > 0 ? (
          <span className="px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-400/40 text-rose-300 font-mono text-[10px] font-semibold tabular-nums">
            {activeFaults.length} sự cố
          </span>
        ) : (
          <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 font-mono text-[10px] font-semibold tabular-nums">
            SOP {sopScore}/100
          </span>
        )
      }
      headerRight={
        isSopDiagnosticView || currentTopicData ? (
          <button
            type="button"
            onClick={() => setNpcTopic(null)}
            className="px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs text-slate-300 flex items-center gap-1 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Chủ đề</span>
          </button>
        ) : null
      }
      maxWidthClass="max-w-4xl"
      bodyClassName="p-4 sm:p-5"
      ariaLabel="Cố vấn kỹ thuật KS. Nguyễn Văn Dũng"
      footer={
        <div className="flex items-center justify-between gap-2">
          {isSopDiagnosticView || currentTopicData ? (
            <button
              type="button"
              onClick={() => setNpcTopic(null)}
              className="px-3.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs font-medium text-slate-300 flex items-center gap-1.5 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Danh sách chủ đề</span>
            </button>
          ) : (
            <span className="text-[11px] font-mono text-slate-400">Tầng 2 · Cố vấn kỹ thuật</span>
          )}
          <button
            type="button"
            onClick={handleCloseDialog}
            className="px-4 py-1.5 rounded-xl bg-lab-accent hover:bg-cyan-300 text-slate-950 text-xs font-semibold transition-colors"
          >
            Đóng [X]
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-[210px,1fr] gap-4 items-start">
        {/* Compact NPC card */}
        <aside className="p-3.5 rounded-2xl bg-white/[0.025] border border-white/[0.08] flex md:flex-col items-center md:text-center gap-3">
          <div className="relative w-14 h-14 md:w-20 md:h-20 rounded-full p-0.5 bg-gradient-to-br from-lab-accent via-sky-500 to-indigo-500 flex-shrink-0">
            <div className="w-full h-full rounded-full bg-slate-900 overflow-hidden flex items-center justify-center border border-slate-800">
              <div className="relative flex flex-col items-center justify-center scale-75">
                <div className="w-11 h-11 rounded-full bg-amber-200 border border-slate-700 relative">
                  <div className="absolute top-3.5 left-1.5 right-1.5 h-2.5 rounded-sm border border-cyan-400 bg-cyan-400/30" />
                </div>
                <div className="w-16 h-8 bg-slate-100 rounded-t-2xl mt-1 border-t border-slate-300" />
              </div>
            </div>
            <div className="absolute bottom-0 right-0 w-5 h-5 rounded-full bg-emerald-500 border-2 border-slate-900 flex items-center justify-center text-white">
              <Award className="w-2.5 h-2.5" />
            </div>
          </div>

          <div className="flex-1 min-w-0 w-full">
            <h3 className="text-sm font-semibold text-white truncate">KS. Nguyễn Văn Dũng</h3>
            <p className="text-[11px] font-mono text-lab-accent truncate">Cố vấn Quang học &amp; Bán dẫn</p>
            <div className="hidden md:grid grid-cols-1 gap-1.5 mt-3 text-left">
              <MetricTile
                label="Trạng thái"
                value="Sẵn sàng"
                valueClassName="text-xs text-emerald-300"
              />
              <MetricTile label="Điểm SOP" value={`${sopScore}/100`} valueClassName="text-xs text-cyan-300" />
            </div>
          </div>
        </aside>

        {/* Main view */}
        <div className="space-y-3 min-w-0">
          {isSopDiagnosticView ? (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <MetricTile
                  label="Quy trình"
                  value={SOP_WORKFLOWS[sopWorkflowId].title}
                  valueClassName="text-xs text-cyan-300 truncate"
                />
                <MetricTile
                  label="Vi phạm / Sự cố"
                  value={`${sopViolations.length} / ${activeFaults.length}`}
                  valueClassName={activeFaults.length > 0 ? 'text-xs text-rose-300' : 'text-xs text-emerald-300'}
                />
              </div>

              {activeFaults.length > 0 ? (
                <div className="space-y-2">
                  {activeFaults.map((fid) => {
                    const fDef = FAULT_SCENARIOS[fid];
                    return (
                      <LabAccordionItem
                        key={fid}
                        title={fDef.title}
                        icon={<ShieldAlert className="w-4 h-4 text-rose-400" />}
                        defaultOpen={true}
                        badge={
                          <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                            {fid === 'thermal_runaway_fire' && (
                              <button
                                type="button"
                                onClick={triggerEmergencyStop}
                                className="px-2 py-0.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-bold"
                              >
                                E-STOP
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => resolveFault(fid)}
                              className="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold"
                            >
                              Khắc phục
                            </button>
                          </div>
                        }
                      >
                        <p className="text-xs text-rose-200 pt-1">{fDef.npcDungAdvice}</p>
                        <ul className="list-disc pl-4 text-xs text-slate-300 space-y-1 mt-1.5">
                          {fDef.remediationSteps.map((step, i) => (
                            <li key={i}>{step}</li>
                          ))}
                        </ul>
                      </LabAccordionItem>
                    );
                  })}
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200">
                  Không có sự cố khẩn cấp. Vi phạm SOP ghi nhận: {sopViolations.length}.
                </div>
              )}

              <LabAccordionItem title="Trình tự 7 bước SOP chuẩn" subtitle="Tham chiếu nhanh" defaultOpen={false}>
                <ol className="list-decimal pl-4 text-xs text-slate-300 space-y-1 pt-1">
                  <li>Đóng Aptomat &amp; cấp nguồn chính</li>
                  <li>Bật Chiller &amp; hệ thống hút khói</li>
                  <li>Đeo kính bảo hộ đúng bước sóng OD</li>
                  <li>Kẹp phôi &amp; căn tiêu cự</li>
                  <li>Chạy Frame Test kiểm vùng cắt</li>
                  <li>Đóng nắp Interlock trước khi phát tia</li>
                  <li>Tắt nguồn &amp; vệ sinh khoang máy</li>
                </ol>
              </LabAccordionItem>
            </>
          ) : !currentTopicData ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setNpcTopic('SOP_FAULT_DIAGNOSTICS')}
                className="sm:col-span-2 p-3 rounded-xl border border-rose-500/35 bg-rose-500/[0.08] hover:bg-rose-500/[0.12] text-left transition-colors flex items-center gap-3"
              >
                <div className="w-8 h-8 rounded-lg bg-slate-900/80 border border-rose-400/40 flex items-center justify-center text-rose-300 flex-shrink-0">
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-semibold text-white truncate">
                    Chẩn đoán sự cố &amp; SOP ({sopScore}/100)
                  </div>
                  <div className="text-[11px] text-rose-200/80 truncate">
                    {activeFaults.length > 0
                      ? `${activeFaults.length} sự cố cần xử lý`
                      : 'Xử lý cháy phôi, nghẽn khói, chiller & SDS'}
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 flex-shrink-0" />
              </button>

              {NPC_TOPICS.map((topic) => {
                const IconComponent = topic.icon;
                return (
                  <button
                    type="button"
                    key={topic.id}
                    onClick={() => setNpcTopic(topic.id)}
                    className={`p-3 rounded-xl border text-left transition-colors flex items-center gap-2.5 hover:border-white/25 ${topic.accent}`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-slate-900/80 border border-white/10 flex items-center justify-center flex-shrink-0">
                      <IconComponent className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-white truncate">
                        {topic.title.split('(')[0]}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">{topic.category}</div>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-500 flex-shrink-0" />
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              {/* Key Specs first */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {currentTopicData.keySpecs.map((spec) => (
                  <MetricTile key={spec.label} label={spec.label} value={spec.value} valueClassName="text-xs text-white" />
                ))}
              </div>

              {/* Condensed accordions instead of stacked paragraphs */}
              {currentTopicData.speech.map((paragraph, idx) => (
                <LabAccordionItem
                  key={idx}
                  title={idx === 0 ? 'Tổng quan' : idx === 1 ? 'Cơ chế & Vật lý' : 'Lưu ý vận hành'}
                  defaultOpen={idx === 0}
                >
                  <p className="text-xs text-slate-300 leading-relaxed pt-1">{paragraph}</p>
                </LabAccordionItem>
              ))}
            </div>
          )}
        </div>
      </div>
    </LabModalShell>
  );
}
