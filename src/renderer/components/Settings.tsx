import {
  ArrowLeft,
  Bell,
  Check,
  Droplet,
  Image,
  Monitor,
  RotateCcw,
  Timer,
  Upload,
  Volume2,
} from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { Settings as SettingsType } from '../../shared/types';
import { useApp } from '../state/store';
import { bridge } from '../state/bridge';
import { playSound } from '../sound';
import { Modal } from './Shared';
import { MusicSettings } from './Music';
import styles from './Settings.module.css';

function Row({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div className={styles.row}>
      <div>
        <span className={styles.rowTitle}>{title}</span>
        {hint && <small>{hint}</small>}
      </div>
      {children}
    </div>
  );
}
function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <button
      type="button"
      className={`${styles.switch} ${checked ? styles.on : ''}`}
      role="switch"
      aria-label={label}
      aria-checked={checked}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  );
}
function NumberField({
  label,
  value,
  min,
  max,
  onChange,
  unit = 'мин',
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  unit?: string;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  function commit() {
    const parsed = Number(draft);
    const safe =
      draft.trim() && Number.isFinite(parsed)
        ? Math.min(max, Math.max(min, Math.round(parsed)))
        : value;
    setDraft(String(safe));
    if (safe !== value) onChange(safe);
  }
  return (
    <div className={styles.numberField}>
      <input
        aria-label={label}
        type="number"
        min={min}
        max={max}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
      <span>{unit}</span>
    </div>
  );
}
function Range({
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
    <div className={styles.range}>
      <input
        aria-label={label}
        type="range"
        min={min}
        max={max}
        step="0.01"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span>{Math.round(value * 100)}%</span>
    </div>
  );
}

export function Settings() {
  const settings = useApp((s) => s.data.settings);
  const dispatch = useApp((s) => s.dispatch);
  const navigate = useApp((s) => s.navigate);
  const notify = useApp((s) => s.notify);
  const [reset, setReset] = useState(false);
  const closeReset = useCallback(() => setReset(false), []);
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
  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <button className={styles.back} onClick={() => navigate('home')}>
          <ArrowLeft size={18} />
          <span>Назад</span>
        </button>
        <div>
          <h1>Настройки</h1>
          <p>Ваш ритм. Ваше пространство.</p>
        </div>
        <span className={styles.saved}>
          <Check size={13} />
          Сохраняется автоматически
        </span>
      </header>
      <div className={styles.grid}>
        <section className={styles.card}>
          <h2>
            <Timer size={20} />
            Pomodoro
          </h2>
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
          <Row title="Автоматически начинать отдых">
            <Switch
              label="Автоматически начинать отдых"
              checked={p.autoBreak}
              onChange={(autoBreak) => update('pomodoro', { autoBreak })}
            />
          </Row>
          <Row title="Автоматически начинать работу">
            <Switch
              label="Автоматически начинать работу"
              checked={p.autoFocus}
              onChange={(autoFocus) => update('pomodoro', { autoFocus })}
            />
          </Row>
        </section>
        <section className={`${styles.card} ${styles.water}`}>
          <h2>
            <Droplet size={20} />
            Водный баланс
          </h2>
          <Row title="Напоминать о воде">
            <Switch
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
          <Row title="Начало напоминаний">
            <input
              className={styles.time}
              aria-label="Время начала напоминаний"
              type="time"
              required
              value={h.startTime}
              onChange={(e) => {
                if (e.target.value) update('hydration', { startTime: e.target.value });
              }}
            />
          </Row>
          <Row title="Окончание напоминаний">
            <input
              className={styles.time}
              aria-label="Время окончания напоминаний"
              type="time"
              required
              value={h.endTime}
              onChange={(e) => {
                if (e.target.value) update('hydration', { endTime: e.target.value });
              }}
            />
          </Row>
          <p className={styles.note}>
            Вне этого времени напоминания отдыхают вместе с вами. Одинаковое время — напоминания
            круглосуточно.
          </p>
        </section>
        <section className={styles.card}>
          <h2>
            <Bell size={20} />
            Уведомления
          </h2>
          <Row title="Системные уведомления">
            <Switch
              label="Системные уведомления"
              checked={n.enabled}
              onChange={(enabled) => update('notifications', { enabled })}
            />
          </Row>
          <Row title="Звук завершения Pomodoro">
            <Switch
              label="Звук завершения Pomodoro"
              checked={n.focusSound}
              onChange={(focusSound) => update('notifications', { focusSound })}
            />
          </Row>
          <Row title="Звук напоминания о воде">
            <Switch
              label="Звук напоминания о воде"
              checked={n.waterSound}
              onChange={(waterSound) => update('notifications', { waterSound })}
            />
          </Row>
          <Row title="Громкость">
            <Range
              label="Громкость звуков"
              value={n.volume}
              onChange={(volume) => update('notifications', { volume })}
            />
          </Row>
          <div className={styles.soundTests}>
            <button className="text-button" onClick={() => playSound('focus', n.volume)}>
              <Volume2 size={15} />
              Звук Pomodoro
            </button>
            <button className="text-button" onClick={() => playSound('water', n.volume)}>
              <Droplet size={14} />
              Звук воды
            </button>
          </div>
        </section>
        <section className={styles.card}>
          <h2>
            <Image size={20} />
            Внешний вид
          </h2>
          <div className={styles.backgrounds}>
            <button
              className={`${styles.background} ${a.background === 'cozy' ? styles.chosen : ''}`}
              aria-pressed={a.background === 'cozy'}
              onClick={() => update('appearance', { background: 'cozy' })}
            >
              <img src="./assets/cozy-desk.png" alt="Уютный стол, кот и дождливое окно" />
              <span>Уютный вечер</span>
              {a.background === 'cozy' && <Check size={15} />}
            </button>
            <button
              className={`${styles.background} ${a.background === 'forest' ? styles.chosen : ''}`}
              aria-pressed={a.background === 'forest'}
              onClick={() => update('appearance', { background: 'forest' })}
            >
              <img src="./assets/forest.png" alt="Тихий горный лес" />
              <span>Тишина леса</span>
              {a.background === 'forest' && <Check size={15} />}
            </button>
          </div>
          <button className={styles.upload} onClick={() => void upload()}>
            <Upload size={14} />
            {a.background === 'custom' ? 'Заменить своё изображение' : 'Загрузить своё изображение'}
            <small>PNG, JPG, WebP · до 12 МБ</small>
          </button>
          {a.customBackground && a.background !== 'custom' && (
            <button
              className={styles.useCustom}
              onClick={() => update('appearance', { background: 'custom' })}
            >
              Использовать загруженное изображение
            </button>
          )}
          <Row title="Затемнение фона">
            <Range
              label="Затемнение фона"
              value={a.dimming}
              max={0.8}
              onChange={(dimming) => update('appearance', { dimming })}
            />
          </Row>
          <Row title="Непрозрачность карточек">
            <Range
              label="Непрозрачность карточек"
              value={a.opacity}
              min={0.45}
              max={0.98}
              onChange={(opacity) => update('appearance', { opacity })}
            />
          </Row>
          <Row title="Плавные анимации">
            <Switch
              label="Плавные анимации"
              checked={a.animations}
              onChange={(animations) => update('appearance', { animations })}
            />
          </Row>
        </section>
        <MusicSettings className={`${styles.card} ${styles.appCard}`} />
        <section className={`${styles.card} ${styles.appCard}`}>
          <h2>
            <Monitor size={20} />
            Приложение
          </h2>
          <div className={styles.appGrid}>
            <div>
              <Row title="Автозапуск с компьютером" hint="Применяется в установленном приложении">
                <Switch
                  label="Автозапуск при включении компьютера"
                  checked={app.autoLaunch}
                  onChange={(autoLaunch) => update('app', { autoLaunch })}
                />
              </Row>
              <Row title="Сворачивать в системный трей">
                <Switch
                  label="Сворачивание в системный трей"
                  checked={app.minimizeToTray}
                  onChange={(minimizeToTray) => update('app', { minimizeToTray })}
                />
              </Row>
            </div>
            <div>
              <Row title="Продолжать работу при закрытии" hint="Выход — через меню значка в трее">
                <Switch
                  label="Продолжать работу при закрытии окна"
                  checked={app.closeToTray}
                  onChange={(closeToTray) => update('app', { closeToTray })}
                />
              </Row>
              <Row title="Поверх остальных окон">
                <Switch
                  label="Поверх остальных окон"
                  checked={app.alwaysOnTop}
                  onChange={(alwaysOnTop) => update('app', { alwaysOnTop })}
                />
              </Row>
            </div>
          </div>
          <div className={styles.resetRow}>
            <button className="text-button" onClick={() => setReset(true)}>
              <RotateCcw size={14} />
              Вернуть настройки по умолчанию
            </button>
            <span>FocusFlow 1.0.0 · Сделайте паузу для себя</span>
          </div>
        </section>
      </div>
      {reset && (
        <Modal title="Вернуть привычный ритм?" onClose={closeReset}>
          <p className="muted">
            Настройки вернутся к значениям по умолчанию. Ваши задачи и текущий этап сохранятся.
          </p>
          <div className="modal-actions">
            <button className="text-button" onClick={closeReset}>
              Отмена
            </button>
            <button
              className="accent-button"
              onClick={async () => {
                if (await dispatch({ type: 'settings/reset' })) {
                  setReset(false);
                  notify('Настройки восстановлены');
                }
              }}
            >
              Сбросить настройки
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
