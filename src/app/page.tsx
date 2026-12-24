import Link from "next/link";

// Home page. The scenario board here is a static example only:
// no real packages, and deliberately no prices (real prices always come
// from the packages table or an API, with the time they were checked).

type Member = { name: string; fits: boolean; reason?: string };
type Scenario = {
  destination: string;
  dates: string;
  explanation: string;
  members: Member[];
};

const MEMBERS = ["נועה", "דנה", "נועם", "שירה", "ליה", "יואב"];

function membersFor(missing: Record<string, string>): Member[] {
  return MEMBERS.map((name) =>
    missing[name] ? { name, fits: false, reason: missing[name] } : { name, fits: true },
  );
}

const BEST: Scenario = {
  destination: "אתונה",
  dates: "14–18 במרץ",
  explanation: "מתאים להכי הרבה חברים. רק דנה לא יכולה בתאריכים האלה.",
  members: membersFor({ דנה: "לא פנויה ב-18 במרץ" }),
};

const ALTERNATIVES: Scenario[] = [
  {
    destination: "אתונה",
    dates: "13–17 במרץ",
    explanation: "טסים יום מוקדם יותר, גם דנה יכולה. אבל נועם פנוי רק מה-14.",
    members: membersFor({ נועם: "פנוי רק מה-14 במרץ" }),
  },
  {
    destination: "רומא",
    dates: "14–18 במרץ",
    explanation: "יעד אחר באותם תאריכים, אבל מעל התקציב של שירה, ודנה עדיין לא יכולה.",
    members: membersFor({ דנה: "לא פנויה ב-18 במרץ", שירה: "מעל התקציב שלה" }),
  },
];

function fitCount(s: Scenario) {
  return s.members.filter((m) => m.fits).length;
}

function MemberChips({ members }: { members: Member[] }) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {members.map((m) => (
        <li
          key={m.name}
          title={m.reason}
          className={
            m.fits
              ? "rounded-full bg-emerald-100 px-2.5 py-0.5 text-sm text-emerald-900"
              : "rounded-full bg-stone-200 px-2.5 py-0.5 text-sm text-stone-500 line-through"
          }
        >
          {m.name}
        </li>
      ))}
    </ul>
  );
}

function ScenarioCard({ s, best }: { s: Scenario; best?: boolean }) {
  return (
    <div
      className={
        best
          ? "rounded-2xl border-2 border-emerald-600 bg-white p-5 shadow-sm lg:p-6"
          : "flex flex-col rounded-2xl border border-stone-200 bg-white p-4 lg:p-5"
      }
    >
      {/* Title above the count. Only the wide main card puts them side by side (from sm up). */}
      <div
        className={
          best
            ? "mb-2 flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3"
            : "mb-2 flex flex-col gap-0.5"
        }
      >
        <h3 className={best ? "text-xl font-bold" : "text-lg font-semibold"}>
          {s.destination} · {s.dates}
        </h3>
        <span className="shrink-0 text-sm font-medium text-emerald-800">
          מתאים ל-{fitCount(s)} מתוך {s.members.length}
        </span>
      </div>
      <p className="mb-3 flex-1 text-stone-700">{s.explanation}</p>
      <MemberChips members={s.members} />
    </div>
  );
}

export default function Home() {
  return (
    // Mobile: one column. Desktop (lg): wide two-column layout,
    // the pitch on one side and the example board on the other.
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-10 sm:px-8 sm:py-14 lg:py-20">
      <div className="grid gap-10 lg:grid-cols-[2fr_3fr] lg:items-start lg:gap-14">
        <header className="text-center lg:sticky lg:top-20 lg:text-start">
          <h1 className="mb-3 text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl">
            באים ביחד
          </h1>
          <p className="mx-auto max-w-xl text-lg text-stone-700 lg:mx-0 lg:text-xl">
            מזמינים את החברים לטיול, כל אחד ממלא מתי הוא יכול וכמה הוא מוכן להוציא, ורואים איזה טיול
            מתאים להכי הרבה חברים.
          </p>
          <Link
            href="/trips/new"
            className="mt-6 inline-flex min-h-14 w-full items-center justify-center rounded-full bg-emerald-700 px-10 text-lg font-semibold text-white shadow-sm transition hover:bg-emerald-800 active:bg-emerald-900 sm:w-auto"
          >
            פותחים טיול
          </Link>
        </header>

        <section aria-labelledby="example-title">
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2 id="example-title" className="text-lg font-semibold">
              ככה זה נראה: טיול סוף סמסטר
            </h2>
            <span className="shrink-0 rounded-full bg-amber-100 px-3 py-0.5 text-xs font-medium text-amber-900">
              דוגמה להמחשה
            </span>
          </div>

          <ScenarioCard s={BEST} best />

          <h3 className="mb-3 mt-6 text-sm font-semibold text-stone-500">חלופות</h3>
          <div className="grid gap-3 md:grid-cols-2">
            {ALTERNATIVES.map((s) => (
              <ScenarioCard key={s.destination + s.dates} s={s} />
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
