// Availability chart: a row per member, green bars on the days they are free
// (only from the windows they filled in), and a top row that gets darker the
// more members are free on that day. Time runs right to left, like the page.
import { shortDate } from "@/lib/explain";

export type AvailabilityRow = {
  id: string;
  name: string;
  windows: { start: string; end: string }[]; // YYYY-MM-DD, inclusive
};

const DAY = 86_400_000;
const dayNum = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / DAY;
const isoOf = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
const MONTHS = ["ינו׳", "פבר׳", "מרץ", "אפר׳", "מאי", "יוני", "יולי", "אוג׳", "ספט׳", "אוק׳", "נוב׳", "דצמ׳"];

/** Consecutive days with the same count, merged: [{from, to, count}]. */
function overlapRuns(rows: AvailabilityRow[], first: number, last: number) {
  const counts = new Array(last - first + 1).fill(0);
  for (const r of rows) {
    // A member counts once per day even if two of their windows overlap.
    const days = new Set<number>();
    for (const w of r.windows) for (let d = dayNum(w.start); d <= dayNum(w.end); d++) days.add(d);
    for (const d of days) counts[d - first]++;
  }
  const runs: { from: number; to: number; count: number }[] = [];
  counts.forEach((count, i) => {
    const prev = runs[runs.length - 1];
    if (prev && prev.count === count && prev.to === first + i - 1) prev.to = first + i;
    else runs.push({ from: first + i, to: first + i, count });
  });
  return runs;
}

export function AvailabilityChart({ rows }: { rows: AvailabilityRow[] }) {
  const filled = rows.filter((r) => r.windows.length > 0);
  if (filled.length === 0) return null;

  const all = filled.flatMap((r) => r.windows);
  const first = Math.min(...all.map((w) => dayNum(w.start)));
  const last = Math.max(...all.map((w) => dayNum(w.end)));
  const span = last - first + 1;
  // Position of a day on the track, from the start (right) edge, in %.
  const at = (d: number) => ((d - first) / span) * 100;
  const width = (from: number, to: number) => ((to - from + 1) / span) * 100;

  const runs = overlapRuns(filled, first, last);
  const top = Math.max(...runs.map((r) => r.count));
  const bestRuns = runs.filter((r) => r.count === top);

  // Month boundaries inside the range, for the axis.
  const ticks: { day: number; label: string }[] = [];
  const firstDate = new Date(first * DAY);
  for (let m = new Date(Date.UTC(firstDate.getUTCFullYear(), firstDate.getUTCMonth() + 1, 1)); m.getTime() / DAY <= last; m.setUTCMonth(m.getUTCMonth() + 1)) {
    ticks.push({ day: m.getTime() / DAY, label: MONTHS[m.getUTCMonth()] });
  }

  const range = (from: number, to: number) => `${shortDate(isoOf(from))}–${shortDate(isoOf(to))}`;

  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="text-slate-700">
        {top === filled.length ? (
          <>כולם ({top}) פנויים יחד ב-{bestRuns.map((r) => range(r.from, r.to)).join(", ")}</>
        ) : (
          <>
            הכי הרבה פנויים יחד: {top} מתוך {filled.length}, ב-{bestRuns.slice(0, 3).map((r) => range(r.from, r.to)).join(", ")}
            {bestRuns.length > 3 && " ועוד"}
          </>
        )}
      </figcaption>

      <div className="grid grid-cols-[5.5rem_1fr] items-center gap-x-3 gap-y-1.5 sm:grid-cols-[8rem_1fr]" aria-hidden>
        {/* Axis: first and last day, month starts in between. */}
        <span />
        <div className="relative h-5 text-xs text-slate-500">
          <span className="absolute start-0">{shortDate(isoOf(first))}</span>
          {/* Month names, except next to the first/last date labels where they'd overlap. */}
          {ticks.filter((t) => at(t.day) > 12 && at(t.day) < 88).map((t) => (
            <span key={t.day} className="absolute -translate-x-1/2 rtl:translate-x-1/2" style={{ insetInlineStart: `${at(t.day)}%` }}>
              {t.label}
            </span>
          ))}
          <span className="absolute end-0">{shortDate(isoOf(last))}</span>
        </div>

        <span className="text-sm font-semibold text-emerald-900">כמה פנויים</span>
        <div className="relative h-7 overflow-hidden rounded-md bg-slate-100">
          {runs
            .filter((r) => r.count > 0)
            .map((r) => (
              <div
                key={r.from}
                title={`${r.count} מתוך ${filled.length} פנויים, ${range(r.from, r.to)}`}
                className={`absolute inset-y-0 ${r.count === filled.length ? "bg-emerald-800" : "bg-emerald-600"}`}
                style={{ insetInlineStart: `${at(r.from)}%`, width: `${width(r.from, r.to)}%`, opacity: 0.2 + (0.8 * r.count) / filled.length }}
              />
            ))}
        </div>

        {filled.map((r) => (
          <Row key={r.id} row={r} at={at} width={width} ticks={ticks} />
        ))}
      </div>

      {/* The same information as text, for screen readers. */}
      <ul className="sr-only">
        {filled.map((r) => (
          <li key={r.id}>
            {r.name}: {r.windows.map((w) => range(dayNum(w.start), dayNum(w.end))).join(", ")}
          </li>
        ))}
      </ul>

      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500" aria-hidden>
        <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-5 rounded-sm bg-emerald-500" /> פנוי</span>
        <span className="flex items-center gap-1.5"><span className="inline-block h-3 w-5 rounded-sm bg-emerald-800" /> כולם פנויים</span>
        <span>ככל שהשורה העליונה כהה יותר, יותר חברים פנויים</span>
      </p>
    </figure>
  );
}

function Row({
  row,
  at,
  width,
  ticks,
}: {
  row: AvailabilityRow;
  at: (d: number) => number;
  width: (from: number, to: number) => number;
  ticks: { day: number }[];
}) {
  return (
    <>
      <span className="truncate text-sm" title={row.name}>{row.name}</span>
      <div className="relative h-6 rounded-md bg-slate-100">
        {ticks.map((t) => (
          <div key={t.day} className="absolute inset-y-0 w-px bg-slate-300" style={{ insetInlineStart: `${at(t.day)}%` }} />
        ))}
        {row.windows.map((w) => {
          const from = dayNum(w.start);
          const to = dayNum(w.end);
          return (
            <div
              key={w.start + w.end}
              title={`${shortDate(w.start)}–${shortDate(w.end)}`}
              className="absolute inset-y-1 rounded bg-emerald-500"
              style={{ insetInlineStart: `${at(from)}%`, width: `${width(from, to)}%` }}
            />
          );
        })}
      </div>
    </>
  );
}
