import Store from 'electron-store';
import { randomUUID } from 'node:crypto';
import { constants, createReadStream, statSync } from 'node:fs';
import { copyFile, mkdir, rm, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { Readable } from 'node:stream';
import {
  DEFAULT_MUSIC_VOLUME,
  isMusicVolume,
  isTrackId,
  MUSIC_TYPES,
  musicExtension,
  type MusicLibrary,
  type MusicTrack,
} from '../../shared/music';

function parseRange(header: string, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  return start <= end ? { start, end } : null;
}

export function openMusicLibrary(directory: string) {
  const store = new Store<MusicLibrary>({
    cwd: directory,
    name: 'music-library',
    defaults: { tracks: [], volume: DEFAULT_MUSIC_VOLUME },
    clearInvalidConfig: true,
  });
  const musicDirectory = join(directory, 'music');
  const pathFor = (track: MusicTrack) => join(musicDirectory, `${track.id}.${track.extension}`);

  function tracks(): MusicTrack[] {
    const saved = store.get('tracks');
    return Array.isArray(saved)
      ? saved.filter(
          (track) =>
            track &&
            isTrackId(track.id) &&
            typeof track.name === 'string' &&
            track.extension === musicExtension(track.name) &&
            Object.hasOwn(MUSIC_TYPES, track.extension),
        )
      : [];
  }

  return {
    load(): MusicLibrary {
      const volume = store.get('volume');
      return {
        tracks: tracks().filter((track) =>
          statSync(pathFor(track), { throwIfNoEntry: false })?.isFile(),
        ),
        volume: isMusicVolume(volume) ? volume : DEFAULT_MUSIC_VOLUME,
      };
    },
    async importTracks(paths: string[]) {
      const skipped: string[] = [];
      if (paths.length) await mkdir(musicDirectory, { recursive: true });
      for (const path of paths) {
        const name = basename(path);
        const extension = musicExtension(name);
        if (!extension) {
          skipped.push(name);
          continue;
        }
        const track = { id: randomUUID(), name, extension };
        const destination = pathFor(track);
        let copied = false;
        try {
          const file = await stat(path);
          if (!file.isFile() || !file.size) throw new Error('Empty or invalid audio file');
          await copyFile(path, destination, constants.COPYFILE_EXCL);
          copied = true;
          store.set('tracks', [...tracks(), track]);
        } catch {
          if (copied) await rm(destination, { force: true }).catch(() => {});
          skipped.push(name);
        }
      }
      return { tracks: this.load().tracks, skipped };
    },
    async removeTrack(id: unknown) {
      if (!isTrackId(id)) throw new Error('Некорректный трек');
      const track = tracks().find((item) => item.id === id);
      if (track) {
        await rm(pathFor(track), { force: true });
        store.set(
          'tracks',
          tracks().filter((item) => item.id !== id),
        );
      }
      return this.load().tracks;
    },
    setVolume(volume: unknown) {
      if (!isMusicVolume(volume)) throw new Error('Некорректная громкость');
      store.set('volume', volume);
    },
    async serve(request: Request) {
      if (request.method !== 'GET' && request.method !== 'HEAD')
        return new Response(null, { status: 405 });
      const url = new URL(request.url);
      const id = url.pathname.slice(1);
      if (url.host !== 'library' || !isTrackId(id)) return new Response(null, { status: 404 });
      const track = tracks().find((item) => item.id === id);
      if (!track) return new Response(null, { status: 404 });
      const path = pathFor(track);
      const file = await stat(path).catch(() => null);
      if (!file?.isFile() || !file.size) return new Response(null, { status: 404 });

      const rangeHeader = request.headers.get('range');
      const range = rangeHeader && parseRange(rangeHeader, file.size);
      const headers = new Headers({
        'Accept-Ranges': 'bytes',
        'Content-Type': MUSIC_TYPES[track.extension],
        'X-Content-Type-Options': 'nosniff',
      });
      if (rangeHeader && !range) {
        headers.set('Content-Range', `bytes */${file.size}`);
        return new Response(null, { status: 416, headers });
      }
      if (range) headers.set('Content-Range', `bytes ${range.start}-${range.end}/${file.size}`);
      headers.set('Content-Length', String(range ? range.end - range.start + 1 : file.size));
      const body =
        request.method === 'HEAD'
          ? null
          : (Readable.toWeb(createReadStream(path, range || undefined)) as ReadableStream<
              Uint8Array<ArrayBuffer>
            >);
      return new Response(body, { status: range ? 206 : 200, headers });
    },
  };
}
