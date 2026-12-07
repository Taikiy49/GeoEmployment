import React, { useLayoutEffect, useRef } from 'react';
import { Check } from 'lucide-react';

const STEPS = [
  'Start',
  'Your details',
  'Experience',
  'Requirements',
  'Drug policy',
  'Optional self-ID',
  'Review',
];

export const APPLICATION_STAGE_TASKS = {
  1: ['Resume', 'Position', 'Personal information'],
  2: ['Employment', 'Education', 'Skills'],
  3: ['References', 'Medical authorization', 'Affiliations', 'Certification'],
  4: ['Agreement & signature'],
  5: ['EEO survey', 'Veteran status'],
  6: ['Review & submit'],
};

export function clampApplicationTask(step, value) {
  const max = (APPLICATION_STAGE_TASKS[step]?.length || 1) - 1;
  return Number.isInteger(value) ? Math.max(0, Math.min(value, max)) : 0;
}

export default function Stepper({
  currentStep,
  progress,
  onStepClick,
  activeTask = 0,
  onTaskClick,
  reviewHasBlockers = false,
}) {
  const { requiredTasks, completeTasks } = progress;
  const progressPercent = Math.round(completeTasks.length / requiredTasks.length * 100);
  const currentTasks = APPLICATION_STAGE_TASKS[currentStep] || [];
  const sectionNav = useRef(null);

  useLayoutEffect(() => {
    const rail = sectionNav.current;
    const active = rail?.querySelector('[aria-current="step"]');
    if (!active) return;
    const area = rail.getBoundingClientRect();
    const target = active.getBoundingClientRect();
    if (target.left < area.left + 4) rail.scrollLeft -= area.left + 4 - target.left;
    if (target.right > area.right - 4) rail.scrollLeft += target.right - area.right + 4;
  }, [currentStep]);

  return (
    <nav className="space-y-4" aria-label="Application progress">
      <div>
        <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <div>
            <p className="text-sm font-bold text-brand">{STEPS[currentStep]}</p>
          </div>
          <span className={`text-xs font-semibold tabular-nums ${currentStep === STEPS.length - 1 && reviewHasBlockers ? 'text-amber-700' : 'text-slate-500'}`}>
            {currentStep === STEPS.length - 1
              ? (reviewHasBlockers ? 'Needs attention' : 'Ready to submit')
              : `Section ${currentStep + 1} of ${STEPS.length}`}
          </span>
        </div>
        <div
          className="h-1 overflow-hidden rounded-full bg-slate-200/80"
          role="progressbar"
          aria-label="Application completion"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressPercent}
          aria-valuetext={`${completeTasks.length} of ${requiredTasks.length} required tasks complete`}
        >
          <div
            className="h-full rounded-full bg-brand-accent"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      <div ref={sectionNav} className="flex gap-1 overflow-x-auto px-1 py-1">
        {STEPS.map((label, stepIndex) => {
          const isActive = stepIndex === currentStep;
          const requiredCount = requiredTasks.filter(task => task.step === stepIndex).length;
          const isCompleted = requiredCount > 0 && completeTasks.filter(task => task.step === stepIndex).length === requiredCount;
          return (
            <button
              key={label}
              type="button"
              onClick={() => onStepClick(stepIndex)}
              aria-current={isActive ? 'step' : undefined}
              aria-description={isCompleted ? 'Required items complete' : undefined}
              className={`flex min-h-11 flex-none items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
                isActive
                  ? 'bg-brand-accent text-brand'
                  : isCompleted
                    ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    : 'text-brand-muted hover:bg-slate-100 hover:text-slate-700'
              }`}
            >
              <span className={`grid h-4 w-4 place-items-center rounded-full text-[9px] ${
                isActive ? 'bg-white/50 text-brand' : isCompleted ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100'
              }`}>
                {isCompleted && !isActive ? <Check aria-hidden="true" className="h-2.5 w-2.5" /> : stepIndex + 1}
              </span>
              {label}
            </button>
          );
        })}
      </div>

      {currentTasks.length > 1 && (
        <div className="border-t border-brand-line pt-3">
          <p className="mb-2 text-xs font-semibold text-brand-muted">
            In this section
          </p>
          <div className="flex flex-wrap gap-2">
            {currentTasks.map((task, taskIndex) => {
              const isCompleted = completeTasks.some(item => item.step === currentStep && item.task === taskIndex);
              return (
              <button
                key={task}
                type="button"
                onClick={() => onTaskClick?.(taskIndex)}
                aria-current={taskIndex === activeTask ? 'step' : undefined}
                aria-description={isCompleted ? 'Required items complete' : undefined}
                className={`inline-flex min-h-11 items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                  taskIndex === activeTask
                    ? 'border-brand-accent bg-brand-accent text-brand shadow-sm'
                    : isCompleted
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-brand/40 hover:bg-brand-soft hover:text-brand-hover'
                }`}
              >
                <span className={`grid h-4 w-4 place-items-center rounded-full text-[9px] font-bold shadow-sm ${
                  taskIndex === activeTask
                    ? 'bg-white/50 text-brand'
                    : isCompleted
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-white text-brand'
                }`}>
                  {taskIndex + 1}
                </span>
                {task}
              </button>
              );
            })}
          </div>
        </div>
      )}
    </nav>
  );
}
