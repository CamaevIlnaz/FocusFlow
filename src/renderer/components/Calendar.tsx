import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { dateKey, fromDateKey } from '../../shared/time';

const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];

/** A month grid. Plain buttons: it lives inside a glass popover, which is the glass. */
export function Calendar({
  selected,
  onSelect,
}: {
  selected: string;
  onSelect: (date: string) => void;
}) {
  const [month, setMonth] = useState(() => {
    const d = fromDateKey(selected);
    return new Date(d.getFullYear(), d.getMonth(), 1, 12);
  });
  const start = new Date(month);
  start.setDate(1 - ((month.getDay() + 6) % 7));
  const days = Array.from({ length: 42 }, (_, i) => {
    const day = new Date(start);
    day.setDate(start.getDate() + i);
    return day;
  });
  const today = dateKey();
  const move = (offset: number) =>
    setMonth(new Date(month.getFullYear(), month.getMonth() + offset, 1, 12));
  const nav =
    'grid size-8 cursor-pointer place-items-center rounded-full bg-current/10 hover:bg-current/15 outline-none focus-visible:ring-2 focus-visible:ring-[#3291FF] [&_svg]:size-4';
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          className={nav}
          aria-label="Предыдущий месяц"
          onClick={() => move(-1)}
        >
          <ChevronLeft />
        </button>
        <label className="relative cursor-pointer rounded-full px-2 py-1 text-[14px] font-semibold capitalize hover:bg-current/10">
          {month.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })}
          <input
            aria-label="Выбрать месяц и год"
            className="absolute inset-0 cursor-pointer opacity-0"
            type="month"
            min="2000-01"
            max="2099-12"
            value={`${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`}
            onChange={(e) => {
              if (e.target.value) setMonth(fromDateKey(`${e.target.value}-01`));
            }}
          />
        </label>
        <button type="button" className={nav} aria-label="Следующий месяц" onClick={() => move(1)}>
          <ChevronRight />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center">
        {WEEKDAYS.map((day) => (
          <span key={day} className="py-1 text-[11px] font-medium opacity-45">
            {day}
          </span>
        ))}
        {days.map((day) => {
          const key = dateKey(day);
          const chosen = key === selected;
          const outside = day.getMonth() !== month.getMonth();
          return (
            <button
              key={key}
              type="button"
              className={`relative grid h-8 cursor-pointer place-items-center rounded-full text-[13px] tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-[#3291FF] ${
                chosen
                  ? 'bg-[#0a84ff] font-semibold text-white'
                  : `hover:bg-current/10 ${outside ? 'opacity-35' : ''}`
              } ${key === today && !chosen ? 'font-semibold text-[#4ea3ff]' : ''}`}
              aria-label={day.toLocaleDateString('ru-RU', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
              aria-pressed={chosen}
              onClick={() => onSelect(key)}
            >
              {day.getDate()}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        className="mt-1 h-9 cursor-pointer rounded-full bg-current/10 text-[13px] font-semibold hover:bg-current/15"
        onClick={() => onSelect(today)}
      >
        Вернуться к сегодняшнему дню
      </button>
    </div>
  );
}
