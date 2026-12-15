import * as Slider from '@radix-ui/react-slider';

export type PlanetLabSliderAccent = 'sky' | 'amber' | 'rose' | 'orange' | 'emerald';

interface PlanetLabSliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue?: number;
  onChange: (nextValue: number) => void;
  ariaLabel: string;
  accent?: PlanetLabSliderAccent;
  testId?: string;
  marks?: ReadonlyArray<{ label: string; value: number }>;
}

const ACCENT_STYLES: Record<
  PlanetLabSliderAccent,
  { range: string; thumb: string; ring: string }
> = {
  sky: {
    range: 'bg-sky-500 dark:bg-sky-400',
    thumb: 'border-sky-500 dark:border-sky-400',
    ring: 'focus-visible:ring-sky-500/40',
  },
  amber: {
    range: 'bg-amber-500 dark:bg-amber-400',
    thumb: 'border-amber-500 dark:border-amber-400',
    ring: 'focus-visible:ring-amber-500/40',
  },
  rose: {
    range: 'bg-rose-500 dark:bg-rose-400',
    thumb: 'border-rose-500 dark:border-rose-400',
    ring: 'focus-visible:ring-rose-500/40',
  },
  orange: {
    range: 'bg-orange-500 dark:bg-orange-400',
    thumb: 'border-orange-500 dark:border-orange-400',
    ring: 'focus-visible:ring-orange-500/40',
  },
  emerald: {
    range: 'bg-emerald-500 dark:bg-emerald-400',
    thumb: 'border-emerald-500 dark:border-emerald-400',
    ring: 'focus-visible:ring-emerald-500/40',
  },
};

/**
 * Tactile, accessible precision slider built on @radix-ui/react-slider.
 * Sized with a generous touch target for mobile thumbs while staying crisp on desktop.
 */
export function PlanetLabSlider({
  value,
  min,
  max,
  step = 1,
  defaultValue,
  onChange,
  ariaLabel,
  accent = 'sky',
  testId,
  marks,
}: PlanetLabSliderProps) {
  const palette = ACCENT_STYLES[accent];
  const clampedValue = Math.max(min, Math.min(max, value));

  return (
    <div className="w-full">
      <Slider.Root
        value={[clampedValue]}
        min={min}
        max={max}
        step={step}
        onValueChange={(vals) => {
          if (typeof vals[0] === 'number' && Number.isFinite(vals[0])) {
            onChange(vals[0]);
          }
        }}
        data-testid={testId}
        className="relative flex h-9 w-full touch-none select-none items-center sm:h-7"
      >
        <Slider.Track className="relative h-2 w-full grow overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800 sm:h-1.5">
          <Slider.Range className={`absolute h-full rounded-full ${palette.range}`} />
        </Slider.Track>
        <Slider.Thumb
          aria-label={ariaLabel}
          onDoubleClick={() => {
            if (typeof defaultValue === 'number') {
              onChange(defaultValue);
            }
          }}
          title={
            typeof defaultValue === 'number'
              ? `${ariaLabel} (double-click to reset)`
              : ariaLabel
          }
          className={`block h-5 w-5 cursor-grab rounded-full border-2 bg-white shadow-md transition-transform hover:scale-110 active:cursor-grabbing active:scale-110 focus:outline-none focus-visible:ring-4 sm:h-4 sm:w-4 dark:bg-slate-950 ${palette.thumb} ${palette.ring}`}
        />
      </Slider.Root>

      {marks && marks.length > 0 && (
        <div className="mt-0.5 flex items-center justify-between text-[10px] font-medium tabular-nums text-slate-400 dark:text-slate-500">
          {marks.map((mark) => (
            <button
              key={`${mark.label}-${mark.value}`}
              type="button"
              onClick={() => onChange(mark.value)}
              className="transition-colors hover:text-slate-700 dark:hover:text-slate-200"
            >
              {mark.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
