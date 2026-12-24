// Small shared building blocks. Styling stays plain until stage 6.
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";

export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className="mb-6 text-3xl font-extrabold tracking-tight sm:text-4xl">{children}</h1>;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 ${className}`}>{children}</div>;
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  error?: string;
  hint?: string;
};

/** Label + input, with the error message right under the field. */
export function Field({ id, label, error, hint, className = "", ...input }: FieldProps) {
  const describedBy = [error ? `${id}-error` : "", hint ? `${id}-hint` : ""].filter(Boolean).join(" ");
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={`min-h-12 rounded-xl border bg-white px-3 text-base outline-none focus:ring-2 focus:ring-emerald-600 ${
          error ? "border-red-600" : "border-stone-300"
        }`}
        {...input}
      />
      {hint && !error && (
        <p id={`${id}-hint`} className="text-sm text-stone-500">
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

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" };

export function Button({ variant = "primary", className = "", ...props }: ButtonProps) {
  const styles = {
    primary: "bg-emerald-700 text-white hover:bg-emerald-800 active:bg-emerald-900",
    secondary: "border border-stone-300 bg-white text-stone-900 hover:bg-stone-50",
    danger: "border border-red-300 bg-white text-red-800 hover:bg-red-50",
  }[variant];
  return (
    <button
      className={`min-h-12 rounded-full px-6 font-semibold transition disabled:opacity-50 ${styles} ${className}`}
      {...props}
    />
  );
}

export function FormError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 font-medium text-red-800">
      {children}
    </p>
  );
}

export function Loading() {
  return <p className="text-stone-500">טוען…</p>;
}
