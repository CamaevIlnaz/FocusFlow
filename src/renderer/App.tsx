import { Leaf, Minus, Settings as SettingsIcon, Square, X } from 'lucide-react';
import type { CSSProperties } from 'react';
import { GlassToaster } from '@/components/liquid-glass/glass-toast';
import { useApp } from './state/store';
import { bridge, desktop } from './state/bridge';
import { Backdrop, SceneFront } from './components/Backdrop';
import { useScene } from './state/background';
import { Timer } from './components/Timer';
import { Hydration } from './components/Hydration';
import { Tasks } from './components/Tasks';
import { Settings } from './components/Settings';
import { IconGlassButton } from './components/ui';
import './styles.css';

/** Window buttons: small plain controls, as on any Windows title bar. */
function WindowButton({
  label,
  onClick,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`grid size-8 cursor-pointer place-items-center rounded-full text-white/70 transition-colors outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-[#3291FF] [&_svg]:size-4 ${danger ? 'hover:bg-[#e5484d]' : 'hover:bg-white/15'}`}
    >
      {children}
    </button>
  );
}

export function App() {
  const appearance = useApp((s) => s.data.settings.appearance);
  const page = useApp((s) => s.page);
  const navigate = useApp((s) => s.navigate);
  const ready = useApp((s) => s.ready);
  const scene = useScene();
  const variables = {
    '--bg-dimming': appearance.dimming,
    // «Плотность панелей» 0.45…0.98 → the plain panels' fill.
    '--panel-alpha': (0.12 + (appearance.opacity - 0.45) * 0.9).toFixed(3),
  } as CSSProperties;

  return (
    <div
      className={`relative flex h-full flex-col text-white ${!appearance.animations ? 'no-motion' : ''}`}
      style={variables}
    >
      <Backdrop />
      {/* The window has no system frame: the bar drags it, and a double click maximizes it
          (Tauri's drag region; every part of the bar that is not a control carries it). */}
      <header data-tauri-drag-region className="flex h-14 shrink-0 items-center gap-3 pr-3 pl-5">
        <div data-tauri-drag-region className="flex items-center gap-2.5">
          <img
            data-tauri-drag-region
            src="./assets/icon.svg"
            alt=""
            className="size-6"
            draggable={false}
          />
          <span data-tauri-drag-region className="text-[15px] font-semibold tracking-tight">
            Focus<span className="font-light text-white/70">Flow</span>
          </span>
          <span data-tauri-drag-region className="hidden text-[12px] text-white/40 sm:inline">
            · время для важного
          </span>
        </div>
        <div data-tauri-drag-region className="h-full flex-1" />
        <IconGlassButton
          label={page === 'settings' ? 'Вернуться на главный экран' : 'Открыть настройки'}
          aria-pressed={page === 'settings'}
          onClick={() => navigate(page === 'home' ? 'settings' : 'home')}
        >
          <SettingsIcon />
        </IconGlassButton>
        {desktop && (
          <div className="ml-1 flex items-center gap-1 border-l border-white/10 pl-3">
            <WindowButton label="Свернуть окно" onClick={() => void bridge.window('minimize')}>
              <Minus />
            </WindowButton>
            <WindowButton
              label="Развернуть или восстановить окно"
              onClick={() => void bridge.window('maximize')}
            >
              <Square className="!size-3.5" />
            </WindowButton>
            <WindowButton label="Закрыть окно" danger onClick={() => void bridge.window('close')}>
              <X />
            </WindowButton>
          </div>
        )}
      </header>

      <main
        className="flex min-h-0 flex-1 flex-col px-3 pb-3"
        style={scene ? { paddingLeft: scene.left } : undefined}
      >
        {!ready ? (
          <div className="m-auto flex flex-col items-center gap-3 text-white/70">
            <Leaf className="size-7" strokeWidth={1.2} />
            Готовим ваше пространство…
          </div>
        ) : (
          // On a large screen the content keeps a comfortable size in the middle, and the
          // background shows on every side; in a small window it fills the window as before.
          // A scene (the cat and the mug) sets where the content starts instead.
          <div
            className={`${scene ? 'mr-auto' : 'mx-auto'} my-auto flex max-h-[760px] min-h-0 w-full max-w-[1120px] flex-1 flex-col`}
          >
            {page === 'settings' ? (
              <Settings />
            ) : (
              <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(340px,38%)] gap-3">
                <Timer />
                <div className="flex min-h-0 flex-col gap-3">
                  <Hydration />
                  <Tasks />
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {ready && scene && <SceneFront src={scene.front} />}

      <GlassToaster
        side="bottom"
        align="center"
        aria-label="Уведомления"
        labels={{ less: 'Свернуть', clear: 'Очистить' }}
      />
    </div>
  );
}
