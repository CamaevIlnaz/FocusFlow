export function dateKey(value: number | Date = Date.now()): string {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function fromDateKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day, 12);
}

export function shiftDay(key: string, offset: number): string {
  const date = fromDateKey(key);
  date.setDate(date.getDate() + offset);
  return dateKey(date);
}

export function formatTime(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

export function minutesLabel(n: number): string {
  const last = n % 10;
  const teen = n % 100 >= 11 && n % 100 <= 14;
  return `${n} ${teen ? 'минут' : last === 1 ? 'минута' : last >= 2 && last <= 4 ? 'минуты' : 'минут'}`;
}

export function dayLabel(key: string, now = Date.now()): string {
  if (key === dateKey(now)) return 'Сегодня';
  if (key === shiftDay(dateKey(now), -1)) return 'Вчера';
  if (key === shiftDay(dateKey(now), 1)) return 'Завтра';
  return fromDateKey(key).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}
