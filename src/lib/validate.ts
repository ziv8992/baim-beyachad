// Form checks. Each returns a map of field -> Hebrew error message
// (empty map = valid). The database checks the same rules again.

export type Errors<K extends string> = Partial<Record<K, string>>;

export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

export function checkSignUp(v: { email: string; password: string; username: string; displayName: string }) {
  const e: Errors<"email" | "password" | "username" | "displayName"> = {};
  if (!v.email.trim()) e.email = "צריך למלא מייל";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) e.email = "המייל לא נראה תקין";
  if (v.password.length < 6) e.password = "הסיסמה צריכה להיות לפחות 6 תווים";
  if (!v.username) e.username = "צריך לבחור שם משתמש";
  else if (!USERNAME_RE.test(v.username))
    e.username = "3–20 תווים: אותיות באנגלית (קטנות), ספרות או _";
  if (!v.displayName.trim()) e.displayName = "צריך למלא שם";
  else if (v.displayName.trim().length > 40) e.displayName = "עד 40 תווים";
  return e;
}

export function checkSignIn(v: { email: string; password: string }) {
  const e: Errors<"email" | "password"> = {};
  if (!v.email.trim()) e.email = "צריך למלא מייל";
  if (!v.password) e.password = "צריך למלא סיסמה";
  return e;
}

export function checkTrip(v: { name: string; idea: string }) {
  const e: Errors<"name" | "idea"> = {};
  if (!v.name.trim()) e.name = "צריך לתת לטיול שם";
  else if (v.name.trim().length > 80) e.name = "עד 80 תווים";
  if (v.idea.trim().length > 300) e.idea = "עד 300 תווים";
  return e;
}

/** Today's date as YYYY-MM-DD in the user's own time zone. */
export function todayIso() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const MAX_WINDOWS = 10;

export type DateWindow = { start: string; end: string };
export type ConstraintErrors = {
  windows: Errors<"start" | "end">[];
  windowsList?: string;
  budgetMin?: string;
  budgetMax?: string;
};

/** Checks one budget field. Returns an error message, or undefined if it's fine. */
function checkAmount(raw: string, label: string) {
  const v = raw.replace(/[,\s₪]/g, "");
  if (!v) return `צריך למלא ${label}`;
  if (!/^\d+(\.\d{1,2})?$/.test(v) || Number(v) <= 0) return `${label} צריך להיות מספר חיובי, למשל 2500`;
  if (Number(v) > 99_999_999) return "המספר גדול מדי";
  return undefined;
}

/** Date windows (at least one, end after start) and a budget range (min <= max). */
export function checkConstraints(v: { windows: DateWindow[]; budgetMin: string; budgetMax: string }): ConstraintErrors {
  const today = todayIso();
  const e: ConstraintErrors = {
    windows: v.windows.map((w) => {
      const we: Errors<"start" | "end"> = {};
      if (!w.start) we.start = "צריך לבחור תאריך התחלה";
      else if (w.start < today) we.start = "התאריך הזה כבר עבר";
      if (!w.end) we.end = "צריך לבחור תאריך סיום";
      else if (w.start && w.end <= w.start) we.end = "תאריך הסיום צריך להיות אחרי תאריך ההתחלה";
      return we;
    }),
  };
  if (v.windows.length === 0) e.windowsList = "צריך לפחות חלון תאריכים אחד";
  if (v.windows.length > MAX_WINDOWS) e.windowsList = `אפשר עד ${MAX_WINDOWS} חלונות תאריכים`;
  e.budgetMin = checkAmount(v.budgetMin, "המינימום");
  e.budgetMax = checkAmount(v.budgetMax, "המקסימום");
  if (!e.budgetMin && !e.budgetMax && parseBudget(v.budgetMin) > parseBudget(v.budgetMax)) {
    e.budgetMax = "המקסימום צריך להיות גדול מהמינימום או שווה לו";
  }
  return e;
}

export function constraintsValid(e: ConstraintErrors) {
  return !e.windowsList && !e.budgetMin && !e.budgetMax && e.windows.every((w) => !hasErrors(w));
}

export function parseBudget(budget: string) {
  return Number(budget.replace(/[,\s₪]/g, ""));
}

export const hasErrors = (e: object) => Object.values(e).some(Boolean);

const dateFmt = new Intl.DateTimeFormat("he-IL", { day: "numeric", month: "long", year: "numeric" });
export const formatDate = (iso: string) => dateFmt.format(new Date(`${iso}T00:00:00`));
export const formatShekels = (n: number) => `${new Intl.NumberFormat("he-IL").format(n)} ₪`;
