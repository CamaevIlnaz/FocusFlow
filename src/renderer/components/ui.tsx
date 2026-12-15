import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from 'react';
import { GlassButton, type GlassButtonProps } from '@/components/liquid-glass';
import { GlassInput } from '@/components/liquid-glass/glass-input';
import { Checkbox, type CheckboxProps } from '@/components/liquid-glass/controls/Checkbox';
import { GlassCounter } from '@/components/liquid-glass/glass-counter';

const TWO = { minimumIntegerDigits: 2, useGrouping: false };

/**
 * Minutes and seconds on the kit's rolling drums (GlassCounter): each digit that changes turns
 * down to its new value, the way a countdown goes. Seconds are rounded up, as in formatTime.
 * Decorative: the element around it carries the readable time.
 */
export function Countdown({ ms, className = '' }: { ms: number; className?: string }) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return (
    <span aria-hidden className={`inline-flex items-center tabular-nums ${className}`}>
      <GlassCounter value={Math.floor(seconds / 60)} follow format={TWO} />
      {/* The colon keeps the same gap as two digits (its own side bearings are wide). */}
      <span className="-mr-[0.035em] -ml-[0.042em] pb-[0.08em]">:</span>
      <GlassCounter value={seconds % 60} follow format={TWO} />
    </span>
  );
}

/** A plain panel: layout belongs to plain elements, glass belongs to the controls on them. */
export function Panel({
  className = '',
  children,
  ...rest
}: HTMLAttributes<HTMLElement> & { children: ReactNode }) {
  return (
    <section className={`panel relative rounded-[28px] ${className}`} {...rest}>
      {children}
    </section>
  );
}

const ICON_ONLY = { sm: 'w-8 !px-0', md: 'w-10 !px-0', lg: 'w-12 !px-0', xl: 'w-16 !px-0' };

/** An icon alone on a glass button: square, named for screen readers and the tooltip. */
export function IconGlassButton({
  label,
  children,
  size = 'md',
  className = '',
  ...rest
}: Omit<GlassButtonProps, 'icon' | 'children'> & { label: string; children: ReactNode }) {
  return (
    <GlassButton
      aria-label={label}
      title={label}
      size={size}
      className={`${ICON_ONLY[size]} ${className}`}
      {...rest}
    >
      {children}
    </GlassButton>
  );
}

/**
 * The kit's Checkbox and Switch take no aria-label: a control without a visible label is named
 * here, on the element that carries its role, once it has mounted.
 */
export function Named({ name, children }: { name: string; children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const control = ref.current?.querySelector('[role="checkbox"], [role="switch"], button');
    control?.setAttribute('aria-label', name);
    control?.setAttribute('title', name);
  }, [name]);
  return (
    <span ref={ref} className="inline-flex">
      {children}
    </span>
  );
}

export function NamedCheckbox({ name, ...props }: CheckboxProps & { name: string }) {
  return (
    <Named name={name}>
      <Checkbox label="" {...props} />
    </Named>
  );
}

/** A label on the leading edge, its control on the trailing one. */
export function Row({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-4 border-b border-white/[0.06] py-2 last:border-b-0">
      <div className="min-w-0">
        <div className="text-body-sm font-medium text-white/90">{title}</div>
        {hint && <div className="mt-0.5 text-caption text-white/45">{hint}</div>}
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  );
}

/** A number in a glass field, saved on blur or Enter and kept within its range. */
export function NumberField({
  label,
  value,
  min,
  max,
  unit = 'мин',
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  unit?: string;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  function commit() {
    const parsed = Number(draft);
    const safe =
      draft.trim() && Number.isFinite(parsed)
        ? Math.min(max, Math.max(min, Math.round(parsed)))
        : value;
    setDraft(String(safe));
    if (safe !== value) onChange(safe);
  }
  return (
    <GlassInput
      aria-label={label}
      type="number"
      min={min}
      max={max}
      inputMode="numeric"
      size="sm"
      clearable={false}
      className="!w-28"
      inputClassName="text-right tabular-nums"
      end={unit ? <span className="pr-1 text-caption text-current/55">{unit}</span> : undefined}
      value={draft}
      onValueChange={(next: string) => setDraft(next)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
    />
  );
}
