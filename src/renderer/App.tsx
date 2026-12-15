import { Check, Leaf, Square, Minus, Settings as SettingsIcon, X } from 'lucide-react';
import { useApp } from './state/store';
import { bridge } from './state/bridge';
import { Timer } from './components/Timer';
import { Hydration } from './components/Hydration';
import { Tasks } from './components/Tasks';
import { Settings } from './components/Settings';
import { IconButton } from './components/Shared';
import type { CSSProperties } from 'react';
import './global.css';

export function App() {
  const appearance = useApp((s) => s.data.settings.appearance);
  const page = useApp((s) => s.page);
  const navigate = useApp((s) => s.navigate);
  const ready = useApp((s) => s.ready);
  const toast = useApp((s) => s.toast);
  const background =
    appearance.background === 'custom' && appearance.customBackground
      ? appearance.customBackground
      : `./assets/${appearance.background === 'forest' ? 'forest.png' : 'cozy-desk.png'}`;
  const variables = {
    '--bg-dimming': appearance.dimming,
    '--panel-opacity': appearance.opacity,
  } as CSSProperties;
  return (
    <div className={`scene ${!appearance.animations ? 'no-motion' : ''}`} style={variables}>
      <img className="scene-background" src={background} alt="" />
      <div className="scene-shade" />
      <main className={`window-shell ${page === 'settings' ? 'settings-shell' : ''}`}>
        <header
          className="titlebar"
          onDoubleClick={(event) => {
            if (!(event.target as Element).closest('button')) void bridge.window('maximize');
          }}
        >
          <div className="brand">
            <img src="./assets/icon.svg" alt="" />
            <span>
              Focus<span className="brand-light">Flow</span>
            </span>
            <i />
            <span className="brand-caption">время для важного</span>
          </div>
          <div className="window-controls">
            <IconButton
              label={page === 'settings' ? 'Вернуться на главный экран' : 'Открыть настройки'}
              className={`settings-button ${page === 'settings' ? 'selected' : ''}`}
              onClick={() => navigate(page === 'home' ? 'settings' : 'home')}
            >
              <SettingsIcon size={21} strokeWidth={1.5} />
            </IconButton>
            {window.focusflow && (
              <>
                <span className="window-divider" />
                <IconButton label="Свернуть окно" onClick={() => void bridge.window('minimize')}>
                  <Minus size={19} strokeWidth={1.4} />
                </IconButton>
                <IconButton
                  label="Развернуть или восстановить окно"
                  onClick={() => void bridge.window('maximize')}
                >
                  <Square size={15} strokeWidth={1.5} />
                </IconButton>
                <IconButton
                  label="Закрыть окно"
                  className="window-close"
                  onClick={() => void bridge.window('close')}
                >
                  <X size={21} strokeWidth={1.4} />
                </IconButton>
              </>
            )}
          </div>
        </header>
        {!ready ? (
          <div className="loading">
            <Leaf size={29} strokeWidth={1} />
            Готовим ваше пространство…
          </div>
        ) : page === 'settings' ? (
          <Settings />
        ) : (
          <div className="dashboard">
            <Timer />
            <div className="right-column">
              <Hydration />
              <Tasks />
            </div>
            <div className="quiet-note">
              <Leaf size={12} strokeWidth={1.3} />
              <span>Всё важное начинается с одного спокойного шага.</span>
            </div>
          </div>
        )}
      </main>
      <div className="scene-signature">Сосредоточьтесь на главном. Об остальном мы напомним.</div>
      {toast && (
        <div className="toast" role="status">
          <Check size={16} />
          {toast}
        </div>
      )}
    </div>
  );
}
