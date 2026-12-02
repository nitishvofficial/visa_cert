import * as React from 'react';
import { Check } from 'lucide-react';
import { cn } from '../../lib/utils.ts';

export interface StepItem {
  id: string;
  title: string;
  description?: string;
}

export interface StepperProps {
  steps: StepItem[];
  currentStepIndex: number;
  onStepClick?: (index: number) => void;
  className?: string;
}

export const Stepper: React.FC<StepperProps> = ({
  steps,
  currentStepIndex,
  onStepClick,
  className,
}) => {
  return (
    <nav
      aria-label="Certificate Wizard Steps"
      className={cn(
        'no-print w-full border-b border-[#E5E5EA] bg-[#F5F5F7]/70 overflow-x-auto select-none',
        className
      )}
    >
      <div className="px-4 py-3 flex flex-wrap xl:flex-nowrap items-center justify-between gap-1.5">
        {steps.map((step, idx) => {
          const isCurrent = idx === currentStepIndex;
          const isCompleted = idx < currentStepIndex;
          const isClickable = idx <= currentStepIndex;

          return (
            <React.Fragment key={step.id}>
              <button
                type="button"
                onClick={() => isClickable && onStepClick?.(idx)}
                disabled={!isClickable}
                className={cn(
                  'flex items-center gap-2 px-3 py-1.5 rounded-[10px] text-[12px] transition-all text-left select-none',
                  isCurrent &&
                    'bg-[#FFFFFF] text-[#1D1D1F] font-semibold border border-[#E5E5EA] shadow-[0_1px_2px_rgba(0,0,0,0.04)]',
                  isCompleted &&
                    'text-[#1D1D1F] hover:bg-white/80 cursor-pointer font-medium',
                  !isClickable &&
                    'text-[#6E6E73] opacity-65 cursor-not-allowed font-medium'
                )}
                aria-current={isCurrent ? 'step' : undefined}
              >
                <div
                  className={cn(
                    'w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-semibold transition-colors shrink-0',
                    isCurrent && 'bg-[#0071E3] text-white',
                    isCompleted && 'bg-[#EAF7ED] text-[#1E7E34] border border-[#C6EBD0]',
                    !isCurrent && !isCompleted && 'bg-[#E5E5EA] text-[#6E6E73]'
                  )}
                >
                  {isCompleted ? <Check className="w-3 h-3 stroke-[2.5]" /> : idx + 1}
                </div>
                <span className="whitespace-nowrap">{step.title}</span>
              </button>
              {idx < steps.length - 1 && (
                <div className="hidden xl:block h-px flex-1 max-w-[14px] bg-[#E5E5EA] shrink-0" />
              )}
            </React.Fragment>
          );
        })}
      </div>
    </nav>
  );
};
