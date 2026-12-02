import React, { useState, useEffect } from 'react';
import { Check } from 'lucide-react';

export const CASE_WIZARD_STEPS = [
  { step: 1, label: 'Customer Profile' },
  { step: 2, label: 'GST / ITR / Bank' },
  { step: 3, label: 'Loan Product & Collateral' },
  { step: 4, label: 'Income Summary' },
  { step: 5, label: 'Bureau & Obligations' },
  { step: 6, label: 'ESR' },
  { step: 7, label: 'Proposal' },
];

// Salaried customers complete their own steps 1-3 (Personal Details, Salary
// & Income, Product & Property) on AddSalariedCustomerWizardPage, then hand
// off into AddCustomerWizardPage at step 4 — both pages show this same
// relabeled 7-step set so the full journey is visible from the very start,
// not just the salaried wizard's own 3 local steps.
export const SALARIED_ORIGIN_STEPS = [
  { step: 1, label: 'Personal Details' },
  { step: 2, label: 'Salary & Income' },
  { step: 3, label: 'Product & Property' },
  ...CASE_WIZARD_STEPS.slice(3),
];

/**
 * Persistent progress stepper for the case-creation journey. All 7 steps
 * render inside the same mounted wizard component (AddCustomerWizardPage) —
 * switching steps is always a local state change via onStepClick, never a
 * route navigation, so effects that only run "while mounted" (PAN/GST/bureau
 * auto-fetch) stay alive across the whole journey.
 */
export default function CaseWizardStepper({ currentStep, caseId, proposalId, consentGranted = true, onStepClick, steps = CASE_WIZARD_STEPS }) {
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 640);
  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Step 7 needs a proposal to exist first (minted when the user creates one
  // from step 6) — every other step just needs a case to exist. Shorter,
  // simpler step sets (e.g. the salaried wizard's own 3 steps) never reach a
  // step 7 at all, so checking step count (not array identity) correctly
  // applies the gate to every full 7-step journey, including the
  // salaried-origin relabeled variant.
  //
  // Step 1 is where consent is requested in the first place, so it must
  // always stay reachable — every step past it needs consent already
  // GRANTED. Without this, a case created to send the consent request
  // (ensureDraftSaved creates it up front, before the customer approves
  // anything) already has a caseId, which used to be the only thing this
  // function checked — so clicking ahead on the stepper skipped the
  // not-yet-approved consent gate entirely, most obviously right after a
  // page refresh (consentGranted is only reliably known once the case
  // reloads; before that it's easy to leave this defaulting to unlocked).
  const isStepUnlocked = (step) => {
    if (!caseId) return false;
    if (step !== 1 && !consentGranted) return false;
    if (steps.length >= 7 && step === 7) return !!proposalId;
    return true;
  };

  const goToStep = (s) => {
    const isReachable = currentStep !== s.step && isStepUnlocked(s.step);
    if (!isReachable) return;
    onStepClick?.(s.step);
  };

  const current = steps.find(s => s.step === currentStep);

  return (
    <div className="case-stepper card" style={{ padding: isMobile ? '10px 14px 12px' : '20px 24px', marginBottom: isMobile ? 12 : 24 }}>
      <style>{`
        .case-stepper .hide-scrollbar { scrollbar-width: none; -ms-overflow-style: none; }
        .case-stepper .hide-scrollbar::-webkit-scrollbar { display: none; }
      `}</style>

      {isMobile && current && (
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 2 }}>
          <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)' }}>{current.label}</span>
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-tertiary)', whiteSpace: 'nowrap' }}>Step {currentStep} of {steps.length}</span>
        </div>
      )}

      {/* Phones: a slim 7-segment progress bar (finished + current in the brand colour). Each segment is still a tap target for any unlocked step. */}
      {isMobile && (
        <div className="case-stepper-bar" style={{ display: 'flex', gap: 5 }}>
          {steps.map((s) => {
            const isActive = currentStep === s.step;
            const isDone = s.step < currentStep;
            const isReachable = !isActive && isStepUnlocked(s.step);
            return (
              <button
                key={s.step}
                type="button"
                onClick={() => goToStep(s)}
                disabled={!isReachable}
                aria-label={`Step ${s.step}: ${s.label}`}
                aria-current={isActive ? 'step' : undefined}
                style={{
                  flex: 1, height: 26, padding: 0, border: 0, background: 'transparent', minHeight: 0,
                  display: 'flex', alignItems: 'center', cursor: isReachable ? 'pointer' : 'default',
                }}
              >
                <span style={{
                  display: 'block', width: '100%', height: 5,
                  background: isActive || isDone ? 'var(--primary)' : 'var(--border)',
                  opacity: isActive || isDone ? 1 : 0.9,
                }} />
              </button>
            );
          })}
        </div>
      )}

      {!isMobile && <div className="hide-scrollbar" style={{ display: 'flex', alignItems: 'flex-start', overflowX: 'auto' }}>
        {steps.map((s, idx) => {
          const isActive = currentStep === s.step;
          const isCompleted = s.step < currentStep;
          // Free navigation: any unlocked step is clickable regardless of
          // whether it's been completed yet.
          const isReachable = !isActive && isStepUnlocked(s.step);

          return (
            <React.Fragment key={s.step}>
              <div
                onClick={() => goToStep(s)}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 6,
                  flexShrink: 0,
                  // Phones: the circle itself is the tap target (a comfortable 32px) and all 7 steps fit one row, no sideways scroll.
                  width: isMobile ? 32 : 88,
                  cursor: isReachable ? 'pointer' : 'default',
                }}
                title={isReachable ? `Go to ${s.label}` : undefined}
              >
                <div
                  style={{
                    width: isMobile ? 32 : 28,
                    height: isMobile ? 32 : 28,
                    borderRadius: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: isActive ? 'var(--primary)' : isReachable ? 'var(--bg-surface)' : 'var(--bg-elevated)',
                    border: isReachable ? '2px solid var(--primary)' : 'none',
                    color: isActive ? 'white' : isReachable ? 'var(--primary)' : 'var(--text-tertiary)',
                    fontWeight: 600,
                    fontSize: 12,
                    flexShrink: 0,
                  }}
                >
                  {isCompleted ? <Check size={14} strokeWidth={3} /> : s.step}
                </div>
                {!isMobile && (
                  <span
                    style={{
                      fontWeight: isActive ? 600 : 500,
                      color: isActive ? 'var(--primary)' : 'var(--text-secondary)',
                      fontSize: 11,
                      lineHeight: 1.3,
                      textAlign: 'center',
                    }}
                  >
                    {s.label}
                  </span>
                )}
              </div>

              {/* Connector — a normal-flow flex item between circles, never
                  absolutely positioned, so it can never drift out of sync
                  with the circles/labels while the row scrolls on mobile. */}
              {idx < steps.length - 1 && (
                <div
                  style={{
                    flex: isMobile ? '1 1 6px' : '1 1 32px',
                    minWidth: isMobile ? 6 : 32,
                    height: 2,
                    background: isMobile && s.step < currentStep ? 'var(--primary)' : 'var(--border)',
                    marginTop: isMobile ? 0 : 13,
                  }}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>}
    </div>
  );
}
