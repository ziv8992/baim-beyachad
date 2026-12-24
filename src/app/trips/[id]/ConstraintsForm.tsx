"use client";

import { useState, type FormEvent } from "react";
import { db } from "@/lib/supabase";
import { checkConstraints, hasErrors, parseBudget, todayIso, type Errors } from "@/lib/validate";
import { Button, Field, FormError } from "@/components/ui";

type Props = {
  tripId: string;
  userId: string;
  initial: { from: string | null; to: string | null; budget: number | null };
  onSaved: () => void;
  onCancel?: () => void;
};

/** The member's constraints for this trip: one date window and a max budget per person. */
export function ConstraintsForm({ tripId, userId, initial, onSaved, onCancel }: Props) {
  const [values, setValues] = useState({
    from: initial.from ?? "",
    to: initial.to ?? "",
    budget: initial.budget != null ? String(initial.budget) : "",
  });
  const [errors, setErrors] = useState<Errors<"from" | "to" | "budget">>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (name: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setValues((v) => ({ ...v, [name]: e.target.value }));
    setErrors((er) => ({ ...er, [name]: undefined }));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    const found = checkConstraints(values);
    setErrors(found);
    if (hasErrors(found)) return;

    setBusy(true);
    const { error } = await db()
      .from("members")
      .update({ available_from: values.from, available_to: values.to, max_budget: parseBudget(values.budget) })
      .eq("trip_id", tripId)
      .eq("user_id", userId);
    setBusy(false);
    if (error) {
      setFormError("לא הצלחנו לשמור. נסו שוב.");
      return;
    }
    onSaved();
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <p className="text-stone-600">מתי את/ה יכול/ה לטוס, וכמה את/ה מוכנ/ה להוציא על כל הטיול (טיסה ומלון, לאדם).</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="from" label="אפשר לצאת מ-" type="date" min={todayIso()}
          value={values.from} onChange={set("from")} error={errors.from} />
        <Field id="to" label="צריך לחזור עד" type="date" min={values.from || todayIso()}
          value={values.to} onChange={set("to")} error={errors.to} />
      </div>
      <Field id="budget" label="תקציב מקסימלי לאדם (₪)" inputMode="decimal" placeholder="למשל 2500"
        value={values.budget} onChange={set("budget")} error={errors.budget} className="sm:max-w-xs" />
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
