// Real prices: flights from Ignav, hotels from SerpApi (Google Hotels). Server only.
// Keys: IGNAV_API_KEY, SERPAPI_API_KEY (never NEXT_PUBLIC_). Prices in shekels.
//
// Free limits:
// - Ignav: 1,000 requests in total, once (not monthly). Only successful requests count.
//   We stop at IGNAV_STOP_AT, keeping the rest for live checks at decision time.
// - SerpApi: 250 searches a month. We stop when fewer than SERPAPI_KEEP are left.
import { ORIGIN } from "./destinations";

export const IGNAV_LIMIT = 1000;
export const IGNAV_STOP_AT = 850;
export const SERPAPI_KEEP = 40;

export class ApiError extends Error {
  constructor(public provider: "ignav" | "serpapi", public status: number, public code: string, message: string) {
    super(`${provider} ${status} ${code}: ${message}`);
  }
}

// ============ Ignav ============

export const ignavEnabled = () => Boolean(process.env.IGNAV_API_KEY);

async function ignav<T>(path: string, body: object): Promise<T> {
  const key = process.env.IGNAV_API_KEY;
  if (!key) throw new ApiError("ignav", 0, "no_key", "IGNAV_API_KEY is not set");
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`https://ignav.com/api${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Api-Key": key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25_000),
      cache: "no-store",
    });
    const json = await res.json().catch(() => null);
    if (res.ok) return json as T;
    const err = (json as { error?: { code?: string; message?: string } } | null)?.error;
    if (res.status === 503 && attempt === 0) {
      await new Promise((r) => setTimeout(r, 1500));
      continue;
    }
    throw new ApiError("ignav", res.status, err?.code ?? "error", err?.message ?? res.statusText);
  }
}

type Money = { amount: number; currency: string } | null;

/** The cheapest round trip for each departure date in a range (up to 31 dates). One request. */
export async function cheapestDates(destination: string, start: string, end: string, stayDays: number) {
  const r = await ignav<{ dates: { departure_date: string; return_date: string; price: Money; status: string }[] }>(
    "/fares/cheapest-dates",
    { origin: ORIGIN, destination, departure_date_range: { start, end }, stay_days: stayDays, market: "IL" },
  );
  return (r.dates ?? [])
    .filter((d) => d.status === "priced" && d.price && d.price.currency === "ILS" && d.price.amount > 0)
    .map((d) => ({ depart: d.departure_date, ret: d.return_date, price: d.price!.amount }));
}

type Segment = {
  marketing_carrier_code?: string;
  flight_number?: string | number;
  departure_airport?: string;
  arrival_airport?: string;
  departure_time_local?: string;
  arrival_time_local?: string;
};
type Leg = { carrier?: string; duration_minutes?: number; segments?: Segment[] };
type Itinerary = { price: Money; ignav_id?: string; outbound?: Leg; inbound?: Leg };

export type FlightLeg = { carrier: string; flights: string[]; from: string; to: string; departs: string; arrives: string; stops: number };
export type FlightInfo = { outbound: FlightLeg; inbound: FlightLeg; ignavId: string | null };

function leg(l: Leg | undefined): FlightLeg {
  const segs = l?.segments ?? [];
  return {
    carrier: l?.carrier ?? "",
    flights: segs.map((s) => `${s.marketing_carrier_code ?? ""}${s.flight_number ?? ""}`).filter(Boolean),
    from: segs[0]?.departure_airport ?? "",
    to: segs[segs.length - 1]?.arrival_airport ?? "",
    departs: segs[0]?.departure_time_local ?? "",
    arrives: segs[segs.length - 1]?.arrival_time_local ?? "",
    stops: Math.max(segs.length - 1, 0),
  };
}

/** The cheapest round trip now, for exact dates. One request. */
export async function cheapestRoundTrip(destination: string, depart: string, ret: string) {
  const r = await ignav<{ itineraries: Itinerary[] }>("/fares/round-trip", {
    origin: ORIGIN,
    destination,
    departure_date: depart,
    return_date: ret,
    market: "IL",
    adults: 1,
  });
  const priced = (r.itineraries ?? []).filter((i) => i.price && i.price.currency === "ILS" && i.price.amount > 0);
  if (priced.length === 0) return null;
  const best = priced.reduce((a, b) => (b.price!.amount < a.price!.amount ? b : a));
  const info: FlightInfo = { outbound: leg(best.outbound), inbound: leg(best.inbound), ignavId: best.ignav_id ?? null };
  return { price: best.price!.amount, info };
}

/**
 * A booking link for that exact flight (from a search we just did). One request;
 * an itinerary that expired returns 404, which is free, and then null.
 */
export async function flightBookingLink(ignavId: string): Promise<string | null> {
  type Link = { url?: string; specificity?: string; price?: Money };
  try {
    const r = await ignav<{ booking_options?: { links?: Link[] }[] }>("/fares/booking-links", { ignav_id: ignavId });
    const links = (r.booking_options ?? []).flatMap((o) => o.links ?? []).filter((l) => l.url?.startsWith("https://"));
    const exact = links.filter((l) => l.specificity === "exact_flight");
    const pool = exact.length > 0 ? exact : links;
    if (pool.length === 0) return null;
    pool.sort((a, b) => (a.price?.amount ?? Infinity) - (b.price?.amount ?? Infinity));
    return pool[0].url!;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

/** Google Flights search for the same route and dates (free, no API). */
export const googleFlightsLink = (destination: string, depart: string, ret: string) =>
  `https://www.google.com/travel/flights?hl=he&curr=ILS&q=${encodeURIComponent(
    `Flights from ${ORIGIN} to ${destination} on ${depart} through ${ret}`,
  )}`;

// ============ SerpApi (Google Hotels) ============

export const serpapiEnabled = () => Boolean(process.env.SERPAPI_API_KEY);

/** Searches left this month. Free (does not count as a search). */
export async function serpapiSearchesLeft(): Promise<number> {
  const key = process.env.SERPAPI_API_KEY;
  if (!key) throw new ApiError("serpapi", 0, "no_key", "SERPAPI_API_KEY is not set");
  const res = await fetch(`https://serpapi.com/account.json?api_key=${encodeURIComponent(key)}`, {
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => null)) as { plan_searches_left?: number; total_searches_left?: number; error?: string } | null;
  if (!res.ok || !json) throw new ApiError("serpapi", res.status, "account", json?.error ?? res.statusText);
  return json.total_searches_left ?? json.plan_searches_left ?? 0;
}

type Rate = { extracted_lowest?: number } | undefined;
type Property = {
  type?: string;
  name?: string;
  link?: string;
  property_token?: string;
  overall_rating?: number;
  extracted_hotel_class?: number;
  total_rate?: Rate;
  rate_per_night?: Rate;
  prices?: { source?: string; link?: string; total_rate?: Rate }[];
  featured_prices?: { source?: string; link?: string; total_rate?: Rate }[];
  error?: string;
};

async function serpapi<T>(params: Record<string, string>): Promise<T> {
  const key = process.env.SERPAPI_API_KEY;
  if (!key) throw new ApiError("serpapi", 0, "no_key", "SERPAPI_API_KEY is not set");
  const q = new URLSearchParams({ engine: "google_hotels", adults: "2", currency: "ILS", gl: "il", hl: "en", ...params });
  const res = await fetch(`https://serpapi.com/search.json?${q}&api_key=${encodeURIComponent(key)}`, {
    signal: AbortSignal.timeout(30_000),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !json || json.error) throw new ApiError("serpapi", res.status, "error", json?.error ?? res.statusText);
  return json;
}

export type Hotel = { name: string; rating: number; token: string; link: string | null; total: number };

const NOT_A_HOTEL = /hostel|hostal|dorm|backpack|capsule/i;

/** The cheapest hotel rated 4+ (3 stars or more, no hostels) for 2 adults. One search. */
export async function cheapestGoodHotel(query: string, checkIn: string, checkOut: string): Promise<Hotel | null> {
  const r = await serpapi<{ properties?: Property[] }>({
    q: `${query} hotels`,
    check_in_date: checkIn,
    check_out_date: checkOut,
    sort_by: "3", // lowest price
    rating: "8", // 4.0+
    hotel_class: "3,4,5",
  });
  const good = (r.properties ?? []).filter(
    (p) =>
      p.type === "hotel" &&
      p.name &&
      !NOT_A_HOTEL.test(p.name) &&
      p.property_token &&
      (p.overall_rating ?? 0) >= 4 &&
      (p.extracted_hotel_class ?? 0) >= 3 &&
      (p.total_rate?.extracted_lowest ?? 0) > 0,
  );
  if (good.length === 0) return null;
  const best = good.reduce((a, b) => (b.total_rate!.extracted_lowest! < a.total_rate!.extracted_lowest! ? b : a));
  return {
    name: best.name!,
    rating: Math.round(best.overall_rating! * 10) / 10,
    token: best.property_token!,
    link: best.link?.startsWith("https://") ? best.link : null,
    total: best.total_rate!.extracted_lowest!,
  };
}

/** The same hotel (by its token), now. One search. Returns the room total and a booking link. */
export async function sameHotelNow(query: string, token: string, checkIn: string, checkOut: string) {
  const r = await serpapi<Property>({ q: `${query} hotels`, check_in_date: checkIn, check_out_date: checkOut, property_token: token });
  const total = r.total_rate?.extracted_lowest;
  if (!total || total <= 0) return null;
  const offers = [...(r.featured_prices ?? []), ...(r.prices ?? [])].filter((p) => p.link?.startsWith("https://"));
  const cheapest = offers
    .filter((p) => (p.total_rate?.extracted_lowest ?? 0) > 0)
    .sort((a, b) => a.total_rate!.extracted_lowest! - b.total_rate!.extracted_lowest!)[0];
  return {
    total,
    link: (r.link?.startsWith("https://") ? r.link : null) ?? cheapest?.link ?? null,
  };
}

/** Google Hotels search for the hotel by name (free, no API). */
export const googleHotelsLink = (hotelName: string, query: string) =>
  `https://www.google.com/travel/search?hl=he&gl=il&curr=ILS&q=${encodeURIComponent(`${hotelName}, ${query}`)}`;
