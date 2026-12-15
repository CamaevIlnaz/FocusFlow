/**
 * Backgrounds the app can show behind its panels. Two are bundled (they work offline); the
 * rest are free-licence photos from Pexels and looping videos from Mixkit, streamed from their
 * CDNs. Both CDNs answer with `Access-Control-Allow-Origin: *`, so the glass can read their
 * pixels (`crossOrigin="anonymous"`) and bend them like the rest of the page.
 */
export type BackgroundKind = 'image' | 'video';
export type BackgroundSource = 'local' | 'Pexels' | 'Mixkit';

export interface BackgroundPreset {
  id: string;
  kind: BackgroundKind;
  title: string;
  source: BackgroundSource;
  /** Full-size image or video. */
  src: string;
  /** Small still for the gallery, and the video's poster while it loads. */
  poster: string;
  /** Page of the work on its source site, for credit. */
  page?: string;
  /**
   * Things in the picture that stand in front of the app: a cut-out of the same picture
   * (transparent elsewhere, same size), drawn over the panels. `left` is where, across the
   * picture (0…1), the panels may begin, so the cut-out overlaps their edge and nothing else.
   */
  scene?: { front: string; width: number; height: number; left: number };
}

const pexels = (id: number, title: string, slug: string): BackgroundPreset => ({
  id: `pexels-${id}`,
  kind: 'image',
  title,
  source: 'Pexels',
  src: `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=1920`,
  poster: `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=480`,
  page: `https://www.pexels.com/photo/${slug}-${id}/`,
});

const mixkit = (id: number, title: string): BackgroundPreset => ({
  id: `mixkit-${id}`,
  kind: 'video',
  title,
  source: 'Mixkit',
  src: `https://assets.mixkit.co/videos/${id}/${id}-720.mp4`,
  poster: `https://assets.mixkit.co/videos/${id}/${id}-thumb-720-0.jpg`,
  page: `https://mixkit.co/free-stock-video/${id}/`,
});

export const BACKGROUNDS: readonly BackgroundPreset[] = [
  {
    id: 'cozy',
    kind: 'image',
    title: 'Уютный вечер',
    source: 'local',
    src: './assets/cozy-desk.png',
    poster: './assets/cozy-desk.png',
    // The sleeping cat and the Stark mug sit in front of the panels, the panels begin at the mug.
    scene: { front: './assets/cozy-desk-front.png', width: 1536, height: 1024, left: 0.235 },
  },
  {
    id: 'forest',
    kind: 'image',
    title: 'Тишина леса',
    source: 'local',
    src: './assets/forest.png',
    poster: './assets/forest.png',
  },
  pexels(18541715, 'Утренний градиент', 'vibrant-blue-and-pink-gradient-background'),
  pexels(18541716, 'Аура', 'vibrant-gradient-colorful-abstract-background'),
  pexels(7130870, 'Пастель', 'photo-of-gradient-colors'),
  pexels(29609552, 'Озеро на рассвете', 'serene-mountain-lake-reflection-at-dawn'),
  pexels(31050193, 'Горное озеро', 'tranquil-mountain-lake-reflection-under-blue-sky'),
  pexels(28614832, 'Туманный лес', 'misty-pine-forest-landscape-in-early-morning-fog'),
  pexels(31009531, 'Дождь на стекле', 'raindrops-on-window-with-city-lights-bokeh'),
  pexels(39048083, 'Розовые облака', 'serene-evening-sky-with-soft-pink-clouds'),
  pexels(1166209, 'Лавандовое поле', 'photo-lavender-flower-field-under-pink-sky'),
  pexels(8278194, 'Бирюзовое море', 'turquoise-sea-surface'),
  pexels(31415640, 'Дюны', 'serene-desert-dunes-at-sunset'),
  pexels(15640624, 'Зимний лес', 'photo-of-a-snowy-winter-forest'),
  pexels(5621256, 'Млечный путь', 'milky-way-over-mountain-landscape'),
  pexels(35213045, 'Осенний Киото', 'scenic-japanese-maple-trees-in-kyoto-during-fall'),
  mixkit(4038, 'Северное сияние'),
  mixkit(30, 'Огни в расфокусе'),
  mixkit(26108, 'Облака'),
  mixkit(2846, 'Дождь за окном'),
  mixkit(48004, 'Дождь на воде'),
  mixkit(22728, 'Дождевой лес'),
  mixkit(44373, 'Закат над морем'),
  mixkit(35040, 'Снегопад'),
  mixkit(4148, 'Звёздная ночь'),
  mixkit(2707, 'Камин'),
];

export const BACKGROUND_IDS: ReadonlySet<string> = new Set(BACKGROUNDS.map((b) => b.id));

export function findBackground(id: string): BackgroundPreset | undefined {
  return BACKGROUNDS.find((b) => b.id === id);
}
