import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, RotateCcw } from 'lucide-react';
import { useWizard } from '../../state/wizard-context.tsx';
import { WIZARD_STEP_SEQUENCE, WIZARD_STEP_TITLES } from '../../state/types.ts';
import { CORRECTION_SECTION_META } from '../../domain/rules/correction-diff.ts';
import { Stepper } from '../../components/ui/stepper.tsx';
import { Button } from '../../components/ui/button.tsx';
import { ConfirmDialog } from '../../components/ui/confirm-dialog.tsx';
import { EntryStep } from './steps/EntryStep.tsx';

const CertSelectStep = lazy(() =>
  import('./steps/CertSelectStep.tsx').then((m) => ({ default: m.CertSelectStep }))
);
const CADetailsStep = lazy(() =>
  import('./steps/CADetailsStep.tsx').then((m) => ({ default: m.CADetailsStep }))
);
const CurrencyStep = lazy(() =>
  import('./steps/CurrencyStep.tsx').then((m) => ({ default: m.CurrencyStep }))
);
const ClientStep = lazy(() =>
  import('./steps/ClientStep.tsx').then((m) => ({ default: m.ClientStep }))
);
const AnnexuresStep = lazy(() =>
  import('./steps/AnnexuresStep.tsx').then((m) => ({ default: m.AnnexuresStep }))
);
const PreviewStep = lazy(() =>
  import('./steps/PreviewStep.tsx').then((m) => ({ default: m.PreviewStep }))
);

export const CertificateWizard: React.FC = () => {
  const {
    state,
    goToNextStep,
    goToPreviousStep,
    goToStep,
    resetDraft,
    setCorrectionModeOpen,
    clearCorrectionFocus,
  } = useWizard();

  const { activeStep, storageStatus, storageWarning } = state;
  const currentStepIndex = WIZARD_STEP_SEQUENCE.indexOf(activeStep);
  const isFirstStep = currentStepIndex === 0;
  const isLastStep = currentStepIndex === WIZARD_STEP_SEQUENCE.length - 1;
  const containerRef = useRef<HTMLDivElement>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  useEffect(() => {
    containerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeStep]);

  const stepperItems = WIZARD_STEP_SEQUENCE.map((s) => ({
    id: s,
    title: WIZARD_STEP_TITLES[s],
  }));

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLastStep) {
      goToNextStep();
    }
  };

  return (
    <div ref={containerRef} className="flex flex-col space-y-4">
      {state.activeCorrectionFocus && (
        <div className="no-print p-3.5 rounded-[14px] border border-[#0071E3]/30 bg-[#0071E3]/[0.08] text-xs text-[#1D1D1F] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#0071E3] shrink-0" />
            <span>
              <strong>Correction Mode Active:</strong> Editing{' '}
              <strong>
                {CORRECTION_SECTION_META[state.activeCorrectionFocus.section]?.label ||
                  state.activeCorrectionFocus.section}
              </strong>
              {state.activeCorrectionFocus.fieldHint
                ? ` (${state.activeCorrectionFocus.fieldHint})`
                : ''}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="default"
              onClick={() => {
                clearCorrectionFocus();
                setCorrectionModeOpen(true);
                goToStep('preview');
              }}
            >
              Return to Correction Summary
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={clearCorrectionFocus}
            >
              Dismiss
            </Button>
          </div>
        </div>
      )}

      {storageStatus !== 'available' && storageWarning && (
        <div
          role="alert"
          className="no-print storage-alert-bar p-3.5 rounded-[14px] border border-[#F2DCB1] bg-[#FFF6E5] text-[#9A5B00] text-xs flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-[#9A5B00] shrink-0" />
          <span>{storageWarning}</span>
        </div>
      )}

      <div className="surface-card rounded-[16px] overflow-hidden flex flex-col print-container">
        <Stepper
          steps={stepperItems}
          currentStepIndex={currentStepIndex}
          onStepClick={(idx) => goToStep(WIZARD_STEP_SEQUENCE[idx])}
        />

        <form onSubmit={handleFormSubmit} noValidate className="flex flex-col flex-1">
          <div className="flex-1">
            <Suspense
              fallback={
                <div className="p-8 text-sm text-[#6E6E73]">Loading step...</div>
              }
            >
              {activeStep === 'entry' && <EntryStep />}
              {activeStep === 'cert_select' && <CertSelectStep />}
              {activeStep === 'ca_details' && <CADetailsStep />}
              {activeStep === 'currency' && <CurrencyStep />}
              {activeStep === 'client' && <ClientStep />}
              {activeStep === 'annexures' && <AnnexuresStep />}
              {activeStep === 'preview' && <PreviewStep />}
            </Suspense>
          </div>

          {activeStep !== 'entry' && (
            <div className="no-print action-bar px-6 py-4 bg-[#F5F5F7]/75 border-t border-[#E5E5EA] flex flex-wrap items-center justify-between gap-3">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setConfirmResetOpen(true)}
                className="text-[#6E6E73] hover:text-[#D70015] hover:bg-[#FFECEF]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Clear Draft / Start Fresh
              </Button>

              <div className="flex items-center gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={goToPreviousStep}
                  disabled={isFirstStep}
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </Button>

                {!isLastStep && (
                  <Button type="submit" variant="default">
                    Continue
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                )}
              </div>
            </div>
          )}
        </form>
      </div>

      <ConfirmDialog
        open={confirmResetOpen}
        title="Clear Draft & Start Fresh"
        description="This will remove the current draft from browser sessionStorage and reset all entered certificate fields. Saved snapshots in your workspace will remain intact."
        confirmLabel="Clear Draft"
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          setConfirmResetOpen(false);
          resetDraft('cert_select');
        }}
      />
    </div>
  );
};
