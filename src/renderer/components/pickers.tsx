import { CalendarDays, Clock3 } from 'lucide-react';
import { useState } from 'react';
import { GlassDateReel } from '@/components/liquid-glass/glass-date-reel';
import {
  GlassPopover,
  GlassPopoverClose,
  GlassPopoverContent,
  GlassPopoverTrigger,
} from '@/components/liquid-glass/glass-popover';
import { fromDateKey } from '../../shared/time';
import { Calendar } from './Calendar';

type Size = 'sm' | 'md';

/** «вт, 20 января», with the year only when it is not this one (and no «г.»). */
function dayText(key: string) {
  const date = fromDateKey(key);
  const weekday = date.toLocaleDateString('ru-RU', { weekday: 'short' });
  const day = date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  const year = date.getFullYear() === new Date().getFullYear() ? '' : ` ${date.getFullYear()}`;
  return `${weekday}, ${day}${year}`;
}

// A field the popover unfolds from: the kit's popover button, shaped like a GlassInput.
const FIELD: Record<Size, string> = {
  sm: '!h-8 !px-3 text-[13px] [&_svg]:!size-3.5',
  md: '!h-10 !px-4 text-sm',
};

function fieldClass(size: Size, className: string) {
  return `${FIELD[size]} w-full !justify-between font-medium tabular-nums ${className}`;
}

/** A day, picked on the app's calendar in a glass popover (not the system's date picker). */
export function DateField({
  label,
  value,
  onChange,
  size = 'md',
  className = '',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  size?: Size;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const text = value ? dayText(value) : 'Выберите день';
  return (
    <GlassPopover open={open} onOpenChange={setOpen} from="top">
      <GlassPopoverTrigger aria-label={`${label}: ${text}`} className={fieldClass(size, className)}>
        <span className="truncate">{text}</span>
        <CalendarDays className="opacity-60" />
      </GlassPopoverTrigger>
      <GlassPopoverContent over="edge" align="start" className="w-[300px]">
        <Calendar
          selected={value}
          onSelect={(day) => {
            onChange(day);
            setOpen(false);
          }}
        />
      </GlassPopoverContent>
    </GlassPopover>
  );
}

/**
 * A time of day on the kit's glass reels (GlassDateReel, 24-hour), in a glass popover.
 * `optional` adds a way back to no time at all.
 */
export function TimeField({
  label,
  value,
  onChange,
  optional = false,
  minuteStep = 1,
  size = 'md',
  className = '',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  optional?: boolean;
  minuteStep?: 1 | 5 | 10 | 15 | 30;
  size?: Size;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  // An empty optional time opens on the next round hour.
  const start = value || `${String((new Date().getHours() + 1) % 24).padStart(2, '0')}:00`;
  return (
    <GlassPopover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        // Opening an empty field picks the time the reels show, as a native field would.
        if (next && !value) onChange(start);
      }}
      from="top"
    >
      <GlassPopoverTrigger
        aria-label={`${label}: ${value || 'без времени'}`}
        className={fieldClass(size, className)}
      >
        <span className={value ? '' : 'font-normal opacity-50'}>{value || 'Без времени'}</span>
        <Clock3 className="opacity-60" />
      </GlassPopoverTrigger>
      <GlassPopoverContent over="edge" align="start" className="w-[264px]">
        <div className="flex justify-center">
          <GlassDateReel
            mode="time"
            aria-label={label}
            locale="ru-RU"
            hourCycle={24}
            minuteStep={minuteStep}
            value={start}
            onValueChange={(next) => {
              if (typeof next === 'string' && next) onChange(next);
            }}
          />
        </div>
        <div className="flex gap-2">
          {optional && (
            <GlassPopoverClose className="flex-1 !px-3" onClick={() => onChange('')}>
              Без времени
            </GlassPopoverClose>
          )}
          <GlassPopoverClose variant="solid" className="flex-1 !px-3">
            Готово
          </GlassPopoverClose>
        </div>
      </GlassPopoverContent>
    </GlassPopover>
  );
}
