// The matching engine. Plain code, no AI: who fits each package, the best
// package, and 2–3 alternatives with the trade-off spelled out.
// Prices are per person, for the whole trip (flight + hotel), in shekels.

export type MatchPackage = {
  id: number;
  destination: string;
  country: string;
  depart_date: string; // YYYY-MM-DD
  return_date: string;
  price: number;
  price_checked_at: string; // YYYY-MM-DD, in Israel
  is_test: boolean;
};

export type MatchMember = {
  userId: string;
  name: string;
  budgetMin: number;
  budgetMax: number;
  windows: { start: string; end: string }[];
};

/** What the trip's initial idea says, to order the suggestions (never to rule a package out). */
export type IdeaHints = {
  destinations: string[]; // package destinations or countries that fit the idea
  months: number[]; // 1–12
  style: string | null; // e.g. "בטן-גב", shown as-is
  nights: { min: number; max: number } | null; // preferred length, e.g. 2–3 for a weekend
  unknownPlaces: string[]; // places the idea names that we have no packages for
};

export const NO_HINTS: IdeaHints = { destinations: [], months: [], style: null, nights: null, unknownPlaces: [] };

export type OutReason = "dates" | "budget" | "both";

export type PackageFit = {
  pkg: MatchPackage;
  fits: string[]; // userIds, in member order
  out: { userId: string; reason: OutReason }[];
  nearLimit: string[]; // userIds who fit, with the price within 5% under their max
  inRange: number; // fitting members whose min ≤ price (min is for ordering only)
  ideaScore: number;
};

export type Comparison = {
  dayShift: number; // departure vs the best package, in days (negative = earlier)
  lengthDiff: number; // nights vs the best package
  priceDiff: number; // price minus the best package's price
  sameDestination: boolean;
  gained: string[]; // fit here but not in the best package
  lost: string[]; // fit in the best package but not here
};

export type Suggestion = PackageFit & { kind: "best" | "alternative"; comparison: Comparison | null };

export const NEAR_LIMIT = 0.05;
export const MAX_ALTERNATIVES = 3;

const DAY = 24 * 60 * 60 * 1000;
const toDay = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / DAY;

/** Days from a to b (b − a). */
export function daysBetween(a: string, b: string) {
  return Math.round(toDay(b) - toDay(a));
}

/** The whole package (departure to return) is inside one of the member's windows. */
export function datesFit(pkg: MatchPackage, m: MatchMember) {
  return m.windows.some((w) => w.start <= pkg.depart_date && pkg.return_date <= w.end);
}

export const nightsOf = (pkg: Pick<MatchPackage, "depart_date" | "return_date">) => daysBetween(pkg.depart_date, pkg.return_date);

export const matchesPlace = (pkg: Pick<MatchPackage, "destination" | "country">, place: string) =>
  place === pkg.destination || place === pkg.country;

export function ideaScore(pkg: MatchPackage, hints: IdeaHints) {
  let score = 0;
  if (hints.destinations.some((d) => matchesPlace(pkg, d))) score += 2;
  if (hints.months.includes(+pkg.depart_date.slice(5, 7))) score += 1;
  if (hints.nights && nightsOf(pkg) >= hints.nights.min && nightsOf(pkg) <= hints.nights.max) score += 1;
  return score;
}

export function fitPackage(pkg: MatchPackage, members: MatchMember[], hints: IdeaHints): PackageFit {
  const fits: string[] = [];
  const out: PackageFit["out"] = [];
  const nearLimit: string[] = [];
  let inRange = 0;
  for (const m of members) {
    const dates = datesFit(pkg, m);
    const budget = pkg.price <= m.budgetMax; // the max is a hard limit
    if (dates && budget) {
      fits.push(m.userId);
      if (pkg.price >= m.budgetMax * (1 - NEAR_LIMIT)) nearLimit.push(m.userId);
      if (pkg.price >= m.budgetMin) inRange++;
    } else {
      out.push({ userId: m.userId, reason: !dates && !budget ? "both" : !dates ? "dates" : "budget" });
    }
  }
  return { pkg, fits, out, nearLimit, inRange, ideaScore: ideaScore(pkg, hints) };
}

/** Best first: most members, then the idea, then within budget ranges, then cheaper, then earlier. */
export function compareFits(a: PackageFit, b: PackageFit) {
  return (
    b.fits.length - a.fits.length ||
    b.ideaScore - a.ideaScore ||
    b.inRange - a.inRange ||
    a.pkg.price - b.pkg.price ||
    a.pkg.depart_date.localeCompare(b.pkg.depart_date) ||
    a.pkg.id - b.pkg.id
  );
}

export function compareTo(best: PackageFit, other: PackageFit): Comparison {
  const bestSet = new Set(best.fits);
  const otherSet = new Set(other.fits);
  return {
    dayShift: daysBetween(best.pkg.depart_date, other.pkg.depart_date),
    lengthDiff:
      daysBetween(other.pkg.depart_date, other.pkg.return_date) - daysBetween(best.pkg.depart_date, best.pkg.return_date),
    priceDiff: other.pkg.price - best.pkg.price,
    sameDestination: best.pkg.destination === other.pkg.destination,
    gained: other.fits.filter((id) => !bestSet.has(id)),
    lost: best.fits.filter((id) => !otherSet.has(id)),
  };
}

/**
 * The board: the best package and up to 3 alternatives. Only members who filled
 * in their constraints count. Packages nobody fits are left out. Alternatives
 * that bring in someone the best package leaves out come first.
 */
export function buildSuggestions(packages: MatchPackage[], members: MatchMember[], hints: IdeaHints = NO_HINTS): Suggestion[] {
  if (members.length === 0) return [];
  const ranked = packages
    .map((p) => fitPackage(p, members, hints))
    .filter((f) => f.fits.length > 0)
    .sort(compareFits);
  if (ranked.length === 0) return [];

  const [best, ...rest] = ranked;
  const withComparison = rest.map((f) => ({ ...f, comparison: compareTo(best, f) }));
  const bringsSomeoneIn = withComparison
    .filter((f) => f.comparison.gained.length > 0)
    .sort((a, b) => b.comparison.gained.length - a.comparison.gained.length || compareFits(a, b));
  const others = withComparison.filter((f) => f.comparison.gained.length === 0);
  const alternatives = [...bringsSomeoneIn, ...others].slice(0, MAX_ALTERNATIVES);

  return [
    { ...best, kind: "best", comparison: null },
    ...alternatives.map((f) => ({ ...f, kind: "alternative" as const })),
  ];
}
