"use client";

import { useState, type FormEvent } from "react";
import { db } from "@/lib/supabase";
import {
  checkConstraints,
  constraintsValid,
  formatDate,
  formatShekels,
  hasErrors,
  MAX_WINDOWS,
  todayIso,
  type ConstraintErrors,
  type DateWindow,
} from "@/lib/validate";
import { Button, FormError } from "@/components/ui";
import { BudgetSlider } from "@/components/BudgetSlider";
import { DateRangeField } from "@/components/DateRangeField";

type Props = {
  tripId: string;
  initial: { windows: DateWindow[]; budgetMin: number | null; budgetMax: number | null };
  onSaved: () => void;
  onCancel?: () => void;
};

// Where the slider starts for someone who hasn't set a budget yet.
const DEFAULT_MIN = 1500;
const DEFAULT_MAX = 3000;

// Each window gets a stable key, so deleting one doesn't mix up the others' inputs.
type KeyedWindow = DateWindow & { key: number };
let nextKey = 1;
const keyed = (w: DateWindow): KeyedWindow => ({ ...w, key: nextKey++ });

const STEPS = ["מתי את/ה יכול/ה לטוס?", "כמה את/ה מוכנ/ה להוציא?", "הכל נכון?"] as const;

/**
 * The member's constraints for this trip: one or more date windows, and a budget range per person.
 * In 3 steps (dates, budget, summary). Each step checks only its own fields; saving is
 * one call with everything, as before.
 */
export function ConstraintsForm({ tripId, initial, onSaved, onCancel }: Props) {
  const [windows, setWindows] = useState<KeyedWindow[]>(() =>
    (initial.windows.length > 0 ? initial.windows : [{ start: "", end: "" }]).map(keyed),
  );
  const [budgetMin, setBudgetMin] = useState(initial.budgetMin ?? DEFAULT_MIN);
  const [budgetMax, setBudgetMax] = useState(initial.budgetMax ?? DEFAULT_MAX);
  const [errors, setErrors] = useState<ConstraintErrors>({ windows: [] });
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(1);
  const today = todayIso();

  function updateWindow(index: number, value: DateWindow) {
    setWindows((list) => list.map((w, i) => (i === index ? { ...w, ...value } : w)));
    setErrors((er) => ({ ...er, windows: er.windows.map((we, i) => (i === index ? {} : we)) }));
  }

  function addWindow() {
    setWindows((list) => [...list, keyed({ start: "", end: "" })]);
    setErrors((er) => ({ ...er, windowsList: undefined }));
  }

  function removeWindow(index: number) {
    setWindows((list) => list.filter((_, i) => i !== index));
    setErrors((er) => ({ ...er, windows: er.windows.filter((_, i) => i !== index) }));
  }

  const check = () => checkConstraints({ windows, budgetMin: String(budgetMin), budgetMax: String(budgetMax) });

  /** Next step, if this step's fields are fine. */
  function next() {
    const found = check();
    const ok =
      step === 1 ? !found.windowsList && found.windows.every((w) => !hasErrors(w)) : !found.budgetMin && !found.budgetMax;
    setErrors(step === 1 ? { windows: found.windows, windowsList: found.windowsList } : { windows: [], budgetMin: found.budgetMin, budgetMax: found.budgetMax });
    if (ok) setStep((s) => s + 1);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    if (step < STEPS.length) {
      next();
      return;
    }
    const found = check();
    setErrors(found);
    if (!constraintsValid(found)) {
      // Back to the step with the problem.
      setStep(found.windowsList || found.windows.some((w) => hasErrors(w)) ? 1 : 2);
      return;
    }

    setBusy(true);
    const { error } = await db().rpc("save_my_constraints", {
      p_trip_id: tripId,
      p_windows: windows.map(({ start, end }) => ({ start, end })),
      p_budget_min: budgetMin,
      p_budget_max: budgetMax,
    });
    setBusy(false);
    if (error) {
      setFormError("לא הצלחנו לשמור. נסו שוב.");
      return;
    }
    onSaved();
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      <div>
        <p className="mb-2 text-sm font-semibold text-indigo-700" aria-live="polite">
          שלב {step} מתוך {STEPS.length}
        </p>
        <div className="grid grid-cols-3 gap-1.5" aria-hidden>
          {STEPS.map((_, i) => (
            <span key={i} className={`h-2 rounded-full transition ${i < step ? "bg-indigo-600" : "bg-slate-200"}`} />
          ))}
        </div>
      </div>

      {step === 1 && (
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-lg font-bold text-slate-900">{STEPS[0]}</legend>
        <p className="-mt-1 text-sm text-slate-600">
          אפשר להוסיף כמה חלונות. חבילה מתאימה לך אם כל הטיול נמצא בתוך אחד מהם.
        </p>
        {windows.map((w, i) => (
          <div key={w.key} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-2 sm:p-4">
            <div className="mb-1 flex items-center justify-end">
              {windows.length > 1 && (
                <button type="button" onClick={() => removeWindow(i)}
                  className="min-h-10 px-2 text-sm text-red-700 hover:underline"
                  aria-label={`מחיקת חלון ${i + 1}`}>
                  מחיקה
                </button>
              )}
            </div>
            <DateRangeField
              id={`window-${w.key}`}
              label={`חלון ${i + 1}`}
              value={w}
              onChange={(v) => updateWindow(i, v)}
              minDate={today}
              errors={errors.windows[i]}
            />
          </div>
        ))}
        {errors.windowsList && <p className="text-sm font-medium text-red-700">{errors.windowsList}</p>}
        {windows.length < MAX_WINDOWS && (
          <button type="button" onClick={addWindow}
            className="min-h-12 self-start rounded-full border border-dashed border-indigo-400 px-5 font-semibold text-indigo-700 hover:bg-indigo-50">
            + הוספת תאריכים נוספים
          </button>
        )}
      </fieldset>
      )}

      {step === 2 && (
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-lg font-bold text-slate-900">{STEPS[1]}</legend>
        <p className="-mt-1 text-sm text-slate-600">תקציב לאדם, לכל הטיול (טיסה ומלון)</p>
        <BudgetSlider
          min={budgetMin}
          max={budgetMax}
          onChange={(lo, hi) => {
            setBudgetMin(lo);
            setBudgetMax(hi);
            setErrors((er) => ({ ...er, budgetMin: undefined, budgetMax: undefined }));
          }}
          error={errors.budgetMin ?? errors.budgetMax}
          hint="חבילה יקרה מהמקסימום לא תוצע לך. המינימום רק עוזר לסדר את ההצעות."
        />
      </fieldset>
      )}

      {step === 3 && (
        <div className="flex flex-col gap-4">
          <h3 className="text-lg font-bold text-slate-900">{STEPS[2]}</h3>
          <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
            <p className="mb-1 text-sm font-semibold text-slate-600">מתי</p>
            <ul className="text-slate-900">
              {windows.map((w) => (
                <li key={w.key}>
                  {formatDate(w.start)} עד {formatDate(w.end)}
                </li>
              ))}
            </ul>
            <button type="button" onClick={() => setStep(1)} className="mt-1 min-h-10 text-sm font-semibold text-indigo-700 hover:underline">
              שינוי
            </button>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
            <p className="mb-1 text-sm font-semibold text-slate-600">תקציב לאדם</p>
            <p className="text-slate-900">
              {formatShekels(budgetMin)} עד {formatShekels(budgetMax)}
            </p>
            <button type="button" onClick={() => setStep(2)} className="mt-1 min-h-10 text-sm font-semibold text-indigo-700 hover:underline">
              שינוי
            </button>
          </div>
        </div>
      )}

      <FormError>{formError}</FormError>
      <div className="flex flex-col gap-2 sm:flex-row">
        {step < STEPS.length ? (
          <Button type="submit">הבא</Button>
        ) : (
          <Button type="submit" variant="success" disabled={busy}>{busy ? "שומרים…" : "✓ שמירה"}</Button>
        )}
        {step > 1 && (
          <Button type="button" variant="secondary" onClick={() => setStep((s) => s - 1)}>
            חזרה
          </Button>
        )}
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel}>
            ביטול
          </Button>
        )}
      </div>
    </form>
  );
}
