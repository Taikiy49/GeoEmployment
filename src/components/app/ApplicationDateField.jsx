import React, { useRef, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { Button as CalendarButton, useDayRender } from 'react-day-picker';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { localDateValue } from '@/lib/localDate';
import { isValidApplicationDate } from '../../../shared/application-validation.js';

const dayLabel = new Intl.DateTimeFormat('en-US', { dateStyle: 'full' });
const calendarClasses = {
  month: 'w-full space-y-2',
  caption: 'relative flex h-10 items-center justify-center px-10',
  caption_label: 'text-sm font-semibold text-brand',
  nav_button: 'absolute top-0 grid h-10 w-10 place-items-center rounded-md text-brand hover:bg-brand-soft disabled:opacity-40',
  nav_button_previous: 'left-0',
  nav_button_next: 'right-0',
  table: 'w-full table-fixed border-collapse',
  head_row: '',
  head_cell: 'pb-1 text-center text-xs font-semibold text-brand-muted',
  row: '',
  cell: 'p-0 text-center',
  day: 'relative h-9 w-full rounded-md text-center text-sm tabular-nums text-brand hover:bg-brand-soft',
  day_selected: 'bg-brand-accent font-bold hover:bg-brand-accent',
  day_today: 'underline underline-offset-4 decoration-brand-focus',
};

function parseDate(value) {
  if (!isValidApplicationDate(value)) return undefined;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date();
  date.setFullYear(year, month - 1, day);
  date.setHours(12, 0, 0, 0);
  return date;
}

function CalendarDay({ date, displayMonth }) {
  const ref = useRef(null);
  const day = useDayRender(date, displayMonth, ref);
  if (day.isHidden) return <div role="gridcell" />;
  if (!day.isButton) return <div {...day.divProps} />;
  return <CalendarButton name="day" ref={ref} {...day.buttonProps} aria-label={dayLabel.format(date)} />;
}

export default function ApplicationDateField({ label, value, onValueChange, compact = false, className = '', ...inputProps }) {
  const [open, setOpen] = useState(false);
  const control = useRef(null);
  const selected = parseDate(value);

  function changeOpen(next) {
    if (next && compact) {
      const paper = control.current?.closest('.document-paper-scroll');
      if (paper) {
        const field = control.current.getBoundingClientRect();
        const viewport = paper.getBoundingClientRect();
        // A tap can reveal the icon at the edge of a horizontally scrolled PDF
        // without revealing the date. Bring both into view before opening.
        if (field.left < viewport.left + 4) paper.scrollLeft -= viewport.left + 4 - field.left;
        else if (field.right > viewport.right - 4) paper.scrollLeft += field.right - (viewport.right - 4);
      }
    }
    setOpen(next);
  }

  function choose(value) {
    onValueChange(value);
    setOpen(false);
  }

  return (
    <div ref={control} className={`application-date-control relative ${compact ? 'max-w-40' : ''}`}>
      <input
        {...inputProps}
        type="date"
        value={value || ''}
        onChange={event => onValueChange(event.target.value)}
        className={`${className} ${compact ? 'pr-8' : '!pr-12'} [&::-webkit-calendar-picker-indicator]:hidden`}
      />
      <Popover open={open} onOpenChange={changeOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={`Choose date for ${label}`}
            disabled={inputProps.disabled}
            className={`absolute inset-y-0 right-0.5 my-auto grid scroll-mt-24 place-items-center rounded-md text-brand-muted hover:bg-brand-soft hover:text-brand focus-visible:ring-inset disabled:opacity-50 ${compact ? 'h-6 w-7' : 'h-11 w-11'}`}
          >
            <CalendarDays aria-hidden="true" className={compact ? 'h-3.5 w-3.5' : 'h-5 w-5'} />
          </button>
        </PopoverTrigger>
        <PopoverContent
          aria-label="Choose date"
          align="end"
          sideOffset={6}
          collisionPadding={{ top: 88, right: 12, bottom: 12, left: 12 }}
          onOpenAutoFocus={event => event.preventDefault()}
          className="w-72 max-w-[var(--radix-popover-content-available-width)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto overscroll-contain rounded-lg border-brand-line bg-white p-3 text-brand shadow-lg motion-reduce:animate-none"
        >
          <Calendar
            mode="single"
            required
            initialFocus
            showOutsideDays={false}
            selected={selected}
            defaultMonth={selected}
            components={{ Day: CalendarDay }}
            onSelect={day => { if (day) choose(localDateValue(day).padStart(10, '0')); }}
            className="p-0"
            classNames={calendarClasses}
          />
          {value && <div className="mt-2 border-t border-brand-line pt-1">
            <button type="button" className="min-h-11 rounded-md px-2 text-sm font-semibold text-brand-muted hover:bg-brand-soft hover:text-brand" onClick={() => choose('')}>
              Clear date
            </button>
          </div>}
        </PopoverContent>
      </Popover>
    </div>
  );
}
