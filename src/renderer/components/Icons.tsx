export function Tomato({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      width="62"
      height="62"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M31 20c-5-7-17-4-22 5-6 10-3 25 6 31 8 5 25 5 33-1 10-8 12-21 6-30-5-8-16-11-23-5Z"
        stroke="currentColor"
        strokeWidth="2.5"
      />
      <path
        d="m31 21-10-4 9-2-2-8 7 6 6-5-1 8 9 2-12 5-7 4 1-6Z"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M16 28c-3 3-4 7-3 11m32 12 3-3"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function WaterGlass() {
  return (
    <img
      className="water-glass"
      src="./assets/water-glass.png"
      alt="Стакан прохладной воды"
      draggable={false}
    />
  );
}
