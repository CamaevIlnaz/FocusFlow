import {
  ArrowLeft,
  Bell,
  Check,
  Droplet,
  Film,
  Image as ImageIcon,
  Monitor,
  RotateCcw,
  Timer,
  Upload,
  Volume2,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { GlassButton, GlassTabs } from '@/components/liquid-glass';
import { Switch } from '@/components/liquid-glass/controls/Switch';
import { RangeSlider } from '@/components/liquid-glass/controls/RangeSlider';
import { GlassInput } from '@/components/liquid-glass/glass-input';
import {
  GlassDialog,
  GlassDialogClose,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogTitle,
} from '@/components/liquid-glass/glass-dialog';
import type { Settings as SettingsType } from '../../shared/types';
import { BACKGROUNDS, type BackgroundPreset } from '../../shared/backgrounds';
import { useApp } from '../state/store';
import { bridge } from '../state/bridge';
import { playSound } from '../sound';
import { Named, NumberField, Panel, Row } from './ui';

type Section = 'pomodoro' | 'water' | 'sound' | 'look' | 'app';

const SECTIONS = [
  { value: 'pomodoro', label: 'Таймер', icon: <Timer /> },
  { value: 'water', label: 'Вода', icon: <Droplet /> },
  { value: 'sound', label: 'Звук', icon: <Bell /> },
  { value: 'look', label: 'Фон', icon: <ImageIcon /> },
  { value: 'app', label: 'Система', icon: <Monitor /> },
] as const;

/** The kit's Switch, named by the row it sits in. */
function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <Named name={label}>
      <Switch label="" checked={checked} onChange={onChange} color="#34c759" />
    </Named>
  );
}

function Slider({
  label,
  value,
  min = 0,
  max = 1,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
}) {
  return (
    <div className="py-2">
      <RangeSlider
        label={label}
        min={Math.round(min * 100)}
        max={Math.round(max * 100)}
        value={Math.round(value * 100)}
        onChange={(v) => onChange(v / 100)}
      />
    </div>
  );
}

function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="rounded-[22px] bg-black/20 px-4 py-1 ring-1 ring-white/[0.07]">
      {title && (
        <div className="pt-3 pb-1 text-[12px] font-semibold tracking-wide text-white/45 uppercase">
          {title}
        </div>
      )}
      {children}
    </div>
  );
}

function Tile({
  preset,
  chosen,
  onPick,
}: {
  preset: BackgroundPreset;
  chosen: boolean;
  onPick: () => void;
}) {
  // Offline, a remote still cannot load: the tile keeps its name over a soft gradient.
  const [broken, setBroken] = useState(false);
  return (
    <button
      type="button"
      aria-pressed={chosen}
      aria-label={preset.title}
      title={`${preset.title}${preset.source !== 'local' ? ` · ${preset.source}` : ''}`}
      onClick={onPick}
      className={`group relative aspect-[16/10] cursor-pointer overflow-hidden rounded-2xl bg-gradient-to-br from-white/10 to-white/[0.02] outline-none focus-visible:ring-2 focus-visible:ring-[#3291FF] ${chosen ? 'ring-2 ring-white' : 'ring-1 ring-white/10 hover:ring-white/40'}`}
    >
      {!broken && (
        <img
          src={preset.poster}
          alt=""
          loading="lazy"
          crossOrigin={preset.source === 'local' ? undefined : 'anonymous'}
          className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
          draggable={false}
          onError={() => setBroken(true)}
        />
      )}
      <span className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-gradient-to-t from-black/75 to-transparent px-2 pt-5 pb-1.5 text-left text-[11px] font-medium text-white">
        {preset.kind === 'video' && <Film className="size-3 shrink-0" />}
        <span className="truncate">{preset.title}</span>
      </span>
      {chosen && (
        <span className="absolute top-1.5 right-1.5 grid size-5 place-items-center rounded-full bg-white text-black">
          <Check className="size-3" strokeWidth={3} />
        </span>
      )}
    </button>
  );
}

export function Settings() {
  const settings = useApp((s) => s.data.settings);
  const dispatch = useApp((s) => s.dispatch);
  const navigate = useApp((s) => s.navigate);
  const notify = useApp((s) => s.notify);
  const [section, setSection] = useState<Section>('pomodoro');
  const [reset, setReset] = useState(false);
  function update<K extends keyof SettingsType>(category: K, value: Partial<SettingsType[K]>) {
    const current = useApp.getState().data.settings;
    void dispatch({
      type: 'settings/save',
      settings: { ...current, [category]: { ...current[category], ...value } },
    });
  }
  async function upload() {
    try {
      const image = await bridge.pickBackground();
      if (image) update('appearance', { background: 'custom', customBackground: image });
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Не удалось загрузить изображение');
    }
  }
  const p = settings.pomodoro,
    h = settings.hydration,
    n = settings.notifications,
    a = settings.appearance,
    app = settings.app;
  const videos = BACKGROUNDS.filter((b) => b.kind === 'video');
  const photos = BACKGROUNDS.filter((b) => b.kind === 'image');

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <header className="flex items-center gap-4">
        <GlassButton
          icon={<ArrowLeft />}
          iconPosition="start"
          aria-label="Назад"
          onClick={() => navigate('home')}
        >
          Назад
        </GlassButton>
        <div className="min-w-0 flex-1">
          <h1 className="text-[20px] leading-tight font-semibold">Настройки</h1>
          <p className="flex items-center gap-1.5 text-[12px] text-white/50">
            <Check className="size-3" /> Сохраняется автоматически
          </p>
        </div>
        <GlassTabs<Section>
          aria-label="Разделы настроек"
          size="lg"
          value={section}
          onValueChange={setSection}
          options={SECTIONS}
          highlightClassName="bg-white/90 dark:bg-white/20"
        />
      </header>

      <Panel className="scroll-thin min-h-0 flex-1 overflow-y-auto p-5">
        {section === 'pomodoro' && (
          <div className="mx-auto flex max-w-xl flex-col gap-3">
            <Group title="Длительность">
              <Row title="Время концентрации">
                <NumberField
                  label="Продолжительность работы"
                  value={p.focusMinutes}
                  min={1}
                  max={180}
                  onChange={(focusMinutes) => update('pomodoro', { focusMinutes })}
                />
              </Row>
              <Row title="Короткий отдых">
                <NumberField
                  label="Короткий отдых"
                  value={p.shortMinutes}
                  min={1}
                  max={60}
                  onChange={(shortMinutes) => update('pomodoro', { shortMinutes })}
                />
              </Row>
              <Row title="Длинный отдых">
                <NumberField
                  label="Длинный отдых"
                  value={p.longMinutes}
                  min={1}
                  max={120}
                  onChange={(longMinutes) => update('pomodoro', { longMinutes })}
                />
              </Row>
              <Row title="Циклов до длинного отдыха">
                <NumberField
                  label="Количество рабочих циклов"
                  unit=""
                  value={p.cycles}
                  min={1}
                  max={12}
                  onChange={(cycles) => update('pomodoro', { cycles })}
                />
              </Row>
            </Group>
            <Group title="Автоматически">
              <Row title="Начинать отдых">
                <Toggle
                  label="Автоматически начинать отдых"
                  checked={p.autoBreak}
                  onChange={(autoBreak) => update('pomodoro', { autoBreak })}
                />
              </Row>
              <Row title="Начинать работу">
                <Toggle
                  label="Автоматически начинать работу"
                  checked={p.autoFocus}
                  onChange={(autoFocus) => update('pomodoro', { autoFocus })}
                />
              </Row>
            </Group>
          </div>
        )}

        {section === 'water' && (
          <div className="mx-auto flex max-w-xl flex-col gap-3">
            <Group>
              <Row title="Напоминать о воде">
                <Toggle
                  label="Напоминания о воде"
                  checked={h.enabled}
                  onChange={(enabled) => update('hydration', { enabled })}
                />
              </Row>
              <Row title="Интервал напоминаний">
                <NumberField
                  label="Интервал напоминаний о воде"
                  value={h.intervalMinutes}
                  min={1}
                  max={240}
                  onChange={(intervalMinutes) => update('hydration', { intervalMinutes })}
                />
              </Row>
              <Row title="Отложить напоминание на">
                <NumberField
                  label="Время отложенного напоминания"
                  value={h.snoozeMinutes}
                  min={1}
                  max={60}
                  onChange={(snoozeMinutes) => update('hydration', { snoozeMinutes })}
                />
              </Row>
            </Group>
            <Group title="Тихие часы">
              <Row title="Начало напоминаний">
                <GlassInput
                  aria-label="Время начала напоминаний"
                  type="time"
                  required
                  size="sm"
                  clearable={false}
                  className="!w-28"
                  value={h.startTime}
                  onValueChange={(next: string) => {
                    if (next) update('hydration', { startTime: next });
                  }}
                />
              </Row>
              <Row title="Окончание напоминаний">
                <GlassInput
                  aria-label="Время окончания напоминаний"
                  type="time"
                  required
                  size="sm"
                  clearable={false}
                  className="!w-28"
                  value={h.endTime}
                  onValueChange={(next: string) => {
                    if (next) update('hydration', { endTime: next });
                  }}
                />
              </Row>
              <p className="pb-3 text-[12px] leading-relaxed text-white/45">
                Вне этого времени напоминания отдыхают вместе с&nbsp;вами. Одинаковое время&nbsp;—
                напоминания круглосуточно.
              </p>
            </Group>
          </div>
        )}

        {section === 'sound' && (
          <div className="mx-auto flex max-w-xl flex-col gap-3">
            <Group>
              <Row title="Системные уведомления">
                <Toggle
                  label="Системные уведомления"
                  checked={n.enabled}
                  onChange={(enabled) => update('notifications', { enabled })}
                />
              </Row>
              <Row title="Звук завершения Pomodoro">
                <Toggle
                  label="Звук завершения Pomodoro"
                  checked={n.focusSound}
                  onChange={(focusSound) => update('notifications', { focusSound })}
                />
              </Row>
              <Row title="Звук напоминания о воде">
                <Toggle
                  label="Звук напоминания о воде"
                  checked={n.waterSound}
                  onChange={(waterSound) => update('notifications', { waterSound })}
                />
              </Row>
            </Group>
            <Group>
              <Slider
                label="Громкость"
                value={n.volume}
                onChange={(volume) => update('notifications', { volume })}
              />
              <div className="flex gap-2 pb-3">
                <GlassButton
                  size="sm"
                  icon={<Volume2 />}
                  iconPosition="start"
                  onClick={() => playSound('focus', n.volume)}
                >
                  Звук Pomodoro
                </GlassButton>
                <GlassButton
                  size="sm"
                  icon={<Droplet />}
                  iconPosition="start"
                  onClick={() => playSound('water', n.volume)}
                >
                  Звук воды
                </GlassButton>
              </div>
            </Group>
          </div>
        )}

        {section === 'look' && (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-[minmax(0,1fr)_260px] gap-4">
              <div className="flex flex-col gap-4">
                <div>
                  <h2 className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-white/70">
                    <Film className="size-4" /> Живые фоны
                    <span className="font-normal text-white/40">· видео Mixkit</span>
                  </h2>
                  <div className="grid grid-cols-4 gap-2">
                    {videos.map((preset) => (
                      <Tile
                        key={preset.id}
                        preset={preset}
                        chosen={a.background === preset.id}
                        onPick={() => update('appearance', { background: preset.id })}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <h2 className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-white/70">
                    <ImageIcon className="size-4" /> Фото
                    <span className="font-normal text-white/40">· Pexels и встроенные</span>
                  </h2>
                  <div className="grid grid-cols-4 gap-2">
                    {photos.map((preset) => (
                      <Tile
                        key={preset.id}
                        preset={preset}
                        chosen={a.background === preset.id}
                        onPick={() => update('appearance', { background: preset.id })}
                      />
                    ))}
                  </div>
                </div>
              </div>
              <div className="flex flex-col gap-3 self-start">
                <Group title="Своё изображение">
                  <div className="flex flex-col gap-2 py-2">
                    <GlassButton
                      size="sm"
                      icon={<Upload />}
                      iconPosition="start"
                      onClick={() => void upload()}
                    >
                      {a.background === 'custom' ? 'Заменить' : 'Загрузить'}
                    </GlassButton>
                    {a.customBackground && a.background !== 'custom' && (
                      <GlassButton
                        size="sm"
                        onClick={() => update('appearance', { background: 'custom' })}
                      >
                        Использовать загруженное
                      </GlassButton>
                    )}
                    <p className="text-[11px] text-white/40">PNG, JPG, WebP · до 12 МБ</p>
                  </div>
                </Group>
                <Group>
                  <Slider
                    label="Затемнение фона"
                    value={a.dimming}
                    max={0.8}
                    onChange={(dimming) => update('appearance', { dimming })}
                  />
                  <Slider
                    label="Плотность панелей"
                    value={a.opacity}
                    min={0.45}
                    max={0.98}
                    onChange={(opacity) => update('appearance', { opacity })}
                  />
                  <Row title="Анимации и видео" hint="Выключите, чтобы беречь батарею">
                    <Toggle
                      label="Плавные анимации"
                      checked={a.animations}
                      onChange={(animations) => update('appearance', { animations })}
                    />
                  </Row>
                </Group>
              </div>
            </div>
            <p className="text-[11px] text-white/35">
              Онлайн-фоны загружаются из&nbsp;интернета: фото — Pexels, видео — Mixkit, бесплатная
              лицензия. Без сети показывается встроенный фон.
            </p>
          </div>
        )}

        {section === 'app' && (
          <div className="mx-auto flex max-w-xl flex-col gap-3">
            <Group>
              <Row title="Автозапуск с компьютером" hint="Применяется в установленном приложении">
                <Toggle
                  label="Автозапуск при включении компьютера"
                  checked={app.autoLaunch}
                  onChange={(autoLaunch) => update('app', { autoLaunch })}
                />
              </Row>
              <Row title="Сворачивать в системный трей">
                <Toggle
                  label="Сворачивание в системный трей"
                  checked={app.minimizeToTray}
                  onChange={(minimizeToTray) => update('app', { minimizeToTray })}
                />
              </Row>
              <Row title="Продолжать работу при закрытии" hint="Выход — через меню значка в трее">
                <Toggle
                  label="Продолжать работу при закрытии окна"
                  checked={app.closeToTray}
                  onChange={(closeToTray) => update('app', { closeToTray })}
                />
              </Row>
              <Row title="Поверх остальных окон">
                <Toggle
                  label="Поверх остальных окон"
                  checked={app.alwaysOnTop}
                  onChange={(alwaysOnTop) => update('app', { alwaysOnTop })}
                />
              </Row>
            </Group>
            <div className="flex items-center justify-between px-1">
              <GlassButton
                size="sm"
                icon={<RotateCcw />}
                iconPosition="start"
                onClick={() => setReset(true)}
              >
                Вернуть настройки по умолчанию
              </GlassButton>
              <span className="text-[12px] text-white/40">FocusFlow 1.0.0</span>
            </div>
          </div>
        )}
      </Panel>

      <GlassDialog alert open={reset} onOpenChange={setReset}>
        <GlassDialogContent>
          <GlassDialogTitle>Вернуть привычный ритм?</GlassDialogTitle>
          <GlassDialogDescription>
            Настройки вернутся к&nbsp;значениям по умолчанию. Задачи и&nbsp;текущий этап сохранятся.
          </GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>Отмена</GlassDialogClose>
            <GlassDialogClose
              variant="solid"
              onClick={async () => {
                if (await dispatch({ type: 'settings/reset' })) notify('Настройки восстановлены');
              }}
            >
              Сбросить
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </div>
  );
}
