"use client";

// Two-handle slider for a budget range (min and max per person), in shekels.
// Two native range inputs on one track: keyboard and screen readers work as usual.
// In RTL the low end is on the right, like the rest of the page.
import { formatShekels } from "@/lib/explain";

type Props = {
  min: number;
  max: number;
  onChange: (min: number, max: number) => void;
  /** Slider bounds and step, in shekels. */
  floor?: number;
  ceiling?: number;
  step?: number;
  error?: string;
  hint?: string;
};

export function BudgetSlider({ min, max, onChange, floor = 500, ceiling = 10_000, step = 100, error, hint }: Props) {
  // Keep values outside the usual bounds (e.g. a big budget saved before) reachable.
  const lo = Math.min(floor, min);
  const hi = Math.max(ceiling, max);
  const pct = (v: number) => ((v - lo) / (hi - lo)) * 100;
  // When the min handle is pushed to the top end, keep it on top so it can be grabbed back.
  const minOnTop = pct(min) > 90;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3 text-lg font-bold text-emerald-900" aria-hidden>
        <span>{formatShekels(min)}</span>
        <span className="text-sm font-normal text-stone-500">עד</span>
        <span>{formatShekels(max)}</span>
      </div>

      <div className="budget-slider relative h-12">
        <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full bg-stone-200" />
        <div
          className="absolute top-1/2 h-2 -translate-y-1/2 rounded-full bg-emerald-600"
          style={{ insetInlineStart: `${pct(min)}%`, insetInlineEnd: `${100 - pct(max)}%` }}
        />
        <input
          type="range"
          aria-label="תקציב מינימום לאדם"
          aria-valuetext={formatShekels(min)}
          min={lo}
          max={hi}
          step={step}
          value={min}
          onChange={(e) => onChange(Math.min(Number(e.target.value), max), max)}
          style={{ zIndex: minOnTop ? 3 : 2 }}
        />
        <input
          type="range"
          aria-label="תקציב מקסימום לאדם"
          aria-valuetext={formatShekels(max)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "budget-error" : hint ? "budget-hint" : undefined}
          min={lo}
          max={hi}
          step={step}
          value={max}
          onChange={(e) => onChange(min, Math.max(Number(e.target.value), min))}
          style={{ zIndex: minOnTop ? 2 : 3 }}
        />
      </div>

      <div className="flex justify-between text-xs text-stone-500" aria-hidden>
        <span>{formatShekels(lo)}</span>
        <span>{formatShekels(hi)}</span>
      </div>
      {hint && !error && <p id="budget-hint" className="text-sm text-stone-500">{hint}</p>}
      {error && <p id="budget-error" className="text-sm font-medium text-red-700">{error}</p>}
    </div>
  );
}
