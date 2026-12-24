// Shared building blocks: one look for every screen.
// Colors (Tailwind): indigo = main, cyan = accent, emerald = confirmations, slate = text.
// Text and buttons use the darker shades (600-800), so contrast stays readable.
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { BRAND } from "@/lib/brand";

export function PageTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-8">
      <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">{children}</h1>
      {sub && <p className="mt-2 text-lg text-slate-600">{sub}</p>}
    </div>
  );
}

type CardTone = "plain" | "brand" | "success" | "warning";

export function Card({ children, className = "", tone = "plain" }: { children: ReactNode; className?: string; tone?: CardTone }) {
  const tones = {
    plain: "border-slate-200/80 bg-white",
    brand: "border-indigo-200 bg-indigo-50/60",
    success: "border-emerald-200 bg-emerald-50",
    warning: "border-amber-300 bg-amber-50",
  }[tone];
  return <div className={`rounded-3xl border p-5 shadow-sm shadow-slate-900/5 sm:p-7 ${tones} ${className}`}>{children}</div>;
}

/** A small heading inside a card, with an optional step number. */
export function CardTitle({ children, step, className = "" }: { children: ReactNode; step?: number; className?: string }) {
  return (
    <h2 className={`${className.includes("mb-") ? "" : "mb-4"} flex items-center gap-3 text-xl font-bold text-slate-900 ${className}`}>
      {step !== undefined && (
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-base font-bold text-white" aria-hidden>
          {step}
        </span>
      )}
      {children}
    </h2>
  );
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  error?: string;
  hint?: string;
};

export const inputClass =
  "min-h-12 rounded-2xl border bg-white px-4 text-base text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-4 focus:ring-indigo-100";

/** Label + input, with the error message right under the field. */
export function Field({ id, label, error, hint, className = "", ...input }: FieldProps) {
  const describedBy = [error ? `${id}-error` : "", hint ? `${id}-hint` : ""].filter(Boolean).join(" ");
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="font-semibold text-slate-800">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={`${inputClass} ${error ? "border-red-600" : "border-slate-300"}`}
        {...input}
      />
      {hint && !error && (
        <p id={`${id}-hint`} className="text-sm text-slate-500">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm font-medium text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

export type ButtonVariant = "primary" | "secondary" | "danger" | "success" | "dark";

/** Button look, also for links that act as buttons. */
export function buttonClass(variant: ButtonVariant = "primary", className = "") {
  const styles = {
    primary: "bg-indigo-600 text-white shadow-sm shadow-indigo-600/30 hover:bg-indigo-700 active:bg-indigo-800",
    secondary: "border border-slate-300 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-50",
    danger: "border border-red-300 bg-white text-red-800 hover:bg-red-50",
    success: "bg-emerald-700 text-white shadow-sm shadow-emerald-700/30 hover:bg-emerald-800",
    dark: "bg-slate-900 text-white hover:bg-slate-800",
  }[variant];
  return `inline-flex min-h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full px-6 font-semibold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-200 disabled:opacity-50 ${styles} ${className}`;
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant };

export function Button({ variant = "primary", className = "", ...props }: ButtonProps) {
  return <button className={buttonClass(variant, className)} {...props} />;
}

/** Text link in the site's color. */
export const linkClass = "font-semibold text-indigo-700 underline decoration-indigo-300 underline-offset-4 hover:decoration-indigo-700";

export function FormError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 font-medium text-red-800">
      {children}
    </p>
  );
}

export function Loading() {
  return (
    <p className="flex items-center gap-2 text-slate-500" role="status">
      <span className="size-4 animate-spin rounded-full border-2 border-indigo-200 border-t-indigo-600" aria-hidden />
      טוען…
    </p>
  );
}

// ============ People: a circle with the first letter (no photos) ============

const AVATAR_COLORS = ["bg-indigo-700", "bg-cyan-700", "bg-emerald-700", "bg-violet-700", "bg-amber-700", "bg-rose-700", "bg-sky-700"];

function colorOf(key: string) {
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

export function Avatar({ name, id, size = "md" }: { name: string; id?: string; size?: "sm" | "md" | "lg" }) {
  const sizes = { sm: "size-8 text-sm", md: "size-10 text-base", lg: "size-12 text-lg" }[size];
  const letter = name.trim().charAt(0) || "?";
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white ring-2 ring-white ${sizes} ${colorOf(id ?? name)}`}
      aria-hidden
    >
      {letter}
    </span>
  );
}

/** Overlapping circles, with "+N" when there are many. */
export function AvatarStack({ people, max = 6, size = "md" }: { people: { id: string; name: string }[]; max?: number; size?: "sm" | "md" | "lg" }) {
  const shown = people.slice(0, max);
  const more = people.length - shown.length;
  return (
    <div className="flex items-center" aria-label={people.map((p) => p.name).join(", ")}>
      <div className="flex -space-x-2">
        {shown.map((p) => (
          <Avatar key={p.id} id={p.id} name={p.name} size={size} />
        ))}
      </div>
      {more > 0 && <span className="ms-2 text-sm font-semibold text-slate-600">+{more}</span>}
    </div>
  );
}

// ============ Brand ============

/** The logo mark and the name. */
export function Logo({ size = "md", nameClassName = "" }: { size?: "md" | "lg"; nameClassName?: string }) {
  const lg = size === "lg";
  return (
    <span className="inline-flex items-center gap-2.5">
      {/* eslint-disable-next-line @next/next/no-img-element -- a small static PNG */}
      <img src={BRAND.logo} alt="" width={lg ? 64 : 36} height={lg ? 64 : 36} className={lg ? "size-16" : "size-9"} />
      <span dir="ltr" className={`font-extrabold tracking-tight text-slate-900 ${lg ? "text-4xl" : "text-xl"} ${nameClassName}`}>
        {BRAND.name}
      </span>
    </span>
  );
}
