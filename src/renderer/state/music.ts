import { create } from 'zustand';
import { DEFAULT_MUSIC_VOLUME, MUSIC_SCHEME, type MusicTrack } from '../../shared/music';
import { useApp } from './store';
import { webMusic, webTrackUrl } from './webMusic';

const desktop = window.focusflow?.music;
const library = desktop ?? webMusic;
const audio = new Audio();
audio.preload = 'metadata';
audio.volume = DEFAULT_MUSIC_VOLUME;
let source = '';
let request = 0;
let reportedError = 0;

interface MusicState {
  tracks: MusicTrack[];
  selected: string | null;
  volume: number;
  elapsed: number;
  duration: number;
  playing: boolean;
  loading: boolean;
  busy: boolean;
  importTracks: () => Promise<void>;
  removeTrack: (id: string) => Promise<void>;
  toggle: () => void;
  playTrack: (id: string) => void;
  step: (offset: -1 | 1) => void;
  seek: (time: number) => void;
  setVolume: (volume: number) => void;
}

function notify(message: string) {
  useApp.getState().notify(message);
}

function releaseSource() {
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
  if (source.startsWith('blob:')) URL.revokeObjectURL(source);
  source = '';
}

function playbackError(attempt: number) {
  if (attempt !== request || reportedError === attempt) return;
  reportedError = attempt;
  useMusic.setState({ loading: false, playing: false });
  notify('Не удалось воспроизвести трек. Проверьте формат файла.');
}

export const useMusic = create<MusicState>((set, get) => ({
  tracks: [],
  selected: null,
  volume: DEFAULT_MUSIC_VOLUME,
  elapsed: 0,
  duration: 0,
  playing: false,
  loading: false,
  busy: false,
  async importTracks() {
    if (get().busy) return;
    set({ busy: true });
    try {
      const { tracks, skipped } = await library.importTracks();
      set({ tracks, selected: get().selected ?? tracks[0]?.id ?? null });
      if (skipped.length) notify(`Не удалось добавить: ${skipped.join(', ')}`);
    } catch {
      notify('Не удалось загрузить музыку');
    } finally {
      set({ busy: false });
    }
  },
  async removeTrack(id) {
    if (get().busy) return;
    set({ busy: true });
    if (get().selected === id) {
      request++;
      releaseSource();
      set({ playing: false, loading: false, elapsed: 0, duration: 0 });
    }
    try {
      const tracks = await library.removeTrack(id);
      set({ tracks, selected: get().selected === id ? (tracks[0]?.id ?? null) : get().selected });
    } catch {
      notify('Не удалось удалить трек');
    } finally {
      set({ busy: false });
    }
  },
  toggle() {
    const { selected, playing, loading, playTrack } = get();
    if (playing || loading) {
      request++;
      audio.pause();
      set({ playing: false, loading: false });
    } else if (selected) playTrack(selected);
  },
  async playTrack(id) {
    if (!get().tracks.some((track) => track.id === id)) return;
    const attempt = ++request;
    const reuseSource = get().selected === id && source && !audio.error;
    if (!reuseSource) {
      releaseSource();
      set({ selected: id, elapsed: 0, duration: 0, playing: false });
    }
    set({ loading: true });
    try {
      if (!reuseSource) {
        const url = desktop ? `${MUSIC_SCHEME}://library/${id}` : await webTrackUrl(id);
        if (attempt !== request) {
          if (url.startsWith('blob:')) URL.revokeObjectURL(url);
          return;
        }
        source = url;
        audio.src = source;
      }
      if (audio.ended) audio.currentTime = 0;
      await audio.play();
      if (attempt === request) set({ loading: false, playing: !audio.paused });
    } catch {
      playbackError(attempt);
    }
  },
  step(offset) {
    const { tracks, selected, playTrack } = get();
    if (!tracks.length) return;
    const index = tracks.findIndex((track) => track.id === selected);
    const next = index < 0 ? 0 : (index + offset + tracks.length) % tracks.length;
    playTrack(tracks[next].id);
  },
  seek(time) {
    if (Number.isFinite(audio.duration)) {
      audio.currentTime = Math.max(0, Math.min(time, audio.duration));
      set({ elapsed: audio.currentTime });
    }
  },
  setVolume(volume) {
    audio.volume = volume;
    set({ volume });
    void library.setVolume(volume).catch(() => notify('Не удалось сохранить громкость'));
  },
}));

function updateTime() {
  useMusic.setState({
    duration: Number.isFinite(audio.duration) ? audio.duration : 0,
    elapsed: audio.currentTime,
  });
}

const events = {
  timeupdate: updateTime,
  durationchange: updateTime,
  playing: () => {
    if (!audio.paused) useMusic.setState({ playing: true, loading: false });
  },
  error: () => {
    if (source && audio.error) playbackError(request);
  },
  pause: () => {
    if (audio.paused) useMusic.setState({ playing: false });
  },
  ended: () => {
    if (audio.ended) useMusic.getState().step(1);
  },
};

export function initializeMusic() {
  let disposed = false;
  for (const [event, listener] of Object.entries(events)) audio.addEventListener(event, listener);
  void library
    .load()
    .then(({ tracks, volume }) => {
      if (disposed) return;
      audio.volume = volume;
      useMusic.setState({ tracks, volume, selected: tracks[0]?.id ?? null });
    })
    .catch(() => {
      if (!disposed) notify('Не удалось открыть список музыки');
    });

  return () => {
    disposed = true;
    request++;
    for (const [event, listener] of Object.entries(events))
      audio.removeEventListener(event, listener);
    releaseSource();
  };
}
