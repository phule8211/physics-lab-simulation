import React, { useEffect } from 'react';
import { Keyboard, Compass, Zap, Sparkles } from 'lucide-react';
import { useLabStore } from '../../store/useLabStore';
import { LabModalShell, LabAccordionItem } from './primitives/LabUI';

export function HelpGuideModal({ previewOpen = false }: { previewOpen?: boolean } = {}) {
  const isHelpModalOpen = useLabStore((state) => state.isHelpModalOpen);
  const closeHelpModal = useLabStore((state) => state.closeHelpModal);

  useEffect(() => {
    if (isHelpModalOpen && typeof document !== 'undefined' && document.pointerLockElement) {
      document.exitPointerLock();
    }
  }, [isHelpModalOpen]);

  const shortcutGroups = [
    {
      title: 'Di chuyển & Góc nhìn',
      subtitle: 'Điều khiển nhân vật & camera',
      icon: <Compass className="w-4 h-4 text-lab-accent" />,
      defaultOpen: true,
      shortcuts: [
        { key: 'W A S D', label: 'Di chuyển trong lab' },
        { key: 'Shift', label: 'Chạy nhanh (7.5 m/s)' },
        { key: 'Space', label: 'Nhảy nhẹ' },
        { key: '9', label: 'Bật/tắt Doraemon 3P' },
        { key: 'Chuột', label: 'Khóa/mở góc nhìn' },
      ],
    },
    {
      title: 'Trạm máy & Gia công',
      subtitle: 'Tương tác buồng cắt 3D',
      icon: <Zap className="w-4 h-4 text-amber-400" />,
      defaultOpen: false,
      shortcuts: [
        { key: 'E', label: 'Vào/thoát trạm máy' },
        { key: 'Tab', label: 'Thu/mở bảng lý thuyết' },
        { key: '1 – 5', label: 'Chuyển nhanh trạm' },
        { key: 'O', label: 'Mở/đóng nắp Interlock' },
        { key: 'C', label: 'Chạy/dừng laser' },
        { key: 'M', label: 'Đổi phôi vật liệu' },
      ],
    },
    {
      title: 'Công cụ & Hiển thị',
      subtitle: 'CAD, Soi mẫu & Hiệu năng',
      icon: <Sparkles className="w-4 h-4 text-cyan-300" />,
      defaultOpen: false,
      shortcuts: [
        { key: 'T', label: 'Vector CAD Studio' },
        { key: 'G', label: 'Soi phôi 3D' },
        { key: 'F', label: 'Khung định vị' },
        { key: 'X', label: 'Chế độ X-Ray' },
        { key: 'P', label: 'Hiệu năng WebGL' },
        { key: 'H / ESC', label: 'Mở/đóng bảng này' },
      ],
    },
  ];

  return (
    <LabModalShell
      isOpen={previewOpen || isHelpModalOpen}
      onClose={closeHelpModal}
      title="Phím tắt & Điều khiển"
      icon={<Keyboard className="w-4 h-4" />}
      badge={
        <span className="px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/10 font-mono text-[10px] text-slate-400">
          H / ESC
        </span>
      }
      maxWidthClass="max-w-2xl"
      bodyClassName="p-4 sm:p-5 space-y-2.5"
      ariaLabel="Hướng dẫn điều khiển & phím tắt phòng thí nghiệm"
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] font-mono text-slate-400">
            Thanh đáy hỗ trợ chạm nhanh trên di động
          </span>
          <button
            type="button"
            onClick={closeHelpModal}
            className="px-4 py-1.5 rounded-xl bg-lab-accent hover:bg-cyan-300 text-slate-950 text-xs font-semibold transition-colors"
          >
            Đóng
          </button>
        </div>
      }
    >
      {shortcutGroups.map((group) => (
        <LabAccordionItem
          key={group.title}
          title={group.title}
          subtitle={group.subtitle}
          icon={group.icon}
          badge={
            <span className="text-[10px] font-mono tabular-nums text-slate-400">
              {group.shortcuts.length}
            </span>
          }
          defaultOpen={group.defaultOpen}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            {group.shortcuts.map((sc) => (
              <div
                key={sc.key}
                className="px-3 py-2 rounded-lg bg-white/[0.02] border border-white/[0.06] flex items-center justify-between gap-2"
              >
                <span className="text-xs text-slate-300">{sc.label}</span>
                <kbd className="px-2 py-0.5 rounded-md bg-slate-800/90 border border-white/10 text-lab-accent text-[11px] font-mono font-semibold flex-shrink-0">
                  {sc.key}
                </kbd>
              </div>
            ))}
          </div>
        </LabAccordionItem>
      ))}
    </LabModalShell>
  );
}
