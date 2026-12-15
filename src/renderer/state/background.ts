import { findBackground, type BackgroundPreset } from '../../shared/backgrounds';
import { useApp } from './store';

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
