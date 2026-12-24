"use client";

import { useState, type FormEvent } from "react";
import { db } from "@/lib/supabase";
import {
  checkConstraints,
  constraintsValid,
  MAX_WINDOWS,
  parseBudget,
  todayIso,
  type ConstraintErrors,
  type DateWindow,
} from "@/lib/validate";
import { Button, Field, FormError } from "@/components/ui";

type Props = {
  tripId: string;
  initial: { windows: DateWindow[]; budgetMin: number | null; budgetMax: number | null };
  onSaved: () => void;
  onCancel?: () => void;
};

// Each window gets a stable key, so deleting one doesn't mix up the others' inputs.
type KeyedWindow = DateWindow & { key: number };
let nextKey = 1;
const keyed = (w: DateWindow): KeyedWindow => ({ ...w, key: nextKey++ });

/** The member's constraints for this trip: one or more date windows, and a budget range per person. */
export function ConstraintsForm({ tripId, initial, onSaved, onCancel }: Props) {
  const [windows, setWindows] = useState<KeyedWindow[]>(() =>
    (initial.windows.length > 0 ? initial.windows : [{ start: "", end: "" }]).map(keyed),
  );
  const [budgetMin, setBudgetMin] = useState(initial.budgetMin != null ? String(initial.budgetMin) : "");
  const [budgetMax, setBudgetMax] = useState(initial.budgetMax != null ? String(initial.budgetMax) : "");
  const [errors, setErrors] = useState<ConstraintErrors>({ windows: [] });
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const today = todayIso();

  function updateWindow(index: number, field: keyof DateWindow, value: string) {
    setWindows((list) => list.map((w, i) => (i === index ? { ...w, [field]: value } : w)));
    setErrors((er) => ({
      ...er,
      windows: er.windows.map((we, i) => (i === index ? { ...we, [field]: undefined } : we)),
    }));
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
    const found = checkConstraints({ windows, budgetMin, budgetMax });
    setErrors(found);
    if (!constraintsValid(found)) return;

    setBusy(true);
    const { error } = await db().rpc("save_my_constraints", {
      p_trip_id: tripId,
      p_windows: windows.map(({ start, end }) => ({ start, end })),
      p_budget_min: parseBudget(budgetMin),
      p_budget_max: parseBudget(budgetMax),
    });
    setBusy(false);
    if (error) {
      setFormError("לא הצלחנו לשמור. נסו שוב.");
      return;
    }
    onSaved();
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 font-semibold">מתי את/ה יכול/ה לטוס?</legend>
        <p className="-mt-1 text-sm text-stone-600">
          אפשר להוסיף כמה חלונות. חבילה מתאימה לך אם כל הטיול נמצא בתוך אחד מהם.
        </p>
        {windows.map((w, i) => (
          <div key={w.key} className="rounded-xl border border-stone-200 p-3 sm:p-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-medium text-stone-600">חלון {i + 1}</span>
              {windows.length > 1 && (
                <button type="button" onClick={() => removeWindow(i)}
                  className="min-h-10 px-2 text-sm text-red-700 hover:underline"
                  aria-label={`מחיקת חלון ${i + 1}`}>
                  מחיקה
                </button>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id={`start-${w.key}`} label="מ-" type="date" min={today}
                value={w.start} onChange={(e) => updateWindow(i, "start", e.target.value)}
                error={errors.windows[i]?.start} />
              <Field id={`end-${w.key}`} label="עד" type="date" min={w.start || today}
                value={w.end} onChange={(e) => updateWindow(i, "end", e.target.value)}
                error={errors.windows[i]?.end} />
            </div>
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
        <div className="grid gap-3 sm:grid-cols-2">
          <Field id="budget-min" label="מינימום (₪)" inputMode="decimal" placeholder="למשל 1500"
            value={budgetMin}
            onChange={(e) => { setBudgetMin(e.target.value); setErrors((er) => ({ ...er, budgetMin: undefined })); }}
            error={errors.budgetMin} />
          <Field id="budget-max" label="מקסימום (₪)" inputMode="decimal" placeholder="למשל 3000"
            value={budgetMax}
            onChange={(e) => { setBudgetMax(e.target.value); setErrors((er) => ({ ...er, budgetMax: undefined })); }}
            error={errors.budgetMax}
            hint="חבילה יקרה מהמקסימום לא תוצע לך" />
        </div>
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
