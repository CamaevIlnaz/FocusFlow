import { useEffect, useRef, useState } from 'react';
import { useApp } from '../state/store';
import { FALLBACK_BACKGROUND as FALLBACK, useBackground } from '../state/background';

/**
 * The photo or the looping video behind everything. Remote media is loaded with CORS so the
 * glass can read it; if it cannot load (offline), the bundled background takes its place.
 */
export function Backdrop() {
  const chosen = useBackground();
  const animations = useApp((s) => s.data.settings.appearance.animations);
  const notify = useApp((s) => s.notify);
  const [failed, setFailed] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const background = failed === chosen.id ? FALLBACK : chosen;
  const remote = background.source !== 'local';
  const moving = background.kind === 'video' && animations;

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    const sync = () => {
      if (document.hidden) element.pause();
      else void element.play().catch(() => {});
    };
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [moving, background.id]);

  const onError = () => {
    if (background.source === 'local' && background.id !== 'custom') return;
    setFailed(background.id);
    notify('Фон недоступен без интернета — показываем встроенный');
  };

  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#0d0e10]">
      {moving ? (
        <video
          key={background.id}
          ref={video}
          className="drop-rise size-full object-cover"
          src={background.src}
          poster={background.poster}
          crossOrigin="anonymous"
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          onError={onError}
        />
      ) : (
        <img
          key={background.id}
          className="drop-rise size-full object-cover"
          src={background.kind === 'video' ? background.poster : background.src}
          crossOrigin={remote ? 'anonymous' : undefined}
          alt=""
          draggable={false}
          onError={onError}
        />
      )}
      <Shade />
    </div>
  );
}

/** Dimming and a soft vignette keep the panels readable over any picture. */
function Shade() {
  return (
    <>
      <div className="absolute inset-0 bg-black" style={{ opacity: 'var(--bg-dimming)' }} />
      <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_50%_10%,transparent_40%,rgb(0_0_0/0.45))]" />
    </>
  );
}

/**
 * The part of the picture that stands in front of the panels (the cat and the mug): the same
 * picture cut out, laid exactly over it, with the same shade so the two read as one photo.
 * It never takes the pointer, so whatever it overlaps stays clickable.
 */
export function SceneFront({ src }: { src: string }) {
  const mask = { maskImage: `url("${src}")`, maskSize: 'cover', maskPosition: 'center' };
  return (
    <div
      aria-hidden
      data-scene-front
      className="pointer-events-none fixed inset-0 z-[5] overflow-hidden"
    >
      <img className="drop-rise size-full object-cover" src={src} alt="" draggable={false} />
      <div className="drop-rise absolute inset-0" style={mask}>
        <Shade />
      </div>
    </div>
  );
}
