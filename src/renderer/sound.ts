export function playSound(kind: 'focus' | 'water', volume: number) {
  const audio = new Audio(`./assets/${kind}.wav`);
  audio.volume = Math.min(1, Math.max(0, volume));
  void audio.play().catch(() => {
    // Audio can be blocked by a web preview before its first user gesture.
  });
}
