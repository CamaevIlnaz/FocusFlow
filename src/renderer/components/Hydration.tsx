import { Check, Clock3, Droplet, Moon } from 'lucide-react';
import { GlassButton, GlassCard } from '@/components/liquid-glass';
import { useApp } from '../state/store';
import { formatTime } from '../../shared/time';
import { inHydrationWindow } from '../../modules/hydration/logic';
import { useBackground } from '../state/background';
import { GlassCounter } from '@/components/liquid-glass/glass-counter';
import { Countdown } from './ui';

const GOAL = 8;

function glassesLabel(count: number) {
  const last = count % 10,
    tens = count % 100;
  if (last === 1 && tens !== 11) return 'стакан';
  if (last >= 2 && last <= 4 && (tens < 12 || tens > 14)) return 'стакана';
  return 'стаканов';
}

export function Hydration() {
  const hydration = useApp((s) => s.data.hydration);
  const settings = useApp((s) => s.data.settings.hydration);
  const animations = useApp((s) => s.data.settings.appearance.animations);
  const now = useApp((s) => s.now);
  const dispatch = useApp((s) => s.dispatch);
  const notify = useApp((s) => s.notify);
  const background = useBackground();
  const inWindow = inHydrationWindow(now, settings);
  const active = hydration.active && inWindow;
  const quiet = !settings.enabled || !inWindow;

  return (
    // A small card of content over a picture: the kit's frosted GlassCard. Over a video it
    // repaints what it bends every frame (`live`).
    <GlassCard
      role="region"
      aria-label="Напоминание о воде"
      live={background.kind === 'video' && animations}
      tint={active ? 0.35 : 0.55}
      className={`shrink-0 rounded-[28px] p-5 transition-colors ${active ? 'text-white' : ''}`}
      style={active ? { ['--glass-tint' as string]: '#1663c7' } : undefined}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lead font-semibold tracking-tight">
            <Droplet className="size-[18px] text-[#64b5ff]" strokeWidth={2} />
            {active ? 'Время выпить воду!' : 'Водный баланс'}
          </h2>
          <p className="mt-1 text-caption opacity-60">
            {active
              ? 'Поддерживай водный баланс'
              : quiet
                ? settings.enabled
                  ? `Тихие часы · начнём в ${settings.startTime}`
                  : 'Напоминания выключены'
                : 'Следующее напоминание'}
          </p>
        </div>
        {!active && (
          <div
            className="text-right text-[34px] leading-none font-semibold tracking-tight"
            aria-label={quiet ? undefined : `Через ${formatTime(hydration.nextAt - now)}`}
          >
            {quiet ? (
              <Moon className="size-6 opacity-70" strokeWidth={1.5} />
            ) : (
              <Countdown ms={hydration.nextAt - now} />
            )}
          </div>
        )}
      </div>

      <div
        className="mt-4 flex items-center gap-1.5"
        aria-label={`${hydration.glasses} ${glassesLabel(hydration.glasses)} сегодня`}
      >
        {Array.from({ length: Math.max(GOAL, hydration.glasses) }, (_, i) => (
          <span
            key={i}
            className={`h-1.5 flex-1 rounded-full transition-colors duration-500 ${i < hydration.glasses ? 'bg-[#64b5ff]' : 'bg-current/15'}`}
          />
        ))}
        {/* As the kit's activity card: the figure rolls, the goal is dimmed. */}
        <span aria-hidden className="ml-2 shrink-0 text-ui font-semibold tabular-nums">
          <GlassCounter value={hydration.glasses} />
          <span className="opacity-50">/{GOAL}</span>
        </span>
      </div>

      <div className="mt-4 flex items-center gap-2">
        <GlassButton
          material="tinted"
          className="flex-1 bg-[#2f86f6] text-white"
          icon={active ? <Check /> : <Droplet />}
          onClick={async () => {
            if (await dispatch({ type: 'hydration/drink' }))
              notify('Глоток заботы о себе', 'Так держать!');
          }}
        >
          {active ? 'Выпито' : 'Выпить сейчас'}
        </GlassButton>
        {active && (
          <GlassButton
            icon={<Clock3 />}
            iconPosition="start"
            aria-label={`Напомнить через ${settings.snoozeMinutes} мин`}
            title={`Напомнить через ${settings.snoozeMinutes} мин`}
            onClick={() => void dispatch({ type: 'hydration/snooze' })}
          >
            Через {settings.snoozeMinutes} мин
          </GlassButton>
        )}
      </div>
    </GlassCard>
  );
}
