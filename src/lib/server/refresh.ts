// The weekly price refresh: real flight + hotel prices for the packages table.
//
// Each run refreshes half of the destinations (the other half next week). For each one:
// - 1 Ignav request (cheapest dates): the 2 cheapest departure dates in a 31-day window,
//   at least a week apart. The window moves between the next ~4 months, so over time
//   every destination has packages in different months.
// - 1 SerpApi search per date: the cheapest good hotel for those exact nights.
// Same destination + dates = the same package (its votes are kept).
import type { Json } from "../database.types";
import { DESTINATIONS, NIGHTS, PEOPLE_PER_ROOM, type Destination } from "./destinations";
import { anonClient, cleanupPackages, countRequests, monthKey, upsertPackages } from "./serverDb";
import {
  ApiError,
  cheapestDates,
  cheapestGoodHotel,
  googleFlightsLink,
  googleHotelsLink,
  IGNAV_STOP_AT,
  SERPAPI_KEEP,
  serpapiSearchesLeft,
} from "./travel";

const DAY = 86_400_000;
const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);
const DATES_PER_DESTINATION = 2;
const MIN_GAP_DAYS = 7;
const MONTH_SLOTS = 4;
const FIRST_DAYS_AHEAD = 21;

export type RefreshReport = {
  destinations: number;
  saved: number;
  skipped: { destination: string; reason: string }[];
  requests: { ignav: number; serpapi: number };
  left: { ignav: number; serpapiThisMonth: number };
  cleanup: { past: number; test: number } | null;
  stoppedEarly: string | null;
};

/** The 2 cheapest dates, at least a week apart. */
export function pickDates<T extends { depart: string; price: number }>(dates: T[], count = DATES_PER_DESTINATION): T[] {
  const sorted = [...dates].sort((a, b) => a.price - b.price || a.depart.localeCompare(b.depart));
  const picked: T[] = [];
  for (const d of sorted) {
    if (picked.length >= count) break;
    const far = picked.every((p) => Math.abs(Date.parse(p.depart) - Date.parse(d.depart)) >= MIN_GAP_DAYS * DAY);
    if (far) picked.push(d);
  }
  return picked;
}

/** Which destinations this run refreshes, and the date window of each. */
export function plan(now: number, all: boolean) {
  const week = Math.floor(now / (7 * DAY));
  return DESTINATIONS.map((d, i) => ({ d, i }))
    .filter(({ i }) => all || i % 2 === week % 2)
    .map(({ d, i }) => {
      const slot = (Math.floor(week / 2) + i) % MONTH_SLOTS;
      const start = now + (FIRST_DAYS_AHEAD + slot * 30) * DAY;
      return { dest: d, start: isoDay(start), end: isoDay(start + 30 * DAY) };
    });
}

export async function refreshPackages({ all = false } = {}): Promise<RefreshReport> {
  const client = anonClient();
  if (!client) throw new Error("Supabase is not configured");
  const now = Date.now();
  const checkedAt = new Date(now).toISOString();

  // How many requests this run may use.
  const ignavUsed = await countRequests(client, "ignav", "total", 0);
  let ignavLeft = Math.max(IGNAV_STOP_AT - ignavUsed, 0);
  let serpLeft = Math.max((await serpapiSearchesLeft()) - SERPAPI_KEEP, 0);
  const report: RefreshReport = {
    destinations: 0,
    saved: 0,
    skipped: [],
    requests: { ignav: 0, serpapi: 0 },
    left: { ignav: 0, serpapiThisMonth: 0 },
    cleanup: null,
    stoppedEarly: null,
  };
  const rows: Record<string, Json>[] = [];

  async function one({ dest, start, end }: { dest: Destination; start: string; end: string }) {
    if (ignavLeft <= 0) {
      report.stoppedEarly ??= `Ignav: reached ${IGNAV_STOP_AT} of 1,000 requests`;
      report.skipped.push({ destination: dest.destination, reason: "Ignav limit" });
      return;
    }
    ignavLeft--; // reserved before the await, so parallel work never goes over
    let dates;
    try {
      dates = await cheapestDates(dest.code, start, end, NIGHTS);
      report.requests.ignav++;
      await countRequests(client!, "ignav", "total", 1);
    } catch (e) {
      ignavLeft++;
      if (e instanceof ApiError && e.status === 402) {
        ignavLeft = 0;
        report.stoppedEarly = "Ignav: the free requests are used up";
      }
      report.skipped.push({ destination: dest.destination, reason: `flights: ${(e as Error).message}` });
      return;
    }
    report.destinations++;
    const picked = pickDates(dates);
    if (picked.length === 0) report.skipped.push({ destination: dest.destination, reason: "no flight prices in the window" });

    for (const f of picked) {
      if (serpLeft <= 0) {
        report.stoppedEarly ??= `SerpApi: keeping the last ${SERPAPI_KEEP} searches of the month`;
        report.skipped.push({ destination: `${dest.destination} ${f.depart}`, reason: "SerpApi limit" });
        continue;
      }
      serpLeft--;
      let hotel;
      try {
        hotel = await cheapestGoodHotel(dest.hotelQuery, f.depart, f.ret);
        report.requests.serpapi++;
        await countRequests(client!, "serpapi", monthKey(), 1);
      } catch (e) {
        serpLeft++;
        report.skipped.push({ destination: `${dest.destination} ${f.depart}`, reason: `hotel: ${(e as Error).message}` });
        continue;
      }
      if (!hotel) {
        report.skipped.push({ destination: `${dest.destination} ${f.depart}`, reason: "no hotel rated 4+" });
        continue;
      }
      rows.push({
        destination: dest.destination,
        country: dest.country,
        destination_code: dest.code,
        depart_date: f.depart,
        return_date: f.ret,
        flight_price: Math.round(f.price),
        hotel_price: Math.round(hotel.total / PEOPLE_PER_ROOM),
        hotel_name: hotel.name,
        hotel_rating: hotel.rating,
        hotel_token: hotel.token,
        hotel_link: hotel.link ?? googleHotelsLink(hotel.name, dest.hotelQuery),
        flight_link: googleFlightsLink(dest.code, f.depart, f.ret),
        price_checked_at: checkedAt,
      });
    }
  }

  // A few destinations at a time.
  const queue = plan(now, all);
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let job = queue.shift(); job; job = queue.shift()) await one(job);
    }),
  );

  if (rows.length > 0) report.saved = await upsertPackages(client, rows);
  report.cleanup = await cleanupPackages(client);
  report.left = {
    ignav: Math.max(1000 - (await countRequests(client, "ignav", "total", 0)), 0),
    serpapiThisMonth: await serpapiSearchesLeft(),
  };
  return report;
}
