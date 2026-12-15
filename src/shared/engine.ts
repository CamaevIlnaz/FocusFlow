import { DEFAULT_SETTINGS } from './defaults';
import { dateKey } from './time';
import { nextPhase, resetTimer, toggleTimer } from '../modules/pomodoro/logic';
import { inHydrationWindow, nextAllowedTime, nextDrink } from '../modules/hydration/logic';
import type { Action, AppData, AppEvent } from './types';
import { normalizeSettings } from './validation';

export interface Transition {
  data: AppData;
  events: AppEvent[];
}

export function tick(data: AppData, now: number): Transition {
  let timer = data.timer;
  let hydration = data.hydration;
  const events: AppEvent[] = [];
  let count = 0;
  while (timer.running && timer.endsAt !== null && timer.endsAt <= now && count < 10_000) {
    timer = nextPhase(timer, data.settings, timer.endsAt);
    count += 1;
  }
  if (count > 0) {
    // Keep an extreme clock jump bounded, without creating an overdue loop.
    if (count === 10_000 && timer.endsAt !== null && timer.endsAt <= now) {
      timer = { ...timer, endsAt: now + timer.totalMs };
    }
    events.push({
      kind: 'focus',
      title: timer.mode === 'focus' ? 'Пора вернуться к важному' : 'Вы заслужили отдых',
      body:
        timer.mode === 'focus'
          ? 'Новый этап концентрации готов к запуску.'
          : timer.mode === 'long'
            ? 'Рабочий цикл завершён. Время большого перерыва.'
            : 'Отвлекитесь от экрана и немного потянитесь.',
    });
  }
  if (hydration.day !== dateKey(now)) {
    hydration = { ...hydration, day: dateKey(now), glasses: 0 };
  }
  const h = data.settings.hydration;
  if (h.enabled && !hydration.active && now >= hydration.nextAt) {
    if (inHydrationWindow(now, h)) {
      hydration = { ...hydration, active: true };
      events.push({
        kind: 'water',
        title: 'Время выпить воду!',
        body: 'Небольшой глоток — хорошая забота о себе.',
      });
    } else {
      hydration = { ...hydration, nextAt: nextAllowedTime(now, h) };
    }
  }
  return {
    data:
      timer === data.timer && hydration === data.hydration ? data : { ...data, timer, hydration },
    events,
  };
}

export function reduce(data: AppData, action: Action, now: number): AppData {
  switch (action.type) {
    case 'timer/toggle':
      return { ...data, timer: toggleTimer(data.timer, now) };
    case 'timer/reset':
      return { ...data, timer: resetTimer(data.timer, data.settings) };
    case 'timer/skip':
      return { ...data, timer: nextPhase(data.timer, data.settings, now, false) };
    case 'hydration/drink':
      return {
        ...data,
        hydration: {
          active: false,
          nextAt: nextDrink(now, data.settings.hydration),
          day: dateKey(now),
          glasses: (data.hydration.day === dateKey(now) ? data.hydration.glasses : 0) + 1,
        },
      };
    case 'hydration/snooze':
      return {
        ...data,
        hydration: {
          ...data.hydration,
          active: false,
          nextAt: nextDrink(now, data.settings.hydration, true),
        },
      };
    case 'tasks/save': {
      const exists = data.tasks.some((task) => task.id === action.task.id);
      if (!exists && data.tasks.length >= 20_000) return data;
      return {
        ...data,
        tasks: exists
          ? data.tasks.map((task) => (task.id === action.task.id ? action.task : task))
          : [...data.tasks, action.task],
      };
    }
    case 'tasks/delete':
      return { ...data, tasks: data.tasks.filter((task) => task.id !== action.id) };
    case 'tasks/toggle':
      return {
        ...data,
        tasks: data.tasks.map((task) =>
          task.id === action.id ? { ...task, completed: !task.completed } : task,
        ),
      };
    case 'tasks/reorder': {
      const ordered = action.ids.filter((id) =>
        data.tasks.some((task) => task.id === id && task.date === action.date),
      );
      const rest = data.tasks
        .filter((task) => task.date === action.date && !ordered.includes(task.id))
        .sort((a, b) => a.order - b.order)
        .map((task) => task.id);
      const ids = [...ordered, ...rest];
      return {
        ...data,
        tasks: data.tasks.map((task) =>
          task.date === action.date ? { ...task, order: ids.indexOf(task.id) } : task,
        ),
      };
    }
    case 'tasks/move': {
      if (action.from === action.to) return data;
      const end = Math.max(
        -1,
        ...data.tasks.filter((task) => task.date === action.to).map((task) => task.order),
      );
      let offset = 0;
      return {
        ...data,
        tasks: data.tasks.map((task) =>
          task.date === action.from && !task.completed
            ? { ...task, date: action.to, order: end + ++offset }
            : task,
        ),
      };
    }
    case 'settings/save':
    case 'settings/reset': {
      const settings = normalizeSettings(
        action.type === 'settings/reset' ? DEFAULT_SETTINGS : action.settings,
      );
      const timer =
        !data.timer.running && data.timer.remainingMs === data.timer.totalMs
          ? resetTimer(data.timer, settings)
          : data.timer;
      const hChanged =
        JSON.stringify(settings.hydration) !== JSON.stringify(data.settings.hydration);
      return {
        ...data,
        settings,
        timer,
        hydration: hChanged
          ? { ...data.hydration, active: false, nextAt: nextDrink(now, settings.hydration) }
          : data.hydration,
      };
    }
  }
}
