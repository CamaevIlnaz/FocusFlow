import {
  DEFAULT_MUSIC_VOLUME,
  isMusicVolume,
  MUSIC_TYPES,
  musicExtension,
  type MusicBridge,
  type MusicTrack,
} from '../../shared/music';

const volumeKey = 'focusflow:music-volume';
let database: Promise<IDBDatabase> | undefined;

function openDatabase() {
  return (database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('focusflow-music', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('tracks', { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }));
}

async function requestTrack<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
) {
  const db = await openDatabase();
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction('tracks', mode);
    const request = operation(transaction.objectStore('tracks'));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
    transaction.onerror = () => reject(transaction.error);
  });
}

interface WebTrack extends MusicTrack {
  data: Blob;
  addedAt: number;
}

async function listTracks(): Promise<MusicTrack[]> {
  const tracks: WebTrack[] = await requestTrack('readonly', (store) => store.getAll());
  return tracks
    .sort((a, b) => a.addedAt - b.addedAt)
    .map(({ id, name, extension }) => ({ id, name, extension }));
}

function selectFiles() {
  return new Promise<File[]>((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = Object.keys(MUSIC_TYPES)
      .map((suffix) => `.${suffix}`)
      .join(',');
    input.oncancel = () => resolve([]);
    input.onchange = () => resolve(Array.from(input.files ?? []));
    input.click();
  });
}

export const webMusic: MusicBridge = {
  async load() {
    const saved = localStorage.getItem(volumeKey);
    const volume = saved === null ? DEFAULT_MUSIC_VOLUME : Number(saved);
    return {
      tracks: await listTracks(),
      volume: isMusicVolume(volume) ? volume : DEFAULT_MUSIC_VOLUME,
    };
  },
  async importTracks() {
    const files = await selectFiles();
    const skipped: string[] = [];
    for (const file of files) {
      const extension = musicExtension(file.name);
      if (!file.size || !extension) {
        skipped.push(file.name);
        continue;
      }
      const track: WebTrack = {
        id: crypto.randomUUID(),
        name: file.name,
        extension,
        data: file.slice(0, file.size, MUSIC_TYPES[extension]),
        addedAt: performance.timeOrigin + performance.now(),
      };
      try {
        await requestTrack('readwrite', (store) => store.add(track));
      } catch {
        skipped.push(file.name);
      }
    }
    return { tracks: await listTracks(), skipped };
  },
  async removeTrack(id) {
    await requestTrack('readwrite', (store) => store.delete(id));
    return listTracks();
  },
  async setVolume(volume) {
    localStorage.setItem(volumeKey, String(volume));
  },
};

export async function webTrackUrl(id: string) {
  const track: WebTrack | undefined = await requestTrack('readonly', (store) => store.get(id));
  if (!track) throw new Error('Трек не найден');
  return URL.createObjectURL(track.data);
}
