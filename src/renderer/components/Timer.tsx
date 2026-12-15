import { Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import { GlassButton, GlassBadge } from '@/components/liquid-glass';
import { useApp } from '../state/store';
import { remainingTime } from '../../modules/pomodoro/logic';
import { formatTime, minutesLabel } from '../../shared/time';
import type { Mode } from '../../shared/types';
import { IconGlassButton, Panel } from './ui';

// Tailwind reads class names from the source as written: every colour class is a literal here.
const PHASE: Record<Mode, { badge: string; title: string; color: string; tint: string }> = {
  focus: {
    badge: 'Фокус',
    title: 'Время концентрации',
    color: '#ff7a59',
    tint: 'bg-[#ff6a45] text-white',
  },
  short: {
    badge: 'Отдых',
    title: 'Короткий отдых',
    color: '#34c759',
    tint: 'bg-[#2fb350] text-white',
  },
  long: {
    badge: 'Отдых',
    title: 'Длинный отдых',
    color: '#64d2ff',
    tint: 'bg-[#1e9bd7] text-white',
  },
};

const R = 128;
const C = 2 * Math.PI * R;

export function Timer() {
  const timer = useApp((s) => s.data.timer);
  const cycles = useApp((s) => s.data.settings.pomodoro.cycles);
  const now = useApp((s) => s.now);
  const dispatch = useApp((s) => s.dispatch);
  const remaining = remainingTime(timer, now);
  const progress = Math.min(1, Math.max(0, remaining / timer.totalMs));
  const paused = !timer.running && remaining < timer.totalMs;
  const phase = PHASE[timer.mode];
  const done = timer.completedFocus % cycles;
  const toggleLabel = timer.running
    ? 'Приостановить таймер'
    : paused
      ? 'Продолжить таймер'
      : 'Запустить таймер';

  return (
    <Panel
      aria-label="Таймер Pomodoro"
      className="flex min-h-0 flex-col items-center justify-between px-6 pt-5 pb-6"
    >
      <header className="flex w-full items-center justify-between">
        <div className="flex items-center gap-3">
          <GlassBadge className={phase.tint}>{phase.badge}</GlassBadge>
          <span className="text-[13px] text-white/60">{phase.title}</span>
        </div>
        <span
          className="text-[13px] text-white/60 tabular-nums"
          aria-label={`Завершено циклов: ${timer.completedFocus}`}
        >
          Цикл {done + 1} из {cycles}
        </span>
      </header>

      <div className="relative grid aspect-square w-[min(100%,300px)] place-items-center">
        <svg className="absolute inset-0 size-full -rotate-90" viewBox="0 0 300 300" aria-hidden>
          <defs>
            <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor={phase.color} stopOpacity="0.5" />
              <stop offset="1" stopColor={phase.color} />
            </linearGradient>
          </defs>
          <circle
            cx="150"
            cy="150"
            r={R}
            fill="none"
            stroke="rgb(255 255 255 / 0.08)"
            strokeWidth="10"
          />
          <circle
            className={paused ? 'ring-breathe' : ''}
            cx="150"
            cy="150"
            r={R}
            fill="none"
            stroke="url(#ring)"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - progress)}
            style={{ transition: 'stroke-dashoffset .35s linear' }}
          />
        </svg>
        <div className="flex flex-col items-center">
          <div
            role="timer"
            aria-label={`Осталось ${formatTime(remaining)}`}
            className="text-[68px] leading-none font-extralight tracking-[-0.04em] tabular-nums"
          >
            {formatTime(remaining)}
          </div>
          <p className="mt-3 text-[13px] text-white/55">
            {timer.mode === 'focus' ? 'Работа' : 'Перерыв'} · {minutesLabel(timer.totalMs / 60_000)}
          </p>
          <span
            className={`mt-2 h-5 text-[11px] font-semibold tracking-[0.12em] text-white/70 uppercase transition-opacity ${paused ? 'opacity-100' : 'opacity-0'}`}
          >
            На паузе
          </span>
        </div>
      </div>

      <div className="flex flex-col items-center gap-4">
        {/* One 48 px row: transport actions are icons, the main action is a tinted word. */}
        <div className="flex items-center gap-3">
          <IconGlassButton
            size="lg"
            label="Сбросить таймер"
            onClick={() => void dispatch({ type: 'timer/reset' })}
          >
            <RotateCcw />
          </IconGlassButton>
          <GlassButton
            size="lg"
            material="tinted"
            aria-label={toggleLabel}
            title={toggleLabel}
            className={`w-44 ${phase.tint}`}
            iconPosition="start"
            icon={timer.running ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
            onClick={() => void dispatch({ type: 'timer/toggle' })}
          >
            {timer.running ? 'Пауза' : paused ? 'Продолжить' : 'Начать'}
          </GlassButton>
          <IconGlassButton
            size="lg"
            label="Пропустить текущий этап"
            onClick={() => void dispatch({ type: 'timer/skip' })}
          >
            <SkipForward />
          </IconGlassButton>
        </div>
        <div className="flex items-center gap-2.5 text-[12px] text-white/50">
          <span className="flex gap-1.5" aria-hidden>
            {Array.from({ length: cycles }, (_, i) => (
              <i
                key={i}
                className="block size-2 rounded-full transition-colors"
                style={{ background: i < done ? phase.color : 'rgb(255 255 255 / 0.18)' }}
              />
            ))}
          </span>
          маленькими шагами к большому
        </div>
      </div>
    </Panel>
  );
}
