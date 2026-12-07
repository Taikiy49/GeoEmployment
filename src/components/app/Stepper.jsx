import React, { useId, useLayoutEffect, useRef } from 'react';
import * as Dropdown from '@radix-ui/react-dropdown-menu';
import { Check, ChevronDown } from 'lucide-react';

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

const stageClass = 'flex min-h-11 flex-none scroll-mt-24 items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-focus';

function TaskMenu({ label, number, tasks, activeTask, completed, onSelect, summaryId }) {
  const changingTask = useRef(false);
  return (
    <Dropdown.Root modal={false} onOpenChange={open => { if (open) changingTask.current = false; }}>
      <Dropdown.Trigger
        aria-current="step"
        aria-describedby={summaryId}
        className={`${stageClass} group bg-brand-accent text-brand hover:bg-brand-accent/80`}
      >
        <span aria-hidden="true" className="grid h-5 w-5 place-items-center rounded-full bg-white/50 text-xs">{number}</span>
        {label}
        <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0 group-data-[state=open]:rotate-180" />
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          className="z-50 w-64 max-w-[var(--radix-dropdown-menu-content-available-width)] max-h-[var(--radix-dropdown-menu-content-available-height)] overflow-y-auto overscroll-contain rounded-lg border border-brand-line bg-white p-1.5 text-brand shadow-lg"
          onCloseAutoFocus={event => {
            // A task change focuses the newly mounted form via StepShell.
            if (changingTask.current) event.preventDefault();
          }}
        >
          <Dropdown.Label className="px-2.5 pb-1 pt-1.5 text-xs font-semibold text-brand-muted">Jump to a task</Dropdown.Label>
          {tasks.map((task, index) => {
            const isActive = index === activeTask;
            const isComplete = completed.has(index);
            return (
              <Dropdown.Item
                key={task}
                aria-current={isActive ? 'step' : undefined}
                aria-description={isComplete ? 'Required items complete' : undefined}
                onSelect={() => {
                  if (isActive) return;
                  changingTask.current = true;
                  onSelect(index);
                }}
                className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-sm outline-none data-[highlighted]:ring-2 data-[highlighted]:ring-inset data-[highlighted]:ring-brand-focus ${isActive ? 'bg-brand-accent/25 font-semibold' : 'data-[highlighted]:bg-brand-soft'}`}
              >
                <span aria-hidden="true" className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-xs ${isComplete ? 'bg-emerald-50 text-emerald-700' : 'bg-brand-soft text-brand-muted'}`}>
                  {isComplete ? <Check className="h-3 w-3" /> : index + 1}
                </span>
                <span className="min-w-0 break-words">{task}</span>
              </Dropdown.Item>
            );
          })}
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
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
  const progressPercent = requiredTasks.length ? Math.round(completeTasks.length / requiredTasks.length * 100) : 0;
  const currentTasks = APPLICATION_STAGE_TASKS[currentStep] || [];
  const hasTaskMenu = currentTasks.length > 1 && Boolean(onTaskClick);
  const summaryId = useId();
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
    <nav className="space-y-2" aria-label="Application progress">
      <div>
        <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
          <p id={summaryId} className="flex flex-wrap items-baseline gap-x-2 text-sm font-semibold text-brand">
            {hasTaskMenu ? currentTasks[activeTask] : STEPS[currentStep]}
            {hasTaskMenu && <span className="text-xs font-normal text-brand-muted">Task {activeTask + 1} of {currentTasks.length}</span>}
          </p>
          <span className={`text-xs font-semibold tabular-nums ${currentStep === STEPS.length - 1 && reviewHasBlockers ? 'text-amber-700' : 'text-brand-muted'}`}>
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
          if (isActive && hasTaskMenu) {
            return <TaskMenu
              key={label}
              label={label}
              number={stepIndex + 1}
              tasks={currentTasks}
              activeTask={activeTask}
              completed={new Set(completeTasks.filter(item => item.step === currentStep).map(item => item.task))}
              onSelect={onTaskClick}
              summaryId={summaryId}
            />;
          }
          return (
            <button
              key={label}
              type="button"
              onClick={() => onStepClick(stepIndex)}
              aria-current={isActive ? 'step' : undefined}
              aria-description={isCompleted ? 'Required items complete' : undefined}
              className={`${stageClass} ${
                isActive
                  ? 'bg-brand-accent text-brand'
                  : isCompleted
                    ? 'text-brand hover:bg-brand-soft'
                    : 'text-brand-muted hover:bg-slate-100 hover:text-slate-700'
              }`}
            >
              <span aria-hidden="true" className={`grid h-5 w-5 place-items-center rounded-full text-xs ${
                isActive ? 'bg-white/50 text-brand' : isCompleted ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-200/70'
              }`}>
                {isCompleted && !isActive ? <Check aria-hidden="true" className="h-2.5 w-2.5" /> : stepIndex + 1}
              </span>
              {label}
            </button>
          );
        })}
      </div>

    </nav>
  );
}
