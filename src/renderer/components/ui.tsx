import { CalendarDays, Clock3 } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import { GlassButton, type GlassButtonProps } from '@/components/liquid-glass';
import { GlassInput } from '@/components/liquid-glass/glass-input';
import { Checkbox, type CheckboxProps } from '@/components/liquid-glass/controls/Checkbox';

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
        <div className="text-[14px] font-medium text-white/90">{title}</div>
        {hint && <div className="mt-0.5 text-[12px] text-white/45">{hint}</div>}
      </div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </div>
  );
}

/**
 * A date or time in a glass field. Clicking anywhere on it opens the system picker (the native
 * icon is hidden: it was an extra, unstyled tab stop); the keyboard edits the segments as usual,
 * and Alt+↓ opens the picker.
 */
export function DateTimeField({
  type,
  value,
  onChange,
  className = '',
  ...rest
}: Omit<ComponentProps<typeof GlassInput>, 'type' | 'value' | 'onValueChange' | 'onChange'> & {
  type: 'date' | 'time';
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <GlassInput
      type={type}
      clearable={false}
      className={className}
      inputClassName="datetime-field tabular-nums"
      end={type === 'date' ? <CalendarDays /> : <Clock3 />}
      value={value}
      onValueChange={(next: string) => onChange(next)}
      onClick={(event) => {
        try {
          event.currentTarget.showPicker();
        } catch {
          // Not allowed here (no user gesture): typing still works.
        }
      }}
      {...rest}
    />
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
      end={unit ? <span className="pr-1 text-[12px] text-current/55">{unit}</span> : undefined}
      value={draft}
      onValueChange={(next: string) => setDraft(next)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
    />
  );
}
