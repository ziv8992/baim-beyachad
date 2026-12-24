// Building blocks of the suggestions board. Kept in one place so stage 6 can restyle them.
import type { ReactNode } from "react";
import type { BoardSuggestion } from "@/lib/board-types";
import { daysBetween } from "@/lib/matching";
import { checkedAtText, formatShekels, joinNames, shortDate } from "@/lib/explain";

type Tone = "green" | "amber" | "stone" | "violet";

export function Badge({ tone = "stone", children }: { tone?: Tone; children: ReactNode }) {
  const styles = {
    green: "bg-emerald-100 text-emerald-900",
    amber: "bg-amber-100 text-amber-900",
    stone: "bg-stone-100 text-stone-700",
    violet: "bg-violet-100 text-violet-900",
  }[tone];
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-sm font-medium ${styles}`}>{children}</span>;
}

/**
 * A price is always approximate, with the date it was checked. A test package's
 * price is made up, so it is shown as an example only.
 */
export function PriceTag({ price, checkedAt, isTest }: { price: number; checkedAt: string; isTest: boolean }) {
  if (isTest) {
    return (
      <p className="text-stone-700">
        <span className="text-xl font-bold">{formatShekels(price)}</span> לאדם
        <span className="block text-sm text-amber-800">מחיר לדוגמה בלבד (חבילת בדיקה), לא מחיר אמיתי</span>
      </p>
    );
  }
  return (
    <p className="text-stone-700">
      בערך <span className="text-xl font-bold">{formatShekels(price)}</span> לאדם, טיסה ומלון
      <span className="block text-sm text-stone-500">מחיר מהטבלה, נבדק ב-{checkedAtText(checkedAt)}. המחיר המחייב יופיע באתר ההזמנה</span>
    </p>
  );
}

export function PeopleLine({ label, names, tone = "stone" }: { label: string; names: string[]; tone?: "stone" | "green" }) {
  if (names.length === 0) return null;
  return (
    <p className={`text-sm ${tone === "green" ? "text-emerald-900" : "text-stone-600"}`}>
      <span className="font-semibold">{label}</span> {joinNames(names)}
    </p>
  );
}

/** "I'm in" toggle, with how many are in. */
export function InButton({ pressed, count, onClick, disabled }: { pressed: boolean; count: number; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      disabled={disabled}
      className={`flex min-h-12 items-center justify-center gap-2 rounded-full px-6 font-semibold transition disabled:opacity-50 ${
        pressed
          ? "bg-emerald-700 text-white hover:bg-emerald-800"
          : "border-2 border-emerald-700 bg-white text-emerald-800 hover:bg-emerald-50"
      }`}
    >
      {pressed ? "✓ אני בפנים" : "אני בפנים"}
      <span className={`rounded-full px-2 text-sm ${pressed ? "bg-white/20" : "bg-emerald-100"}`} aria-label={`${count} בפנים`}>
        {count}
      </span>
    </button>
  );
}

const REASON = { dates: "תאריכים", budget: "תקציב", both: "תאריכים ותקציב" } as const;

type CardProps = {
  s: BoardSuggestion;
  filledCount: number;
  nameOf: (userId: string) => string;
  inIds: string[]; // who pressed "I'm in" on this one
  myId: string;
  onToggle: () => void;
  busy?: boolean;
  /** The organizer's "choose this one" (to the decision screen). */
  onChoose?: () => void;
};

export function SuggestionCard({ s, filledCount, nameOf, inIds, myId, onToggle, busy, onChoose }: CardProps) {
  const best = s.kind === "best";
  const nights = daysBetween(s.departDate, s.returnDate);
  return (
    <article
      className={`flex flex-col gap-3 rounded-2xl border bg-white p-5 sm:p-6 ${best ? "border-2 border-emerald-600" : "border-stone-200"}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={best ? "green" : "stone"}>{best ? "ההצעה המובילה" : "חלופה"}</Badge>
        {s.isTest && <Badge tone="amber">חבילת בדיקה</Badge>}
      </div>

      <div>
        <h3 className={`font-extrabold tracking-tight ${best ? "text-2xl sm:text-3xl" : "text-xl"}`}>
          {s.destination}, {s.country}
        </h3>
        <p className="text-stone-600">
          {shortDate(s.departDate)}–{shortDate(s.returnDate)}.{s.returnDate.slice(0, 4)} · {nights} לילות
        </p>
      </div>

      <p className={`font-bold text-emerald-800 ${best ? "text-xl" : "text-lg"}`}>
        מתאים ל-{s.fits.length} מתוך {filledCount}
      </p>

      <p className="text-stone-800">
        {s.explanation}
        {s.explanationBy === "ai" && <span className="ms-2 text-xs text-stone-400">נוסח בעזרת AI</span>}
      </p>

      {s.nearLimit.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {s.nearLimit.map((id) => (
            <Badge key={id} tone="amber">
              קרוב לגבול התקציב של {nameOf(id)}
            </Badge>
          ))}
        </div>
      )}

      <PriceTag price={s.price} checkedAt={s.priceCheckedAt} isTest={s.isTest} />

      <div className="flex flex-col gap-1">
        <PeopleLine label="מתאים ל:" names={s.fits.map(nameOf)} tone="green" />
        <PeopleLine label="לא מתאים ל:" names={s.out.map((o) => `${nameOf(o.userId)} (${REASON[o.reason]})`)} />
      </div>

      <div className="mt-1 flex flex-col gap-2 border-t border-stone-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <PeopleLine label="בפנים:" names={inIds.map(nameOf)} tone="green" />
        <InButton pressed={inIds.includes(myId)} count={inIds.length} onClick={onToggle} disabled={busy} />
      </div>
      {onChoose && (
        <button
          type="button"
          onClick={onChoose}
          disabled={busy}
          className="min-h-12 rounded-full bg-stone-900 px-6 font-semibold text-white transition hover:bg-stone-800 disabled:opacity-50"
        >
          בוחרים את זו
        </button>
      )}
    </article>
  );
}
