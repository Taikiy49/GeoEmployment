import React from 'react';
import { ChevronLeft, ChevronRight, Send, Loader2 } from 'lucide-react';

export default function NavigationButtons({
  onBack,
  onNext,
  showBack = true,
  showNext = true,
  nextLabel = 'Continue',
  isSubmit = false,
  isLoading = false,
  nextDisabled = false,
}) {
  return (
    <div className="application-navigation mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-brand-line pt-5">
      <div>
        {showBack && (
          <button
            type="button"
            onClick={onBack}
            disabled={isLoading}
            className="brand-action flex items-center gap-2 rounded-lg border border-brand-line px-3.5 text-sm font-semibold text-brand-muted transition-colors hover:border-brand hover:bg-brand-soft hover:text-brand disabled:opacity-60 sm:px-6"
          >
            <ChevronLeft aria-hidden="true" className="h-4 w-4 shrink-0" />
            Back
          </button>
        )}
      </div>
      <div className="ml-auto min-w-0 max-w-full">
        {showNext && (
          <button
            type="button"
            onClick={onNext}
            disabled={isLoading || nextDisabled}
            aria-busy={isLoading || undefined}
            className="brand-action flex max-w-full items-center gap-2 rounded-lg bg-brand px-3.5 text-sm font-bold text-white transition-colors hover:bg-brand-hover disabled:opacity-60 sm:px-6"
          >
            {isLoading
              ? <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 motion-safe:animate-spin" />
              : isSubmit
                ? <Send aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                : null
            }
            {isSubmit ? 'Submit Application' : nextLabel}
            {!isSubmit && !isLoading && <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0" />}
          </button>
        )}
      </div>
    </div>
  );
}
