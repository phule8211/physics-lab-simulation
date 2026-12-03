import React, { useEffect, useState } from 'react';
import { ChevronDown, HelpCircle, X } from 'lucide-react';

export interface LabModalShellProps {
  isOpen?: boolean;
  onClose: () => void;
  title: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  headerCenter?: React.ReactNode;
  headerRight?: React.ReactNode;
  footer?: React.ReactNode;
  maxWidthClass?: string;
  heightClass?: string;
  bodyClassName?: string;
  zIndexClass?: string;
  testId?: string;
  ariaLabel?: string;
  disableEscapeClose?: boolean;
  children: React.ReactNode;
}

/**
 * Shared floating lab modal shell with translucent backdrop, 20px `.lab-glass` frame,
 * single-line header (icon, short title, optional tabs, close ×), and Escape handling.
 */
export const LabModalShell: React.FC<LabModalShellProps> = ({
  isOpen = true,
  onClose,
  title,
  icon,
  badge,
  headerCenter,
  headerRight,
  footer,
  maxWidthClass = 'max-w-5xl',
  heightClass = 'max-h-[90vh]',
  bodyClassName = 'flex-1 min-h-0 overflow-y-auto',
  zIndexClass = 'z-50',
  testId,
  ariaLabel,
  disableEscapeClose = false,
  children,
}) => {
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || disableEscapeClose || typeof window === 'undefined') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, disableEscapeClose, onClose]);

  if (!isOpen) return null;

  return (
    <div
      data-testid={testId}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel || title}
      onClick={onClose}
      onMouseDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className={`fixed inset-0 ${zIndexClass} flex items-center justify-center p-3 sm:p-5 bg-slate-950/75 backdrop-blur-md font-sans select-none animate-in fade-in duration-150`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`lab-glass w-full ${maxWidthClass} ${heightClass} rounded-[20px] border border-white/[0.1] shadow-2xl flex flex-col overflow-hidden text-slate-100`}
      >
        <header className="px-4 sm:px-5 py-3 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {icon && (
              <div className="w-8 h-8 rounded-xl bg-lab-accent/15 border border-lab-accent/35 flex items-center justify-center text-lab-accent shrink-0">
                {icon}
              </div>
            )}
            <h2 className="font-display text-sm sm:text-base font-semibold tracking-tight text-white truncate">
              {title}
            </h2>
            {badge}
          </div>

          {headerCenter && (
            <div className="hidden md:flex items-center justify-center min-w-0">
              {headerCenter}
            </div>
          )}

          <div className="flex items-center gap-2 shrink-0">
            {headerRight}
            <button
              type="button"
              onClick={onClose}
              aria-label={`Đóng ${title}`}
              title="Đóng [ESC]"
              className="w-8 h-8 rounded-xl bg-white/[0.05] hover:bg-rose-500/20 border border-white/[0.08] hover:border-rose-500/40 text-slate-300 hover:text-rose-200 flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {headerCenter && (
          <div className="md:hidden px-4 py-2 border-b border-white/[0.06] flex items-center justify-center overflow-x-auto shrink-0">
            {headerCenter}
          </div>
        )}

        <div className={bodyClassName}>{children}</div>

        {footer && (
          <footer className="px-4 sm:px-5 py-3 border-t border-white/[0.08] bg-lab-bg/55 flex flex-wrap items-center justify-between gap-2.5 shrink-0 text-xs">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
};

export interface MetricTileProps {
  label: string;
  value: React.ReactNode;
  unit?: string;
  valueClassName?: string;
  subValue?: React.ReactNode;
  className?: string;
}

/**
 * Compact numeric readout tile with uppercase micro-label and `tabular-nums` monospace value.
 */
export const MetricTile: React.FC<MetricTileProps> = ({
  label,
  value,
  unit,
  valueClassName = 'text-white',
  subValue,
  className = '',
}) => (
  <div className={`lab-glass-subtle rounded-xl px-3 py-2 flex flex-col justify-between gap-0.5 ${className}`}>
    <span className="text-[10px] uppercase tracking-wider text-lab-muted font-medium truncate">
      {label}
    </span>
    <div className="flex items-baseline justify-between gap-1.5 min-w-0">
      <span className={`font-mono tabular-nums text-sm sm:text-base font-semibold truncate ${valueClassName}`}>
        {value}
        {unit && <span className="text-[11px] font-normal text-slate-400 ml-1">{unit}</span>}
      </span>
      {subValue && (
        <span className="font-mono tabular-nums text-[10px] text-slate-400 shrink-0">
          {subValue}
        </span>
      )}
    </div>
  </div>
);

export interface SegmentedTabItem<T extends string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  testId?: string;
}

export interface SegmentedTabsProps<T extends string> {
  tabs: ReadonlyArray<SegmentedTabItem<T>>;
  activeTab: T;
  onChange: (id: T) => void;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  className?: string;
}

/**
 * Unified sliding pill tab switcher used inside modal headers and sidebars.
 */
export function SegmentedTabs<T extends string>({
  tabs,
  activeTab,
  onChange,
  size = 'sm',
  fullWidth = false,
  className = '',
}: SegmentedTabsProps<T>) {
  return (
    <div
      role="tablist"
      className={`p-0.5 rounded-xl bg-white/[0.04] border border-white/[0.08] ${
        fullWidth ? 'grid' : 'inline-flex'
      } items-center gap-0.5 ${className}`}
      style={fullWidth ? { gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` } : undefined}
    >
      {tabs.map((tab) => {
        const isActive = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            data-testid={tab.testId}
            aria-selected={isActive}
            onClick={() => onChange(tab.id)}
            className={`${
              size === 'sm' ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
            } rounded-[10px] font-medium flex items-center justify-center gap-1.5 whitespace-nowrap transition-all duration-150 ${
              isActive
                ? 'bg-lab-accent/20 text-white border border-lab-accent/40 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.badge}
          </button>
        );
      })}
    </div>
  );
}

export interface CompactSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  unit?: string;
  displayValue?: string;
  valueClassName?: string;
  tooltip?: string;
  disabled?: boolean;
  className?: string;
}

/**
 * Single-row label + tabular-nums value slider consistent across all panels and modals.
 */
export const CompactSlider: React.FC<CompactSliderProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  unit,
  displayValue,
  valueClassName = 'text-lab-accent',
  tooltip,
  disabled = false,
  className = '',
}) => {
  const [showTip, setShowTip] = useState(false);
  const clamped = Math.min(max, Math.max(min, value));
  const formatted =
    displayValue ??
    `${Number.isInteger(clamped) ? clamped : clamped.toFixed(1)}${unit ? ` ${unit}` : ''}`;

  return (
    <div className={`relative flex flex-col gap-1 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 min-w-0">
          <span className="text-xs font-medium text-slate-200 truncate">{label}</span>
          {tooltip && (
            <button
              type="button"
              onClick={() => setShowTip((v) => !v)}
              onMouseEnter={() => setShowTip(true)}
              onMouseLeave={() => setShowTip(false)}
              aria-label={`Giải thích ${label}`}
              className="w-4 h-4 rounded-full text-slate-500 hover:text-lab-accent flex items-center justify-center shrink-0 transition-colors"
            >
              <HelpCircle className="w-3 h-3" />
            </button>
          )}
        </div>
        <span className={`font-mono tabular-nums text-xs font-semibold shrink-0 ${valueClassName}`}>
          {formatted}
        </span>
      </div>

      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={clamped}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full"
      />

      {tooltip && showTip && (
        <div
          role="tooltip"
          className="absolute left-0 bottom-full mb-1.5 z-50 w-56 lab-glass rounded-xl p-2 text-[11px] leading-snug text-slate-200 pointer-events-none"
        >
          {tooltip}
        </div>
      )}
    </div>
  );
};

export interface LabAccordionItemProps {
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  icon?: React.ReactNode;
  defaultOpen?: boolean;
  isOpen?: boolean;
  onToggle?: () => void;
  children: React.ReactNode;
}

/**
 * Collapsible minimal accordion row to eliminate static walls of documentation text.
 */
export const LabAccordionItem: React.FC<LabAccordionItemProps> = ({
  title,
  subtitle,
  badge,
  icon,
  defaultOpen = false,
  isOpen: controlledOpen,
  onToggle,
  children,
}) => {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const open = controlledOpen ?? internalOpen;
  const handleToggle = () => {
    if (onToggle) onToggle();
    else setInternalOpen((v) => !v);
  };

  return (
    <div className="lab-glass-subtle rounded-xl overflow-hidden border border-white/[0.08]">
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={open}
        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-white/[0.04] transition-colors"
      >
        <div className="flex items-center gap-2 min-w-0">
          {icon && <span className="shrink-0 text-lab-accent">{icon}</span>}
          <span className="text-xs font-medium text-white truncate">{title}</span>
          {subtitle && (
            <span className="hidden sm:inline text-[11px] font-mono text-lab-muted truncate">
              · {subtitle}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {badge}
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
              open ? 'rotate-180 text-lab-accent' : ''
            }`}
          />
        </div>
      </button>
      {open && (
        <div className="px-3.5 pb-3 pt-1.5 border-t border-white/[0.06] text-xs text-slate-300 space-y-2">
          {children}
        </div>
      )}
    </div>
  );
};
