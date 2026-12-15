import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { dateKey, fromDateKey } from '../../shared/time';
import { IconButton } from './Shared';
import styles from './Tasks.module.css';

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
  return (
    <div className={styles.calendar}>
      <div className={styles.calendarHead}>
        <IconButton label="Предыдущий месяц" onClick={() => move(-1)}>
          <ChevronLeft size={17} />
        </IconButton>
        <label className={styles.monthPicker}>
          <span>{month.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })}</span>
          <input
            aria-label="Выбрать месяц и год"
            type="month"
            min="2000-01"
            max="2099-12"
            value={`${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`}
            onChange={(e) => {
              if (e.target.value) setMonth(fromDateKey(`${e.target.value}-01`));
            }}
          />
        </label>
        <IconButton label="Следующий месяц" onClick={() => move(1)}>
          <ChevronRight size={17} />
        </IconButton>
      </div>
      <div className={styles.calendarGrid}>
        {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map((day) => (
          <span className={styles.weekday} key={day}>
            {day}
          </span>
        ))}
        {days.map((day) => {
          const key = dateKey(day);
          return (
            <button
              key={key}
              type="button"
              className={`${day.getMonth() !== month.getMonth() ? styles.outside : ''} ${key === selected ? styles.selectedDay : ''} ${key === today ? styles.today : ''}`}
              aria-label={day.toLocaleDateString('ru-RU', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
              aria-pressed={key === selected}
              onClick={() => onSelect(key)}
            >
              {day.getDate()}
            </button>
          );
        })}
      </div>
      <button className={styles.goToday} onClick={() => onSelect(today)}>
        Вернуться к сегодняшнему дню
      </button>
    </div>
  );
}
