import { Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import { GlassButton } from '@/components/liquid-glass';
import { useApp } from '../state/store';
import { remainingTime } from '../../modules/pomodoro/logic';
import { formatTime, minutesLabel } from '../../shared/time';
import type { Mode } from '../../shared/types';
import { Countdown, IconGlassButton, Panel } from './ui';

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
          {/* A plain pill, as the kit's chips: GlassBadge is a running marquee, which cut the
              short word into «ус • Фоку». */}
          <span
            className={`inline-flex h-6 items-center rounded-full px-2.5 text-micro font-semibold tracking-wide uppercase ${phase.tint}`}
          >
            {phase.badge}
          </span>
          <span className="text-ui text-white/60">{phase.title}</span>
        </div>
        <span
          className="text-ui text-white/60 tabular-nums"
          aria-label={`Завершено циклов: ${timer.completedFocus}`}
        >
          Цикл {done + 1} из {cycles}
        </span>
      </header>

      <div className="relative grid aspect-square w-[min(100%,300px)] place-items-center">
        {/* The kit's activity ring: the share left, in the phase's colour, over a faint track. */}
        <span
          aria-hidden
          className={`ring absolute inset-0 rounded-full ${paused ? 'ring-breathe' : ''}`}
          style={{ ['--ring' as string]: progress, ['--ring-colour' as string]: phase.color }}
        />
        {/* The figure sits in the very centre of the ring; its captions hang below it and do
            not push it up. */}
        <div className="relative flex flex-col items-center">
          {/* As the kit's clock: a large semibold figure, its digits rolling on drums. */}
          <div
            role="timer"
            aria-label={`Осталось ${formatTime(remaining)}`}
            className="text-[72px] leading-none font-semibold tracking-tight"
          >
            <Countdown ms={remaining} />
          </div>
          <div className="absolute top-full mt-3 flex flex-col items-center whitespace-nowrap">
            <p className="text-ui font-medium text-white/60">
              {timer.mode === 'focus' ? 'Работа' : 'Перерыв'} ·{' '}
              {minutesLabel(timer.totalMs / 60_000)}
            </p>
            <span
              className={`mt-2 h-5 text-micro font-semibold tracking-wide text-white/60 uppercase transition-opacity ${paused ? 'opacity-100' : 'opacity-0'}`}
            >
              На паузе
            </span>
          </div>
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
        <div className="flex items-center gap-2.5 text-caption text-white/50">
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
