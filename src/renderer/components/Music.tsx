import {
  ListMusic,
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useApp } from '../state/store';
import { useMusic } from '../state/music';
import { IconButton } from './Shared';
import styles from './Music.module.css';

function clock(seconds: number) {
  const total = Math.floor(seconds);
  const remainder = String(total % 60).padStart(2, '0');
  if (total < 3600) return `${Math.floor(total / 60)}:${remainder}`;
  return `${Math.floor(total / 3600)}:${String(Math.floor(total / 60) % 60).padStart(2, '0')}:${remainder}`;
}

export function MusicPlayer() {
  const {
    tracks,
    selected,
    volume,
    elapsed,
    duration,
    playing,
    loading,
    toggle,
    playTrack,
    step,
    seek,
    setVolume,
  } = useMusic();
  const navigate = useApp((state) => state.navigate);
  const [popup, setPopup] = useState<'playlist' | 'volume' | null>(null);
  const card = useRef<HTMLElement>(null);
  const listButton = useRef<HTMLButtonElement>(null);
  const volumeButton = useRef<HTMLButtonElement>(null);
  const track = tracks.find(({ id }) => id === selected);
  const pause = playing || loading;

  useEffect(() => {
    if (!popup) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !card.current?.contains(event.target)) setPopup(null);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setPopup(null);
      (popup === 'volume' ? volumeButton : listButton).current?.focus();
    }
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', escape);
    };
  }, [popup]);

  return (
    <section className={styles.card} ref={card} aria-labelledby="music-heading">
      <div className={styles.top}>
        <div className={styles.info}>
          <h2 id="music-heading">Фоновая музыка</h2>
          {track ? (
            <p title={track.name}>{track.name}</p>
          ) : (
            <button type="button" className={styles.addLink} onClick={() => navigate('settings')}>
              Добавить в настройках
            </button>
          )}
        </div>
        <div className={styles.buttons}>
          <IconButton label="Предыдущий трек" disabled={tracks.length < 2} onClick={() => step(-1)}>
            <SkipBack size={18} fill="currentColor" />
          </IconButton>
          <IconButton
            label={pause ? 'Приостановить музыку' : 'Воспроизвести музыку'}
            className={styles.play}
            disabled={!track}
            onClick={toggle}
          >
            {pause ? (
              <Pause size={21} fill="currentColor" />
            ) : (
              <Play size={21} fill="currentColor" />
            )}
          </IconButton>
          <IconButton label="Следующий трек" disabled={tracks.length < 2} onClick={() => step(1)}>
            <SkipForward size={18} fill="currentColor" />
          </IconButton>
          <IconButton
            label="Список треков"
            ref={listButton}
            aria-expanded={popup === 'playlist'}
            aria-controls={popup === 'playlist' ? 'music-playlist' : undefined}
            onClick={() => setPopup(popup === 'playlist' ? null : 'playlist')}
          >
            <ListMusic size={21} />
          </IconButton>
          <IconButton
            label="Громкость музыки"
            ref={volumeButton}
            aria-expanded={popup === 'volume'}
            aria-controls={popup === 'volume' ? 'music-volume' : undefined}
            onClick={() => setPopup(popup === 'volume' ? null : 'volume')}
          >
            {volume === 0 ? <VolumeX size={21} /> : <Volume2 size={21} />}
          </IconButton>
        </div>
      </div>
      <div className={styles.progress}>
        <input
          aria-label="Позиция воспроизведения"
          aria-valuetext={clock(elapsed)}
          type="range"
          min={0}
          max={duration || 1}
          step="any"
          value={Math.min(elapsed, duration)}
          disabled={!duration}
          onChange={(event) => seek(event.currentTarget.valueAsNumber)}
          style={{ '--progress': `${duration ? (elapsed / duration) * 100 : 0}%` } as CSSProperties}
        />
        <span aria-label="Время воспроизведения">
          {clock(elapsed)} / {duration ? clock(duration) : '–:––'}
        </span>
      </div>

      {popup === 'volume' && (
        <div className={`${styles.popup} ${styles.volume}`} id="music-volume">
          <label htmlFor="music-volume-control">Громкость</label>
          <output htmlFor="music-volume-control">{Math.round(volume * 100)}%</output>
          <input
            id="music-volume-control"
            aria-label="Уровень громкости музыки"
            type="range"
            min={0}
            max={100}
            value={Math.round(volume * 100)}
            onChange={(event) => setVolume(event.currentTarget.valueAsNumber / 100)}
            style={{ '--progress': `${volume * 100}%` } as CSSProperties}
          />
        </div>
      )}
      {popup === 'playlist' && (
        <div className={styles.popup} id="music-playlist" role="region" aria-label="Список треков">
          <h3>Список треков</h3>
          {tracks.length ? (
            <ul className={styles.playlist}>
              {tracks.map(({ id, name }) => (
                <li key={id}>
                  <button
                    type="button"
                    aria-current={id === selected ? 'true' : undefined}
                    onClick={() => {
                      playTrack(id);
                      setPopup(null);
                      listButton.current?.focus();
                    }}
                    title={name}
                  >
                    <Music2 size={16} />
                    <span>{name}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.empty}>Треков пока нет</p>
          )}
          <button type="button" className="text-button" onClick={() => navigate('settings')}>
            Управлять треками
          </button>
        </div>
      )}
    </section>
  );
}

export function MusicSettings({ className }: { className: string }) {
  const tracks = useMusic((state) => state.tracks);
  const busy = useMusic((state) => state.busy);
  const importTracks = useMusic((state) => state.importTracks);
  const removeTrack = useMusic((state) => state.removeTrack);

  return (
    <section className={className} aria-labelledby="music-settings-heading">
      <h2 id="music-settings-heading">
        <Music2 size={20} />
        Фоновая музыка
      </h2>
      <button
        type="button"
        className="accent-button"
        disabled={busy}
        onClick={() => void importTracks()}
      >
        <Upload size={15} />
        Загрузить треки
      </button>
      <p className={styles.empty}>MP3, WAV, OGG, OPUS, FLAC, M4A</p>
      {tracks.length > 0 && (
        <ul className={styles.library} aria-label="Загруженные треки">
          {tracks.map(({ id, name }) => (
            <li key={id}>
              <span title={name}>{name}</span>
              <IconButton
                label={`Удалить трек ${name}`}
                disabled={busy}
                onClick={() => void removeTrack(id)}
              >
                <Trash2 size={16} />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
