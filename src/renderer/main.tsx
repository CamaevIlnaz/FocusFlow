import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { bridge } from './state/bridge';
import { useApp } from './state/store';
import { playSound } from './sound';
import { initializeMusic } from './state/music';

const unsubscribe = bridge.subscribe((data) => useApp.getState().setData(data));
const unsubscribeEvents = bridge.onEvent((event) => {
  const settings = useApp.getState().data.settings.notifications;
  if (
    (event.kind === 'focus' && settings.focusSound) ||
    (event.kind === 'water' && settings.waterSound)
  )
    playSound(event.kind, settings.volume);
  useApp.getState().notify(event.title);
});
const unsubscribeNavigate = bridge.onNavigate((page) => useApp.getState().navigate(page));
const disposeMusic = initializeMusic();
const interval = setInterval(() => useApp.setState({ now: Date.now() }), 250);
void bridge
  .load()
  .then((data) => useApp.getState().setData(data))
  .catch((error: unknown) => {
    useApp
      .getState()
      .notify(error instanceof Error ? error.message : 'Не удалось открыть хранилище');
  });

if (import.meta.hot)
  import.meta.hot.dispose(() => {
    unsubscribe();
    unsubscribeEvents();
    unsubscribeNavigate();
    disposeMusic();
    clearInterval(interval);
  });
window.addEventListener('beforeunload', () => {
  unsubscribe();
  unsubscribeEvents();
  unsubscribeNavigate();
  disposeMusic();
  clearInterval(interval);
});

class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    if (this.state.error)
      return (
        <div className="error-screen">
          <h1>Нужна небольшая пауза</h1>
          <p>Не удалось отобразить приложение. Сохранённые данные останутся на месте.</p>
          <button className="accent-button" onClick={() => location.reload()}>
            Открыть заново
          </button>
        </div>
      );
    return this.props.children;
  }
}
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>,
);
