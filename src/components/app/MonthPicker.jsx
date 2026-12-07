import React, { useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

const formatter = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' });
const months = Array.from({ length: 12 }, (_, index) => formatter.format(Date.UTC(2000, index, 1)));
const monthNumber = index => String(index + 1).padStart(2, '0');
const parseMonth = value => /^(?!0000)(\d{4})-(0[1-9]|1[0-2])$/.exec(value || '');

const navButtonClass = 'grid h-11 w-11 shrink-0 place-items-center rounded-md text-brand hover:bg-brand-soft disabled:opacity-40';

export default function MonthPicker({ id, label, value, onChange, hintId, disabled, className }) {
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState('');
  const previousYear = useRef(null);
  const yearInput = useRef(null);
  const selected = parseMonth(value);
  const display = selected ? `${months[Number(selected[2]) - 1]} ${selected[1]}` : 'Select month and year';
  const defaultYear = selected?.[1] || String(new Date().getFullYear());
  const validYear = /^\d{4}$/.test(year) && Number(year) > 0;
  const displayedYear = validYear ? Number(year) : Number(defaultYear);

  function changeOpen(next) {
    if (next) setYear(defaultYear);
    setOpen(next);
  }

  function choose(nextValue) {
    onChange(nextValue);
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          id={id}
          aria-label={label}
          aria-describedby={[hintId, `${id}-display`].filter(Boolean).join(' ')}
          disabled={disabled}
          className={`${className} flex scroll-mt-24 items-center justify-between gap-2 text-left hover:border-brand-focus data-[state=open]:border-brand-focus`}
        >
          <span id={`${id}-display`} className={selected ? 'tabular-nums' : 'text-brand-muted'}>{display}</span>
          <CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0 text-brand-muted" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        aria-label="Choose month and year"
        align="start"
        sideOffset={6}
        collisionPadding={12}
        className="w-72 max-w-[var(--radix-popover-content-available-width)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto overscroll-contain rounded-lg border-brand-line bg-white p-3 text-brand shadow-lg motion-reduce:animate-none"
        onOpenAutoFocus={event => {
          event.preventDefault();
          (previousYear.current?.disabled ? yearInput.current : previousYear.current)?.focus({ preventScroll: true });
        }}
      >
        <div className="mb-2 flex items-center gap-2">
          <button
            ref={previousYear} type="button" aria-label="Previous year" className={navButtonClass}
            disabled={displayedYear <= 1} onClick={() => setYear(String(displayedYear - 1).padStart(4, '0'))}
          >
            <ChevronLeft aria-hidden="true" className="h-4 w-4" />
          </button>
          <div className="min-w-0 flex-1">
            <label className="sr-only" htmlFor={`${id}-year`}>Year</label>
            <input
              ref={yearInput} id={`${id}-year`} name="year" type="text" inputMode="numeric" autoComplete="off"
              value={year} maxLength={4}
              onChange={event => setYear(event.target.value.replace(/\D/g, '').slice(0, 4))}
              className="h-11 w-full rounded-md border border-brand-line bg-white px-2 text-center text-base font-semibold tabular-nums"
            />
          </div>
          <button
            type="button" aria-label="Next year" className={navButtonClass}
            disabled={displayedYear >= 9999} onClick={() => setYear(String(displayedYear + 1).padStart(4, '0'))}
          >
            <ChevronRight aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
        {!validYear && <p className="mb-2 text-xs text-brand-muted">Enter a four-digit year to choose a month.</p>}
        <div className="grid grid-cols-3 gap-1" role="group" aria-label="Months">
          {months.map((month, index) => {
            const nextValue = `${year}-${monthNumber(index)}`;
            const active = value === nextValue;
            return (
              <button
                key={month}
                type="button" aria-label={month} aria-pressed={active} disabled={!validYear}
                onClick={() => choose(nextValue)}
                className={`min-h-11 rounded-md px-1 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${active ? 'bg-brand-accent text-brand' : 'text-brand hover:bg-brand-soft'}`}
              >
                {month.slice(0, 3)}
              </button>
            );
          })}
        </div>
        {value && <div className="mt-2 border-t border-brand-line pt-1">
          <button type="button" className="min-h-11 rounded-md px-2 text-sm font-semibold text-brand-muted hover:bg-brand-soft hover:text-brand" onClick={() => choose('')}>
            Clear date
          </button>
        </div>}
      </PopoverContent>
    </Popover>
  );
}
