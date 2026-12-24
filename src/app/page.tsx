import Link from "next/link";
import type { ReactNode } from "react";
import { BRAND } from "@/lib/brand";
import { Avatar, AvatarStack, buttonClass } from "@/components/ui";

// Home page. The example trip here is a static illustration and says so: no real
// packages, no prices, no made-up numbers and no photos of people (avatars are
// circles with the first letter of the name).

/** March days shown in the example timeline (inclusive). */
const FIRST_DAY = 10;
const DAYS = 10;
const OVERLAP = { from: 13, to: 17 };

const PEOPLE = [
  { name: "נועה", from: 11, to: 19 },
  { name: "דנה", from: 13, to: 18 },
  { name: "נועם", from: 12, to: 17 },
  { name: "שירה", from: 10, to: 17 },
  { name: "יואב", from: 13, to: 19 },
];

/** Logical position of a day range on the timeline, so it runs right to left in RTL. */
function span(from: number, to: number) {
  return {
    insetInlineStart: `${((from - FIRST_DAY) / DAYS) * 100}%`,
    width: `${((to - from + 1) / DAYS) * 100}%`,
  };
}

/** The example trip card, with a few floating travel decorations around it on large screens. */
function HeroMockup() {
  return (
    <figure aria-label="דוגמה להמחשה: טיול שכל החברים מילאו בו תאריכים" className="relative mx-auto w-full max-w-md lg:max-w-none lg:px-10 lg:py-6">
      {/* The paper stack behind the card */}
      <div aria-hidden className="absolute inset-x-6 inset-y-8 rotate-3 rounded-3xl border border-slate-200 bg-white/70 lg:inset-x-14" />
      <div aria-hidden className="absolute inset-x-4 inset-y-6 -rotate-2 rounded-3xl border border-slate-200 bg-white/80 lg:inset-x-12" />

      <div className="relative rounded-3xl border border-slate-200/80 bg-white p-5 shadow-2xl shadow-indigo-900/15 sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-lg font-extrabold text-slate-900">טיול סוף סמסטר ☀️</p>
            <p className="text-sm text-slate-500">יוון, במרץ</p>
          </div>
          <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">דוגמה להמחשה</span>
        </div>

        <div className="mb-4 flex items-center justify-between gap-3">
          <AvatarStack people={PEOPLE.map((p) => ({ id: p.name, name: p.name }))} size="sm" />
          <span aria-hidden className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-700">
            + הזמנת חברים
          </span>
        </div>

        <div className="mb-5 rounded-2xl border border-emerald-200 bg-gradient-to-l from-emerald-50 to-cyan-50 p-4">
          <p className="font-bold text-emerald-900">✨ נמצא טיול שמתאים לכולם!</p>
          <p className="text-sm text-slate-700">טסים לאתונה ב-13–17 במרץ, וכל החמישה יכולים.</p>
        </div>

        {/* The timeline: a row per friend, and the days everyone is free highlighted */}
        <div className="flex gap-3" aria-hidden>
          <div className="flex w-20 shrink-0 flex-col gap-2 pt-9">
            {PEOPLE.map((p) => (
              <div key={p.name} className="flex h-6 items-center gap-1.5 text-sm text-slate-700">
                <Avatar name={p.name} id={p.name} size="sm" />
                {p.name}
              </div>
            ))}
          </div>
          <div className="relative flex flex-1 flex-col gap-2 pt-9">
            <div className="absolute bottom-[-0.25rem] top-0 rounded-xl border border-dashed border-emerald-400 bg-emerald-50/70" style={span(OVERLAP.from, OVERLAP.to)}>
              <span className="absolute -top-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg border border-emerald-200 bg-white px-2 py-0.5 text-xs font-bold text-emerald-800 shadow-sm">
                ✅ כולם בפנים (5/5)
              </span>
            </div>
            {PEOPLE.map((p) => (
              <div key={p.name} className="relative h-6">
                <div className="absolute inset-y-1.5 rounded-full bg-indigo-400" style={span(p.from, p.to)} />
                <div className="absolute inset-y-1.5 bg-emerald-500" style={span(OVERLAP.from, OVERLAP.to)} />
              </div>
            ))}
          </div>
        </div>

        <div className="mt-5 flex justify-center border-t border-slate-100 pt-4">
          <span aria-hidden className="rounded-xl bg-emerald-700 px-5 py-2 font-bold text-white shadow-md shadow-emerald-900/20">
            ✈ אני בפנים!
          </span>
        </div>
      </div>

      {/* Decorations (large screens only) */}
      <div aria-hidden className="hidden lg:block">
        <svg viewBox="0 0 120 80" className="absolute -left-2 top-0 w-28 text-indigo-300">
          <path d="M5 75 C 30 60, 40 40, 80 30" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="5 5" />
          <path d="M80 18 L115 8 L95 40 L88 30 Z" fill="white" stroke="#6366f1" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M88 30 L115 8" stroke="#6366f1" strokeWidth="2" />
        </svg>
        <span className="absolute -right-2 top-1/3 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-sm font-semibold text-slate-700 shadow-md">
          📍 אתונה
        </span>
        <div className="absolute -left-4 bottom-10 flex items-center gap-2 rounded-2xl border border-slate-200 bg-white py-2 pe-2 ps-4 shadow-lg">
          <div className="text-sm">
            <p className="font-bold text-slate-900">אז טסים?</p>
            <p className="text-slate-600">סגרנו ב-{BRAND.name} ✅</p>
          </div>
          <span className="flex size-9 items-center justify-center rounded-full bg-[#25D366] text-white">
            <svg viewBox="0 0 24 24" className="size-5" fill="currentColor">
              <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.4-.2Z" />
            </svg>
          </span>
        </div>
      </div>
    </figure>
  );
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600" aria-hidden>
      <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
    </span>
  );
}

const STEPS = [
  {
    title: "פותחים טיול ומזמינים חברים",
    text: "נותנים לטיול שם ורעיון, ומזמינים לפי שם משתמש או בקישור בוואטסאפ.",
    icon: (
      <>
        <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
        <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
      </>
    ),
  },
  {
    title: "כל אחד מסמן מתי נוח לו וכמה הוא מוכן לשלם",
    text: "תאריכים ותקציב, בדקה אחת. גם מהנייד.",
    icon: (
      <>
        <rect x="3.5" y="5" width="17" height="15" rx="2.5" />
        <path d="M3.5 10h17M8 3v4M16 3v4M9 15l2 2 4-4" />
      </>
    ),
  },
  {
    title: "רואים מה מתאים לכולם, וטסים ביחד",
    text: "הטיול שמתאים להכי הרבה חברים, עם חלופות ומחיר עדכני.",
    icon: <path d="M21 15.5 13.5 11V5.5a1.5 1.5 0 0 0-3 0V11L3 15.5V17l7.5-2.5V19L8.5 20.5V22l3.5-1 3.5 1v-1.5L13.5 19v-4.5L21 17Z" />,
  },
];

export default function Home() {
  const words = BRAND.slogan.split(" ");
  const first = words.slice(0, 3).join(" ");
  const rest = words.slice(3).join(" ");
  return (
    <main className="flex-1">
      {/* Mobile: one column. Desktop (lg): the pitch on the right, the example trip on the left. */}
      <div className="mx-auto grid w-full max-w-6xl items-center gap-12 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-2 lg:gap-10 lg:py-20">
        <header className="text-center lg:text-start">
          <p className="mb-5 inline-flex rounded-full border border-indigo-100 bg-indigo-50 px-4 py-1.5 text-sm font-semibold text-indigo-700">
            ✨ לחבורות שרוצות לטוס ביחד
          </p>
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
            {first}
            <br />
            {rest}
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-lg text-slate-600 lg:mx-0">
            מפסיקים להתווכח בוואטסאפ. אוספים תאריכים ותקציב מכל החברים, ורואים איזה טיול מתאים להכי הרבה מהם.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center lg:justify-start">
            <Link href="/trips/new" className={buttonClass("primary", "min-h-14 px-8 text-lg shadow-lg shadow-indigo-600/25")}>
              ✈ פותחים טיול ומזמינים חברים
            </Link>
            <a href="#how" className={buttonClass("secondary", "min-h-14 gap-2 px-6 text-lg")}>
              איך זה עובד?
              <span className="flex size-6 items-center justify-center rounded-full border border-slate-400 text-xs" aria-hidden>
                ↓
              </span>
            </a>
          </div>
        </header>

        <HeroMockup />
      </div>

      <section id="how" aria-labelledby="how-title" className="scroll-mt-20 border-t border-slate-200/70 bg-white py-14 sm:py-16">
        <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">
          <h2 id="how-title" className="mb-10 text-center text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            3 צעדים פשוטים, מהוואטסאפ לטיסה
          </h2>
          <ol className="grid gap-4 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex gap-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm shadow-slate-900/5">
                <Icon>{s.icon}</Icon>
                <div>
                  <h3 className="mb-1 font-bold text-slate-900">
                    {i + 1}. {s.title}
                  </h3>
                  <p className="text-sm text-slate-600">{s.text}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-10 flex justify-center">
            <Link href="/trips/new" className={buttonClass("primary", "min-h-14 px-10 text-lg")}>
              מתחילים
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
