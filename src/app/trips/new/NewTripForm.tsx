"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { db } from "@/lib/supabase";
import { checkTrip, hasErrors, type Errors } from "@/lib/validate";
import { Button, Card, Field, FormError, PageTitle } from "@/components/ui";

export function NewTripForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [idea, setIdea] = useState("");
  const [errors, setErrors] = useState<Errors<"name" | "idea">>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    const found = checkTrip({ name, idea });
    setErrors(found);
    if (hasErrors(found)) return;

    setBusy(true);
    const { data, error } = await db()
      .from("trips")
      .insert({ name: name.trim(), initial_idea: idea.trim() || null })
      .select("id")
      .single();
    setBusy(false);
    if (error || !data) {
      setFormError("לא הצלחנו לפתוח את הטיול. נסו שוב.");
      return;
    }
    router.push(`/trips/${data.id}`);
  }

  return (
    <>
      <PageTitle sub="אחרי זה מזמינים את החברים, וכל אחד ממלא מתי הוא יכול וכמה הוא מוכן להוציא.">פותחים טיול</PageTitle>
      <Card>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <Field id="name" label="שם הטיול" placeholder="למשל: טיול סוף סמסטר"
            value={name} onChange={(e) => { setName(e.target.value); setErrors((er) => ({ ...er, name: undefined })); }}
            error={errors.name} />
          <Field id="idea" label="רעיון ראשוני (לא חובה)" placeholder="למשל: יוון, מאי, בטן-גב"
            value={idea} onChange={(e) => { setIdea(e.target.value); setErrors((er) => ({ ...er, idea: undefined })); }}
            error={errors.idea} />
          <FormError>{formError}</FormError>
          <Button type="submit" disabled={busy} className="mt-2">{busy ? "פותחים…" : "✈ פותחים את הטיול"}</Button>
        </form>
      </Card>
    </>
  );
}
