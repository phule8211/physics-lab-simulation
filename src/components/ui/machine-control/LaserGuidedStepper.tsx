import React from 'react';
import { Check } from 'lucide-react';
import { useLabStore } from '../../../store/useLabStore';

interface LaserGuidedStepperProps {
  laserStep: 1 | 2 | 3 | 4;
  onSelectStep: (step: 1 | 2 | 3 | 4) => void;
}

const STEP_ITEMS: ReadonlyArray<{ step: 1 | 2 | 3 | 4; label: string }> = [
  { step: 1, label: 'Phôi' },
  { step: 2, label: 'Mẫu' },
  { step: 3, label: 'P·v·f' },
  { step: 4, label: 'Chạy' },
];

/**
 * Compact 4-step connected horizontal dot timeline with 1-token labels per stage.
 */
export const LaserGuidedStepper: React.FC<LaserGuidedStepperProps> = ({
  laserStep,
  onSelectStep,
}) => {
  const isCutComplete = useLabStore((s) => s.cutProgress >= 100);

  return (
    <div
      data-testid="laser-guided-stepper"
      className="px-4 py-2 border-b border-white/[0.06] flex items-center justify-between gap-1 shrink-0"
    >
      {STEP_ITEMS.map(({ step, label }, idx) => {
        const isActive = laserStep === step;
        const isPast = laserStep > step || (step === 4 && isCutComplete);

        return (
          <React.Fragment key={step}>
            <button
              type="button"
              onClick={() => onSelectStep(step)}
              className="flex items-center gap-1.5 group focus:outline-none"
            >
              <span
                className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-mono tabular-nums transition-all ${
                  isPast
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50'
                    : isActive
                      ? 'bg-lab-accent text-slate-950 font-bold shadow-sm shadow-lab-accent/40'
                      : 'bg-white/[0.06] text-slate-400 border border-white/[0.08] group-hover:text-white'
                }`}
              >
                {isPast ? <Check className="w-2.5 h-2.5" /> : step}
              </span>
              <span
                className={`text-[11px] font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'text-white'
                    : isPast
                      ? 'text-emerald-300/90'
                      : 'text-slate-400 group-hover:text-slate-200'
                }`}
              >
                {label}
              </span>
            </button>

            {idx < STEP_ITEMS.length - 1 && (
              <span
                aria-hidden="true"
                className={`flex-1 h-px mx-1 transition-colors ${
                  isPast ? 'bg-emerald-400/40' : 'bg-white/[0.08]'
                }`}
              />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
};
