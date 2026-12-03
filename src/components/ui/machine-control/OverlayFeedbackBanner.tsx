import React, { useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  AlertTriangle,
  CheckCircle2,
  MousePointerClick,
  ShieldAlert,
  X,
  Zap,
} from 'lucide-react';
import { useLabStore, ActionToast } from '../../../store/useLabStore';

/**
 * Isolated floating 1-line toast host shown when the machine drawer is dismissed/hidden.
 */
export function FloatingToastOnly() {
  const { actionMessage, clearActionMessage } = useLabStore(
    useShallow((s) => ({
      actionMessage: s.actionMessage,
      clearActionMessage: s.clearActionMessage,
    }))
  );

  useEffect(() => {
    if (!actionMessage) return;
    const timer = setTimeout(() => {
      clearActionMessage();
    }, 3600);
    return () => clearTimeout(timer);
  }, [actionMessage, clearActionMessage]);

  if (!actionMessage) return null;

  return (
    <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 pointer-events-auto max-w-[90vw] sm:max-w-md px-2">
      <ToastNotification message={actionMessage} onClose={clearActionMessage} />
    </div>
  );
}

/**
 * Top-center compact feedback toast & minimal sandbox cursor pill rendered independently of drawer width.
 * Subscribes atomically to actionMessage, isPointerLocked, and isCuttingJob.
 */
export function OverlayFeedbackBanners() {
  const { appMode, actionMessage, clearActionMessage, isPointerLocked, isCuttingJob } = useLabStore(
    useShallow((s) => ({
      appMode: s.appMode,
      actionMessage: s.actionMessage,
      clearActionMessage: s.clearActionMessage,
      isPointerLocked: s.isPointerLocked,
      isCuttingJob: s.isCuttingJob,
    }))
  );

  useEffect(() => {
    if (!actionMessage) return;
    const timer = setTimeout(() => {
      clearActionMessage();
    }, 3600);
    return () => clearTimeout(timer);
  }, [actionMessage, clearActionMessage]);

  return (
    <>
      {actionMessage && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 pointer-events-auto max-w-[90vw] sm:max-w-md px-2">
          <ToastNotification message={actionMessage} onClose={clearActionMessage} />
        </div>
      )}
      {appMode === 'sandbox' && (
        <CursorGuideBanner isPointerLocked={isPointerLocked} isCuttingJob={isCuttingJob} />
      )}
    </>
  );
}

function CursorGuideBanner({
  isPointerLocked,
  isCuttingJob = false,
}: {
  isPointerLocked: boolean;
  isCuttingJob?: boolean;
}) {
  const [isDismissed, setIsDismissed] = React.useState(false);
  if (isPointerLocked || isCuttingJob || isDismissed) return null;

  const handleLockCursor = () => {
    if (typeof document === 'undefined') return;
    document.querySelector('canvas')?.requestPointerLock();
  };

  return (
    <div className="fixed top-16 left-1/2 -translate-x-1/2 z-30 pointer-events-auto">
      <div className="lab-pill rounded-full px-2.5 py-1 flex items-center gap-2 text-[11px] text-slate-300">
        <button
          type="button"
          onClick={handleLockCursor}
          title="Nhấp hoặc ấn WASD / ESC để ẩn con trỏ chuột và tiếp tục điều khiển 3D"
          className="inline-flex items-center gap-1.5 hover:text-white transition-colors"
        >
          <MousePointerClick className="w-3.5 h-3.5 text-lab-accent" />
          <span className="whitespace-nowrap">Ẩn chuột: Click / ESC</span>
        </button>
        <button
          type="button"
          onClick={() => setIsDismissed(true)}
          className="w-4 h-4 rounded-full hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition-colors"
          aria-label="Đóng nhắc nhở con trỏ"
          title="Ẩn nhắc nhở"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}

function ToastNotification({
  message,
  onClose,
}: {
  message: Pick<ActionToast, 'text' | 'type'>;
  onClose: () => void;
}) {
  const accentRing = {
    info: 'border-lab-accent/45 text-cyan-100',
    warning: 'border-amber-400/45 text-amber-100',
    error: 'border-rose-500/55 text-rose-100',
    success: 'border-emerald-400/45 text-emerald-100',
  };

  const icons = {
    info: <Zap className="w-3.5 h-3.5 text-lab-accent shrink-0" />,
    warning: <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />,
    error: <ShieldAlert className="w-3.5 h-3.5 text-rose-400 shrink-0" />,
    success: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />,
  };

  return (
    <div
      role="alert"
      className={`lab-glass rounded-full pl-3 pr-2 py-1.5 border flex items-center justify-between gap-2 animate-in fade-in slide-in-from-top-2 duration-150 ${accentRing[message.type]}`}
    >
      <div className="flex items-center gap-2 min-w-0">
        {icons[message.type]}
        <span className="text-xs font-medium truncate" title={message.text}>
          {message.text}
        </span>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="w-5 h-5 rounded-full text-slate-400 hover:text-white hover:bg-white/10 flex items-center justify-center shrink-0 transition-colors"
        aria-label="Đóng thông báo"
      >
        <X className="w-3 h-3" />
      </button>
    </div>
  );
}
