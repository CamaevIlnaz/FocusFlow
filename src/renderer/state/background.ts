import { useEffect, useState } from 'react';
import { findBackground, type BackgroundPreset } from '../../shared/backgrounds';
import { useApp } from './store';

/** The panels' width, and the narrowest the two-column dashboard still reads well at. */
const CONTENT = 1120;
const MIN_CONTENT = 780;
const GAP = 12;

function useViewport() {
  const [size, setSize] = useState(() => ({ width: innerWidth, height: innerHeight }));
  useEffect(() => {
    const update = () => setSize({ width: innerWidth, height: innerHeight });
    addEventListener('resize', update);
    return () => removeEventListener('resize', update);
  }, []);
  return size;
}

/**
 * Where the panels start when the picture has things in front of them (`scene`): the picture
 * covers the window (object-fit: cover), so its `left` maps to a pixel offset. On a large
 * screen the panels stay centred unless that would hide the cut-out; when the window is too
 * narrow for both, the scene is off and the panels fill the window as usual.
 */
export function useScene(): { front: string; left: number } | null {
  const background = useBackground();
  const animations = useApp((s) => s.data.settings.appearance.animations);
  const { width, height } = useViewport();
  const scene = background.scene;
  // A moving video has no still to cut from (and a still poster under a video would not line up).
  if (!scene || (background.kind === 'video' && animations)) return null;
  const scale = Math.max(width / scene.width, height / scene.height);
  const offset = (width - scene.width * scale) / 2;
  const left = Math.max(GAP, offset + scene.left * scene.width * scale, (width - CONTENT) / 2);
  if (width - left - GAP < MIN_CONTENT) return null;
  return { front: scene.front, left: Math.round(left) };
}

export const FALLBACK_BACKGROUND = findBackground('cozy')!;

/** The chosen background: its preset, or the uploaded image as a preset of its own. */
export function useBackground(): BackgroundPreset {
  const appearance = useApp((s) => s.data.settings.appearance);
  if (appearance.background === 'custom' && appearance.customBackground)
    return {
      id: 'custom',
      kind: 'image',
      title: 'Своё изображение',
      source: 'local',
      src: appearance.customBackground,
      poster: appearance.customBackground,
    };
  return findBackground(appearance.background) ?? FALLBACK_BACKGROUND;
}
