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

export function checkConstraints(v: { from: string; to: string; budget: string }) {
  const e: Errors<"from" | "to" | "budget"> = {};
  if (!v.from) e.from = "צריך לבחור תאריך יציאה";
  else if (v.from < todayIso()) e.from = "תאריך היציאה כבר עבר";
  if (!v.to) e.to = "צריך לבחור תאריך חזרה";
  else if (v.from && v.to <= v.from) e.to = "תאריך החזרה צריך להיות אחרי תאריך היציאה";
  const budget = v.budget.replace(/[,\s₪]/g, "");
  if (!budget) e.budget = "צריך למלא תקציב";
  else if (!/^\d+(\.\d{1,2})?$/.test(budget) || Number(budget) <= 0)
    e.budget = "התקציב צריך להיות מספר חיובי, למשל 2500";
  else if (Number(budget) > 99_999_999) e.budget = "המספר גדול מדי";
  return e;
}

export function parseBudget(budget: string) {
  return Number(budget.replace(/[,\s₪]/g, ""));
}

export const hasErrors = (e: object) => Object.keys(e).length > 0;

const dateFmt = new Intl.DateTimeFormat("he-IL", { day: "numeric", month: "long", year: "numeric" });
export const formatDate = (iso: string) => dateFmt.format(new Date(`${iso}T00:00:00`));
export const formatShekels = (n: number) => `${new Intl.NumberFormat("he-IL").format(n)} ₪`;
