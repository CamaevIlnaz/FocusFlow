export const MUSIC_SCHEME = 'focusflow-music';
export const MUSIC_TYPES = {
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  opus: 'audio/ogg',
  flac: 'audio/flac',
  m4a: 'audio/mp4',
};
export type MusicExtension = keyof typeof MUSIC_TYPES;
export const DEFAULT_MUSIC_VOLUME = 0.35;

export interface MusicTrack {
  id: string;
  name: string;
  extension: MusicExtension;
}

export interface MusicLibrary {
  tracks: MusicTrack[];
  volume: number;
}

export interface MusicBridge {
  load: () => Promise<MusicLibrary>;
  importTracks: () => Promise<{ tracks: MusicTrack[]; skipped: string[] }>;
  removeTrack: (id: string) => Promise<MusicTrack[]>;
  setVolume: (volume: number) => Promise<void>;
}

export function musicExtension(name: string): MusicExtension | undefined {
  const extension = name.split('.').pop()?.toLowerCase();
  if (extension && name.includes('.') && Object.hasOwn(MUSIC_TYPES, extension)) {
    return extension as MusicExtension;
  }
}

export function isTrackId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
}

export function isMusicVolume(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
}
