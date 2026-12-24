// Building blocks of the suggestions board (also used by the decision screen).
import type { ReactNode } from "react";
import type { BoardSuggestion } from "@/lib/board-types";
import { daysBetween } from "@/lib/matching";
import { checkedAtText, formatShekels, joinNames, shortDate } from "@/lib/explain";
import { AvatarStack, buttonClass } from "./ui";

type Tone = "green" | "amber" | "stone" | "violet" | "indigo" | "onDark";

export function Badge({ tone = "stone", children }: { tone?: Tone; children: ReactNode }) {
  const styles = {
    green: "bg-emerald-100 text-emerald-900",
    amber: "bg-amber-100 text-amber-900",
    stone: "bg-slate-100 text-slate-700",
    violet: "bg-violet-100 text-violet-900",
    indigo: "bg-indigo-100 text-indigo-900",
    onDark: "bg-white/15 text-white ring-1 ring-white/30",
  }[tone];
  return <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-sm font-semibold ${styles}`}>{children}</span>;
}

/**
 * A price is always approximate, with when it was checked. A test package's
 * price is made up, so it is shown as an example only.
 */
export function PriceTag({ price, checkedAt, isTest, onDark = false }: { price: number; checkedAt: string; isTest: boolean; onDark?: boolean }) {
  const main = onDark ? "text-white" : "text-slate-900";
  const sub = onDark ? "text-white/90" : "text-slate-500";
  if (isTest) {
    return (
      <p className={main}>
        <span className="text-2xl font-extrabold">{formatShekels(price)}</span> לאדם
        <span className={`block text-sm ${onDark ? "text-amber-200" : "text-amber-800"}`}>מחיר לדוגמה בלבד (חבילת בדיקה), לא מחיר אמיתי</span>
      </p>
    );
  }
  return (
    <p className={main}>
      בערך <span className="text-3xl font-extrabold tracking-tight">{formatShekels(price)}</span> לאדם, טיסה ומלון
      <span className={`mt-0.5 block text-sm ${sub}`}>מחיר מהטבלה, נבדק ב-{checkedAtText(checkedAt)}. המחיר המחייב יופיע באתר ההזמנה</span>
    </p>
  );
}

export function PeopleLine({
  label,
  names,
  tone = "stone",
  people,
}: {
  label: string;
  names: string[];
  tone?: "stone" | "green";
  /** With ids: circles with the first letter before the names. */
  people?: { id: string; name: string }[];
}) {
  if (names.length === 0) return null;
  return (
    <div className={`flex flex-wrap items-center gap-2 text-sm ${tone === "green" ? "text-emerald-800" : "text-slate-600"}`}>
      {people && people.length > 0 && <AvatarStack people={people} size="sm" max={5} />}
      <p>
        <span className="font-semibold">{label}</span> {joinNames(names)}
      </p>
    </div>
  );
}

/** "I'm in" toggle, with how many are in. Green = confirmed. */
export function InButton({ pressed, count, onClick, disabled }: { pressed: boolean; count: number; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex min-h-12 items-center justify-center gap-2 whitespace-nowrap rounded-full px-6 font-semibold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-200 disabled:opacity-50 ${
        pressed
          ? "bg-emerald-700 text-white shadow-sm shadow-emerald-700/30 hover:bg-emerald-800"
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

/** The best suggestion is a banner in the brand gradient; alternatives are clean cards. */
export function SuggestionCard({ s, filledCount, nameOf, inIds, myId, onToggle, busy, onChoose }: CardProps) {
  const best = s.kind === "best";
  const nights = daysBetween(s.departDate, s.returnDate);
  const dates = `${shortDate(s.departDate)}–${shortDate(s.returnDate)}.${s.returnDate.slice(0, 4)} · ${nights} לילות`;
  const fitsPeople = s.fits.map((id) => ({ id, name: nameOf(id) }));

  const body = (
    <>
      <p className="text-slate-800">
        {s.explanation}
        {s.explanationBy === "ai" && <span className="ms-2 text-xs text-slate-500">נוסח בעזרת AI</span>}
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

      <div className="flex flex-col gap-2">
        <PeopleLine label="מתאים ל:" names={s.fits.map(nameOf)} tone="green" people={fitsPeople} />
        <PeopleLine label="לא מתאים ל:" names={s.out.map((o) => `${nameOf(o.userId)} (${REASON[o.reason]})`)} />
      </div>

      <div className="mt-auto flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <PeopleLine label="בפנים:" names={inIds.map(nameOf)} tone="green" />
        <div className="flex flex-wrap gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
          <InButton pressed={inIds.includes(myId)} count={inIds.length} onClick={onToggle} disabled={busy} />
          {onChoose && (
            <button type="button" onClick={onChoose} disabled={busy} className={buttonClass(best ? "primary" : "dark")}>
              בוחרים את זו
            </button>
          )}
        </div>
      </div>
    </>
  );

  if (best) {
    return (
      <article className="overflow-hidden rounded-3xl bg-white shadow-xl shadow-indigo-900/10 ring-1 ring-indigo-100">
        <div className="brand-gradient flex flex-col gap-5 p-6 text-white sm:flex-row sm:items-end sm:justify-between sm:p-8">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="onDark">★ ההצעה המובילה</Badge>
              {s.isTest && <Badge tone="amber">חבילת בדיקה</Badge>}
            </div>
            <div>
              <h3 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                {s.destination}, {s.country}
              </h3>
              <p className="mt-1 text-lg text-white/90">{dates}</p>
            </div>
            <p className="inline-flex w-fit items-center gap-2 rounded-full bg-white px-4 py-1.5 text-lg font-bold text-emerald-800">
              ✓ מתאים ל-{s.fits.length} מתוך {filledCount}
            </p>
          </div>
          <div className="sm:max-w-xs sm:text-end">
            <PriceTag price={s.price} checkedAt={s.priceCheckedAt} isTest={s.isTest} onDark />
          </div>
        </div>
        <div className="flex flex-col gap-4 p-6 sm:p-8">{body}</div>
      </article>
    );
  }

  return (
    <article className="flex flex-col gap-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm shadow-slate-900/5 transition hover:shadow-md">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="indigo">חלופה</Badge>
        {s.isTest && <Badge tone="amber">חבילת בדיקה</Badge>}
      </div>
      <div>
        <h3 className="text-xl font-extrabold tracking-tight text-slate-900">
          {s.destination}, {s.country}
        </h3>
        <p className="text-slate-600">{dates}</p>
      </div>
      <p className="text-lg font-bold text-emerald-800">
        ✓ מתאים ל-{s.fits.length} מתוך {filledCount}
      </p>
      <PriceTag price={s.price} checkedAt={s.priceCheckedAt} isTest={s.isTest} />
      {body}
    </article>
  );
}
