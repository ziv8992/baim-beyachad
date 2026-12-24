// Explanations for the suggestions board, in plain Hebrew:
// - codeExplanation: written by code from the matching results (always correct).
// - checkAiExplanation: checks text that Gemini wrote against the same data.
// - ideaHintsFromText: reads destination and month from the trip's idea, without AI.
import {
  compareFits,
  daysBetween,
  fitPackage,
  matchesPlace,
  nightsOf,
  type IdeaHints,
  type MatchMember,
  type MatchPackage,
  type PackageFit,
  type Suggestion,
} from "./matching";

export const formatShekels = (n: number) => `${new Intl.NumberFormat("he-IL").format(Math.round(n))} ₪`;

/** "1.5" style short date, from YYYY-MM-DD. */
export const shortDate = (iso: string) => `${+iso.slice(8, 10)}.${+iso.slice(5, 7)}`;

// Check times are stored in UTC; people read them in Israel time.
const IL = "Asia/Jerusalem";
/** YYYY-MM-DD in Israel, from a timestamp (or a plain date). */
export function israelDate(iso: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  return new Intl.DateTimeFormat("en-CA", { timeZone: IL, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}
/** HH:MM in Israel. */
export function israelTime(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: IL, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
}
/** "24.12 בשעה 14:05" */
export const checkedAtText = (iso: string) => `${shortDate(israelDate(iso))} בשעה ${israelTime(iso)}`;

export const dateRange = (pkg: Pick<MatchPackage, "depart_date" | "return_date">) =>
  `${shortDate(pkg.depart_date)}–${shortDate(pkg.return_date)}`;

export function days(n: number) {
  return n === 1 ? "יום" : n === 2 ? "יומיים" : n === 7 ? "שבוע" : `${n} ימים`;
}

/** "דנה", "דנה ויוסי", "דנה, יוסי ורון". With a prefix (ל), on every name: "לדנה ולרון". */
export function joinNames(names: string[], prefix = "") {
  const parts = names.map((n) => prefix + n);
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} ו${parts[parts.length - 1]}`;
}

const REASON_TEXT = { dates: "התאריכים", budget: "התקציב", both: "התאריכים והתקציב" } as const;

type NameOf = (userId: string) => string;

/** The explanation the code writes. Every fact in it comes from the matching results. */
export function codeExplanation(s: Suggestion, best: Suggestion, nameOf: NameOf): string {
  if (s.kind === "best" || !s.comparison) {
    if (s.out.length === 0) return "מסתדר לכל מי שמילא, גם בתאריכים וגם בתקציב.";
    const groups = (["dates", "budget", "both"] as const)
      .map((reason) => ({ reason, names: s.out.filter((o) => o.reason === reason).map((o) => nameOf(o.userId)) }))
      .filter((g) => g.names.length > 0)
      .map((g) => `${joinNames(g.names, "ל")} בגלל ${REASON_TEXT[g.reason]}`);
    return `ההצעה שמתאימה להכי הרבה חברים. לא מסתדר ${groups.join(", ו")}.`;
  }

  const c = s.comparison;
  const first: string[] = [];
  if (!c.sameDestination) {
    first.push(`${s.pkg.destination} במקום ${best.pkg.destination}, ${dateRange(s.pkg)}`);
  } else if (c.dayShift !== 0 && Math.abs(c.dayShift) <= 7) {
    let when = `טסים ${days(Math.abs(c.dayShift))} ${c.dayShift < 0 ? "מוקדם" : "מאוחר"} יותר`;
    if (c.lengthDiff !== 0) when += `, והטיול ${c.lengthDiff > 0 ? "ארוך" : "קצר"} ב${days(Math.abs(c.lengthDiff))}`;
    first.push(when);
  } else if (c.dayShift !== 0 || c.lengthDiff !== 0) {
    first.push(`באותו יעד בתאריכים אחרים, ${dateRange(s.pkg)}`);
  }
  if (c.priceDiff !== 0) {
    first.push(`${c.priceDiff < 0 ? "זול" : "יקר"} בערך ב-${formatShekels(Math.abs(c.priceDiff))} לאדם`);
  }

  const sentences: string[] = [];
  if (first.length) sentences.push(first.join(", ו"));
  if (c.gained.length) sentences.push(`ככה זה מסתדר גם ${joinNames(c.gained.map(nameOf), "ל")}`);
  if (c.lost.length) sentences.push(`אבל זה כבר לא מסתדר ${joinNames(c.lost.map(nameOf), "ל")}`);
  if (sentences.length === 0) sentences.push("עוד אפשרות שמתאימה לאותם חברים");
  return sentences.join(". ") + ".";
}

// ============ Checking text that Gemini wrote ============

/** Words we never show: the system doesn't check these claims (see CLAUDE.md). */
const FORBIDDEN = ["סופי", "מובטח", "מאומת", "מבטיח", "מחייב", "בוודאות", "100%", "מושלם", "אידיאלי", "מעולה", "מצוין", "מצוינ", "מדהים"];

function dateNumbers(iso: string) {
  return [+iso.slice(0, 4), +iso.slice(5, 7), +iso.slice(8, 10)];
}

/**
 * Accepts Gemini's text only if every fact we can check matches the data:
 * numbers, people (only those the package works for), destinations, no forbidden claims.
 * Returns the reason it was rejected, or null if it passed.
 */
export function checkAiExplanation(
  text: string,
  s: Suggestion,
  best: Suggestion,
  members: Pick<MatchMember, "userId" | "name">[],
  allPackages: Pick<MatchPackage, "destination" | "country">[],
): string | null {
  const t = text.trim();
  if (t.length < 10 || t.length > 280) return "length";
  if (/[<>{}[\]\\]|https?:/.test(t)) return "markup";
  if (FORBIDDEN.some((w) => t.includes(w))) return "forbidden word";

  // Numbers: each must be a fact about this suggestion.
  const allowed = new Set<number>([
    s.fits.length,
    members.length,
    s.out.length,
    Math.round(s.pkg.price),
    ...dateNumbers(s.pkg.depart_date),
    ...dateNumbers(s.pkg.return_date),
    ...dateNumbers(s.pkg.price_checked_at),
    daysBetween(s.pkg.depart_date, s.pkg.return_date),
  ]);
  if (s.comparison) {
    const c = s.comparison;
    [Math.abs(c.dayShift), Math.abs(c.lengthDiff), Math.abs(Math.round(c.priceDiff)), c.gained.length, c.lost.length,
      Math.round(best.pkg.price), best.fits.length, ...dateNumbers(best.pkg.depart_date), ...dateNumbers(best.pkg.return_date)]
      .forEach((n) => allowed.add(n));
  }
  const numbers = (t.replace(/(\d)[,.](\d{3})(?!\d)/g, "$1$2").match(/\d+/g) ?? []).map(Number);
  if (numbers.some((n) => !allowed.has(n))) return "number";

  // People: only those this package works for may be named.
  const fitSet = new Set(s.fits);
  let rest = t;
  for (const m of members.filter((m) => fitSet.has(m.userId)).sort((a, b) => b.name.length - a.name.length)) {
    rest = rest.split(m.name).join(" ");
  }
  if (members.some((m) => !fitSet.has(m.userId) && m.name.length > 1 && rest.includes(m.name))) return "name";

  // Places: only this package's destination and country (and the best one's, when comparing).
  const own = new Set([s.pkg.destination, s.pkg.country]);
  if (s.comparison) [best.pkg.destination, best.pkg.country].forEach((p) => own.add(p));
  let restPlaces = t;
  for (const p of [...own].sort((a, b) => b.length - a.length)) restPlaces = restPlaces.split(p).join(" ");
  const otherPlaces = allPackages.flatMap((p) => [p.destination, p.country]).filter((p) => !own.has(p));
  if (otherPlaces.some((p) => restPlaces.includes(p))) return "destination";

  return null;
}

// ============ The trip's idea, without AI ============

const MONTHS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];

/** Finds package destinations/countries and Hebrew month names in the idea text. */
/** A weekend (סופ"ש) means a short trip: 2–3 nights. Read by code, not by AI. */
const WEEKEND = /סופ["״]?ש|סוף[\s-]*שבוע|weekend/i;
export const WEEKEND_NIGHTS = { min: 2, max: 3 };
export const nightsFromText = (idea: string | null) => (idea && WEEKEND.test(idea) ? WEEKEND_NIGHTS : null);

export function ideaHintsFromText(idea: string | null, packages: Pick<MatchPackage, "destination" | "country">[]): IdeaHints {
  if (!idea) return { destinations: [], months: [], style: null, nights: null, unknownPlaces: [] };
  const places = [...new Set(packages.flatMap((p) => [p.destination, p.country]))];
  const destinations = places.filter((p) => idea.includes(p));
  const months = MONTHS.flatMap((m, i) => (idea.includes(m) ? [i + 1] : []));
  // "מרץ" is also spelled "מרס".
  if (idea.includes("מרס") && !months.includes(3)) months.push(3);
  return { destinations, months, style: null, nights: nightsFromText(idea), unknownPlaces: [] };
}

/** Validates the idea hints Gemini returned. Anything unknown is dropped. */
export function cleanAiHints(
  raw: unknown,
  packages: Pick<MatchPackage, "destination" | "country">[],
  idea: string,
): IdeaHints | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const places = new Set(packages.flatMap((p) => [p.destination, p.country]));
  const destinations = Array.isArray(r.destinations)
    ? [...new Set(r.destinations.filter((d): d is string => typeof d === "string" && places.has(d)))]
    : [];
  const months = Array.isArray(r.months)
    ? [...new Set(r.months.filter((m): m is number => Number.isInteger(m) && m >= 1 && m <= 12))]
    : [];
  const style =
    typeof r.style === "string" && r.style.trim().length > 0 && r.style.trim().length <= 30 && !/[<>{}]/.test(r.style)
      ? r.style.trim()
      : null;
  // Places we have no packages for: kept only if the idea really says them, word for word.
  const unknownPlaces = Array.isArray(r.other_places)
    ? [
        ...new Set(
          r.other_places.filter(
            (p): p is string =>
              typeof p === "string" && p.trim().length >= 2 && p.trim().length <= 30 && !places.has(p.trim()) && idea.includes(p.trim()),
          ),
        ),
      ].map((p) => p.trim()).slice(0, 3)
    : [];
  return { destinations, months, style, nights: nightsFromText(idea), unknownPlaces };
}

// ============ Why the idea did not win ============

const nightsText = (n: { min: number; max: number }) => `${n.min}–${n.max} לילות`;

/** Who a package leaves out, and why: "לא מסתדר לדנה בגלל התאריכים". */
function outText(f: PackageFit, nameOf: NameOf) {
  return (
    ["dates", "budget", "both"] as const
  )
    .map((reason) => ({ reason, names: f.out.filter((o) => o.reason === reason).map((o) => nameOf(o.userId)) }))
    .filter((g) => g.names.length > 0)
    .map((g) => `${joinNames(g.names, "ל")} בגלל ${REASON_TEXT[g.reason]}`)
    .join(", ו");
}

/** Why a group of packages (one place, or one length) lost to the best one. Facts from the matching only. */
function whyNot(label: string, group: MatchPackage[], best: Suggestion, members: MatchMember[], hints: IdeaHints, nameOf: NameOf, none: string) {
  if (group.length === 0) return `${label}: ${none}`;
  const top = group.map((p) => fitPackage(p, members, hints)).sort(compareFits)[0];
  if (top.fits.length === 0) {
    const reasons = new Set(top.out.map((o) => o.reason));
    const why = reasons.size === 1 && reasons.has("dates")
      ? "אין חבילה בתאריכים שמישהו מכם פנוי בהם"
      : reasons.size === 1 && reasons.has("budget")
        ? "גם החבילה הכי זולה מעל התקציב של כולם"
        : `אין חבילה שמסתדרת למישהו (${outText(top, nameOf)})`;
    return `${label}: ${why}.`;
  }
  if (top.fits.length < best.fits.length) {
    return `${label}: החבילה הכי טובה (${dateRange(top.pkg)}) מתאימה ל-${top.fits.length} מתוך ${members.length}, ו${best.pkg.destination} ל-${best.fits.length}. לא מסתדר ${outText(top, nameOf)}.`;
  }
  // Same number of friends: say which tie-breaker (see compareFits) put the best one first.
  const edge =
    best.ideaScore > top.ideaScore
      ? "מתאימה יותר לשאר הרעיון (החודש או האורך)"
      : best.inRange > top.inRange
        ? "בתוך טווח התקציב של יותר חברים"
        : best.pkg.price < top.pkg.price
          ? `זולה יותר, בערך ב-${formatShekels(top.pkg.price - best.pkg.price)} לאדם`
          : "יוצאת מוקדם יותר";
  return `${label}: מתאים לאותו מספר חברים, אבל ${best.pkg.destination} ${edge}.`;
}

/**
 * Short notes, written by code, for when the idea names a place or a length and the
 * best suggestion is something else: "ברצלונה לא נכנסה: אין חבילה בתאריכים...".
 */
export function ideaNotes(
  hints: IdeaHints,
  best: Suggestion | undefined,
  packages: MatchPackage[],
  members: MatchMember[],
  nameOf: NameOf,
): string[] {
  if (!best) return [];
  const notes = hints.unknownPlaces.map((p) => `${p} לא נכנסה: אין לנו כרגע חבילות לשם.`);
  if (!hints.destinations.some((d) => matchesPlace(best.pkg, d))) {
    // A country is left out when the idea also names one of its cities (ברצלונה covers ספרד).
    const places = hints.destinations.filter(
      (d) => !hints.destinations.some((o) => o !== d && packages.some((p) => p.destination === o && p.country === d)),
    );
    for (const d of places.slice(0, 3)) {
      notes.push(whyNot(`${d} לא נכנסה`, packages.filter((p) => matchesPlace(p, d)), best, members, hints, nameOf, "אין לנו כרגע חבילות לשם."));
    }
  }
  const n = hints.nights;
  if (n && (nightsOf(best.pkg) < n.min || nightsOf(best.pkg) > n.max)) {
    const short = packages.filter((p) => nightsOf(p) >= n.min && nightsOf(p) <= n.max);
    notes.push(
      whyNot(
        `טיול של ${nightsText(n)} לא נכנס`,
        short,
        best,
        members,
        hints,
        nameOf,
        `אין לנו כרגע חבילות של ${nightsText(n)}, אז מוצג טיול של ${nightsOf(best.pkg)} לילות.`,
      ),
    );
  }
  return notes;
}
