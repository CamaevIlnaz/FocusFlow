import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { bridge } from './state/bridge';
import { useApp } from './state/store';
import { playSound } from './sound';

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
    clearInterval(interval);
  });
window.addEventListener('beforeunload', () => {
  unsubscribe();
  unsubscribeEvents();
  unsubscribeNavigate();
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
        <div className="flex h-full flex-col items-center justify-center gap-3 bg-[#0d0e10] p-8 text-center text-white">
          <h1 className="text-xl font-semibold">Нужна небольшая пауза</h1>
          <p className="text-sm text-white/60">
            Не удалось отобразить приложение. Сохранённые данные останутся на&nbsp;месте.
          </p>
          <button
            className="mt-2 h-10 cursor-pointer rounded-full bg-white px-5 text-sm font-semibold text-black"
            onClick={() => location.reload()}
          >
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
