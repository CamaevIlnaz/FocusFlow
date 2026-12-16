import type { MusicBridge } from './music';

export type Mode = 'focus' | 'short' | 'long';

export interface Settings {
  pomodoro: {
    focusMinutes: number;
    shortMinutes: number;
    longMinutes: number;
    cycles: number;
    autoBreak: boolean;
    autoFocus: boolean;
  };
  hydration: {
    enabled: boolean;
    intervalMinutes: number;
    snoozeMinutes: number;
    startTime: string;
    endTime: string;
  };
  notifications: { enabled: boolean; focusSound: boolean; waterSound: boolean; volume: number };
  appearance: {
    background: 'cozy' | 'forest' | 'custom';
    customBackground: string | null;
    dimming: number;
    opacity: number;
    animations: boolean;
  };
  app: { autoLaunch: boolean; minimizeToTray: boolean; closeToTray: boolean; alwaysOnTop: boolean };
}

export interface TimerState {
  mode: Mode;
  running: boolean;
  endsAt: number | null;
  remainingMs: number;
  totalMs: number;
  completedFocus: number;
}

export interface HydrationState {
  nextAt: number;
  active: boolean;
  glasses: number;
  day: string;
}

export interface Task {
  id: string;
  title: string;
  date: string;
  time: string;
  completed: boolean;
  order: number;
}

export interface AppData {
  schemaVersion: 1;
  settings: Settings;
  timer: TimerState;
  hydration: HydrationState;
  tasks: Task[];
}

export type Action =
  | { type: 'timer/toggle' }
  | { type: 'timer/reset' }
  | { type: 'timer/skip' }
  | { type: 'hydration/drink' }
  | { type: 'hydration/snooze' }
  | { type: 'tasks/save'; task: Task }
  | { type: 'tasks/delete'; id: string }
  | { type: 'tasks/toggle'; id: string }
  | { type: 'tasks/reorder'; ids: string[]; date: string }
  | { type: 'tasks/move'; from: string; to: string }
  | { type: 'settings/save'; settings: Settings }
  | { type: 'settings/reset' };

export interface AppEvent {
  kind: 'focus' | 'water';
  title: string;
  body: string;
}

export interface Bridge {
  load: () => Promise<AppData>;
  dispatch: (action: Action) => Promise<AppData>;
  subscribe: (listener: (data: AppData) => void) => () => void;
  onEvent: (listener: (event: AppEvent) => void) => () => void;
  onNavigate: (listener: (page: 'home' | 'settings') => void) => () => void;
  window: (action: 'minimize' | 'maximize' | 'close') => Promise<void>;
  pickBackground: () => Promise<string | null>;
  music?: MusicBridge;
}

declare global {
  interface Window {
    focusflow?: Bridge;
  }
}
