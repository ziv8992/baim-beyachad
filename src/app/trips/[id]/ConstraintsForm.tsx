"use client";

import { useState, type FormEvent } from "react";
import { db } from "@/lib/supabase";
import { checkConstraints, constraintsValid, MAX_WINDOWS, todayIso, type ConstraintErrors, type DateWindow } from "@/lib/validate";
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

/** The member's constraints for this trip: one or more date windows, and a budget range per person. */
export function ConstraintsForm({ tripId, initial, onSaved, onCancel }: Props) {
  const [windows, setWindows] = useState<KeyedWindow[]>(() =>
    (initial.windows.length > 0 ? initial.windows : [{ start: "", end: "" }]).map(keyed),
  );
  const [budgetMin, setBudgetMin] = useState(initial.budgetMin ?? DEFAULT_MIN);
  const [budgetMax, setBudgetMax] = useState(initial.budgetMax ?? DEFAULT_MAX);
  const [errors, setErrors] = useState<ConstraintErrors>({ windows: [] });
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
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

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    const found = checkConstraints({ windows, budgetMin: String(budgetMin), budgetMax: String(budgetMax) });
    setErrors(found);
    if (!constraintsValid(found)) return;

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
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 font-semibold">מתי את/ה יכול/ה לטוס?</legend>
        <p className="-mt-1 text-sm text-stone-600">
          אפשר להוסיף כמה חלונות. חבילה מתאימה לך אם כל הטיול נמצא בתוך אחד מהם.
        </p>
        {windows.map((w, i) => (
          <div key={w.key} className="rounded-xl border border-stone-200 p-2 sm:p-4">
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
            className="min-h-12 self-start rounded-full border border-dashed border-emerald-700 px-5 font-medium text-emerald-800 hover:bg-emerald-50">
            + הוספת תאריכים נוספים
          </button>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 font-semibold">תקציב לאדם, לכל הטיול (טיסה ומלון)</legend>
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

      <FormError>{formError}</FormError>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="submit" disabled={busy}>{busy ? "שומרים…" : "שמירה"}</Button>
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel}>
            ביטול
          </Button>
        )}
      </div>
    </form>
  );
}
