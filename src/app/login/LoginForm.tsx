"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { db, isSupabaseConfigured } from "@/lib/supabase";
import { checkSignIn, checkSignUp, hasErrors, type Errors } from "@/lib/validate";
import { Button, Card, Field, FormError, Logo } from "@/components/ui";

type Mode = "signin" | "signup";
type FieldName = "email" | "password" | "username" | "displayName";

/** Where to go after login: ?next=/trips/... (only paths on this site). */
function safeNext(next: string | null) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/trips";
}

function authErrorInHebrew(message: string) {
  if (/invalid login credentials/i.test(message)) return "המייל או הסיסמה לא נכונים";
  if (/already registered|already been registered/i.test(message)) return "כבר יש חשבון עם המייל הזה. אפשר להתחבר.";
  if (/database error saving new user/i.test(message)) return "שם המשתמש נתפס הרגע. נסו שם אחר.";
  if (/password/i.test(message)) return "הסיסמה לא מתאימה. נסו סיסמה ארוכה יותר.";
  if (/rate limit|too many/i.test(message)) return "יותר מדי ניסיונות. נסו שוב בעוד כמה דקות.";
  return "משהו השתבש. נסו שוב.";
}

export function LoginForm() {
  const router = useRouter();
  const { loading, session } = useAuth();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  // The WhatsApp invite links to /login?mode=signup.
  const [mode, setMode] = useState<Mode>(params.get("mode") === "signup" ? "signup" : "signin");
  const [values, setValues] = useState({ email: "", password: "", username: "", displayName: "" });
  const [errors, setErrors] = useState<Errors<FieldName>>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  // Already signed in (or just signed in): continue.
  useEffect(() => {
    if (!loading && session) router.replace(next);
  }, [loading, session, router, next]);

  const set = (name: FieldName) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = name === "username" ? e.target.value.toLowerCase().trim() : e.target.value;
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((er) => ({ ...er, [name]: undefined }));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    const found = mode === "signup" ? checkSignUp(values) : checkSignIn(values);
    setErrors(found);
    if (hasErrors(found)) return;

    setBusy(true);
    try {
      const client = db();
      if (mode === "signup") {
        const { data: free } = await client.rpc("username_available", { p_username: values.username });
        if (free === false) {
          setErrors({ username: "שם המשתמש הזה תפוס. נסו שם אחר." });
          return;
        }
        const { error } = await client.auth.signUp({
          email: values.email.trim(),
          password: values.password,
          options: { data: { username: values.username, display_name: values.displayName.trim() } },
        });
        if (error) setFormError(authErrorInHebrew(error.message));
      } else {
        const { error } = await client.auth.signInWithPassword({
          email: values.email.trim(),
          password: values.password,
        });
        if (error) setFormError(authErrorInHebrew(error.message));
      }
    } finally {
      setBusy(false);
    }
  }

  if (!isSupabaseConfigured) return <p>Supabase לא מוגדר. צריך למלא את `.env.local`.</p>;

  return (
    <>
      <div className="mb-6 flex flex-col items-center gap-4 text-center">
        <Logo size="lg" />
        <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">{mode === "signup" ? "הרשמה" : "התחברות"}</h1>
      </div>
      <div className="mb-5 grid grid-cols-2 gap-1 rounded-full bg-slate-200/70 p-1" role="tablist">
        {(["signin", "signup"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => {
              setMode(m);
              setErrors({});
              setFormError("");
            }}
            className={`min-h-12 rounded-full font-semibold transition ${
              mode === m ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {m === "signin" ? "יש לי חשבון" : "חשבון חדש"}
          </button>
        ))}
      </div>
      <Card>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <Field id="email" label="מייל" type="email" autoComplete="email" dir="ltr"
            value={values.email} onChange={set("email")} error={errors.email} />
          <Field id="password" label="סיסמה" type="password" dir="ltr"
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            value={values.password} onChange={set("password")} error={errors.password}
            hint={mode === "signup" ? "לפחות 6 תווים" : undefined} />
          {mode === "signup" && (
            <>
              <Field id="username" label="שם משתמש" dir="ltr" autoComplete="username"
                value={values.username} onChange={set("username")} error={errors.username}
                hint="ככה חברים ימצאו אותך. אותיות באנגלית, ספרות או _ (3–20 תווים)" />
              <Field id="displayName" label="איך קוראים לך" autoComplete="name"
                value={values.displayName} onChange={set("displayName")} error={errors.displayName}
                hint="השם שחברים יראו, למשל: דנה כהן" />
            </>
          )}
          <FormError>{formError}</FormError>
          <Button type="submit" disabled={busy}>
            {busy ? "רגע…" : mode === "signup" ? "נרשמים" : "נכנסים"}
          </Button>
        </form>
      </Card>
    </>
  );
}
