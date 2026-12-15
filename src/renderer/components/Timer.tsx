import { Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import { useApp } from '../state/store';
import { remainingTime } from '../../modules/pomodoro/logic';
import { formatTime, minutesLabel } from '../../shared/time';
import { Tomato } from './Icons';
import { IconButton } from './Shared';
import styles from './Timer.module.css';

const labels = { focus: 'Фокус', short: 'Короткий отдых', long: 'Длинный отдых' };

export function Timer() {
  const timer = useApp((s) => s.data.timer);
  const cycles = useApp((s) => s.data.settings.pomodoro.cycles);
  const now = useApp((s) => s.now);
  const dispatch = useApp((s) => s.dispatch);
  const remaining = remainingTime(timer, now);
  const progress = Math.min(1, Math.max(0, remaining / timer.totalMs));
  const circumference = 2 * Math.PI * 208;
  const paused = !timer.running && remaining < timer.totalMs;
  return (
    <section className={`${styles.timer} ${styles[timer.mode]}`} aria-label="Таймер Pomodoro">
      <div className={styles.dial}>
        <svg className={styles.ring} viewBox="0 0 460 460" aria-hidden="true">
          <defs>
            <linearGradient id="timerGradient" x1=".2" y1="1" x2=".8" y2="0">
              <stop stopColor="var(--ring-dark)" />
              <stop offset=".48" stopColor="var(--ring-color)" />
              <stop offset="1" stopColor="var(--ring-light)" />
            </linearGradient>
            <filter id="ringGlow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="5" />
            </filter>
          </defs>
          <circle className={styles.track} cx="230" cy="230" r="208" />
          <circle
            className={styles.glow}
            cx="230"
            cy="230"
            r="208"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - progress)}
            transform="rotate(-90 230 230)"
            filter="url(#ringGlow)"
          />
          <circle
            className={styles.progress}
            cx="230"
            cy="230"
            r="208"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - progress)}
            transform="rotate(-90 230 230)"
          />
        </svg>
        <div className={styles.inside}>
          <Tomato className={styles.tomato} />
          <h1>{labels[timer.mode]}</h1>
          <div
            className={styles.time}
            role="timer"
            aria-label={`Осталось ${formatTime(remaining)}`}
          >
            {formatTime(remaining)}
          </div>
          <p>
            {timer.mode === 'focus' ? 'Работа' : 'Перерыв'} <span>·</span>{' '}
            {minutesLabel(timer.totalMs / 60_000)}
          </p>
          {paused && <span className={styles.paused}>На паузе</span>}
        </div>
      </div>
      <div className={styles.controls}>
        <IconButton
          label="Сбросить таймер"
          className={styles.secondary}
          onClick={() => void dispatch({ type: 'timer/reset' })}
        >
          <RotateCcw size={25} strokeWidth={1.7} />
        </IconButton>
        <IconButton
          label={
            timer.running
              ? 'Приостановить таймер'
              : paused
                ? 'Продолжить таймер'
                : 'Запустить таймер'
          }
          className={styles.primary}
          onClick={() => void dispatch({ type: 'timer/toggle' })}
        >
          {timer.running ? (
            <Pause size={34} fill="currentColor" strokeWidth={1.5} />
          ) : (
            <Play size={34} fill="currentColor" strokeWidth={1.5} />
          )}
        </IconButton>
        <IconButton
          label="Пропустить текущий этап"
          className={styles.secondary}
          onClick={() => void dispatch({ type: 'timer/skip' })}
        >
          <SkipForward size={26} strokeWidth={1.7} />
        </IconButton>
      </div>
      <div className={styles.cycle} aria-label={`Завершено циклов: ${timer.completedFocus}`}>
        <span className={styles.cycleDots}>
          {Array.from({ length: cycles }, (_, i) => (
            <i key={i} className={i < timer.completedFocus % cycles ? styles.filled : ''} />
          ))}
        </span>
        <span>
          {(timer.completedFocus % cycles) + 1} из {cycles}{' '}
          <span className={styles.cycleMuted}>· маленькими шагами к большому</span>
        </span>
      </div>
    </section>
  );
}
