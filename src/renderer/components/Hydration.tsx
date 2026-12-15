import { Check, Clock3, Droplet, Moon } from 'lucide-react';
import { useApp } from '../state/store';
import { WaterGlass } from './Icons';
import { formatTime } from '../../shared/time';
import { inHydrationWindow } from '../../modules/hydration/logic';
import styles from './Hydration.module.css';

export function Hydration() {
  const hydration = useApp((s) => s.data.hydration);
  const settings = useApp((s) => s.data.settings.hydration);
  const now = useApp((s) => s.now);
  const dispatch = useApp((s) => s.dispatch);
  const notify = useApp((s) => s.notify);
  const active = hydration.active && inHydrationWindow(now, settings);
  const quiet = !settings.enabled || !inHydrationWindow(now, settings);
  return (
    <section
      className={`${styles.card} ${active ? styles.active : ''}`}
      aria-label="Напоминание о воде"
    >
      <div className={styles.content}>
        <h2>
          <Droplet size={29} strokeWidth={1.55} />
          <span>{active ? 'Время выпить воду!' : 'Водный баланс'}</span>
        </h2>
        <p className={styles.subtitle}>
          {active
            ? 'Поддерживай водный баланс'
            : quiet
              ? settings.enabled
                ? 'Время для тихого отдыха'
                : 'Напоминания выключены'
              : 'Забота о себе — в маленьких привычках'}
        </p>
        {!active && (
          <div className={styles.countdown}>
            {quiet ? (
              <Moon size={21} strokeWidth={1.5} />
            ) : (
              <span>{formatTime(hydration.nextAt - now)}</span>
            )}
            <small>
              {quiet
                ? settings.enabled
                  ? `Начнём в ${settings.startTime}`
                  : 'Вы всегда можете выпить сейчас'
                : 'Следующее напоминание'}
            </small>
          </div>
        )}
        <button
          className={styles.drink}
          onClick={async () => {
            if (await dispatch({ type: 'hydration/drink' }))
              notify('Глоток заботы о себе. Так держать!');
          }}
        >
          {active ? (
            <>
              Выпито <Check size={23} />
            </>
          ) : (
            <>
              Выпить сейчас <Droplet size={17} />
            </>
          )}
        </button>
        {active && (
          <button
            className={styles.snooze}
            onClick={() => void dispatch({ type: 'hydration/snooze' })}
          >
            <Clock3 size={19} />
            Напомнить через {settings.snoozeMinutes} мин
          </button>
        )}
      </div>
      <WaterGlass />
      <span className={styles.daily}>
        {hydration.glasses > 0
          ? `${hydration.glasses} ${hydration.glasses === 1 ? 'стакан' : hydration.glasses < 5 ? 'стакана' : 'стаканов'} сегодня`
          : 'Пусть забота станет привычкой'}
      </span>
    </section>
  );
}
