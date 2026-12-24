// The decision screen on the server: the chosen package, checked live.
// - Flight: Ignav, the cheapest round trip now for the same route and dates.
// - Hotel: SerpApi, the same hotel (by its Google Hotels token) for the same nights.
// A check younger than 30 minutes is reused (it costs requests from the free limits).
// When an API fails, that part comes from the table, with the table's check time.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "../database.types";
import type { Decision, LiveCheck } from "../decision-types";
import { ideaHintsFromText, israelDate } from "../explain";
import { compareFits, daysBetween, fitPackage, type MatchMember, type MatchPackage } from "../matching";
import { DESTINATIONS, PEOPLE_PER_ROOM } from "./destinations";
import { countRequests, cronSecret, monthKey, saveLiveCheck } from "./serverDb";
import {
  cheapestRoundTrip,
  flightBookingLink,
  googleFlightsLink,
  googleHotelsLink,
  IGNAV_LIMIT,
  ignavEnabled,
  sameHotelNow,
  serpapiEnabled,
  serpapiSearchesLeft,
  type FlightInfo,
} from "./travel";

export const REUSE_MINUTES = 30;
/** Requests kept back at the very end, so a mistake never goes over a free limit. */
const IGNAV_MARGIN = 5;
const SERPAPI_MARGIN = 3;

type Client = SupabaseClient<Database>;
type PackageRow = Database["public"]["Tables"]["packages"]["Row"];

const hotelQueryOf = (code: string | null) => DESTINATIONS.find((d) => d.code === code)?.hotelQuery ?? null;

/** Check the package now. Never throws: a part that fails is null. */
async function checkNow(client: Client, pkg: PackageRow): Promise<LiveCheck & { ignavId: string | null }> {
  let flight: number | null = null;
  let flightInfo: FlightInfo | null = null;
  let hotel: number | null = null;
  let hotelUrl: string | null = null;

  const flightJob = (async () => {
    if (!ignavEnabled() || !pkg.destination_code) return;
    try {
      if ((await countRequests(client, "ignav", "total", 0)) >= IGNAV_LIMIT - IGNAV_MARGIN) return;
      const r = await cheapestRoundTrip(pkg.destination_code, pkg.depart_date, pkg.return_date);
      await countRequests(client, "ignav", "total", 1);
      if (r) {
        flight = Math.round(r.price);
        flightInfo = r.info;
      }
    } catch (e) {
      console.warn("Live flight check failed:", (e as Error).message);
    }
  })();

  const hotelJob = (async () => {
    const query = hotelQueryOf(pkg.destination_code);
    if (!serpapiEnabled() || !pkg.hotel_token || !query) return;
    try {
      if ((await serpapiSearchesLeft()) <= SERPAPI_MARGIN) return;
      const r = await sameHotelNow(query, pkg.hotel_token, pkg.depart_date, pkg.return_date);
      await countRequests(client, "serpapi", monthKey(), 1);
      if (r) {
        hotel = Math.round(r.total / PEOPLE_PER_ROOM);
        hotelUrl = r.link;
      }
    } catch (e) {
      console.warn("Live hotel check failed:", (e as Error).message);
    }
  })();

  await Promise.all([flightJob, hotelJob]);
  const status = flight !== null && hotel !== null ? "ok" : flight !== null || hotel !== null ? "partial" : "failed";
  const info = flightInfo as FlightInfo | null;
  return {
    status,
    checkedAt: new Date().toISOString(),
    flight,
    hotel,
    flightInfo: info && { outbound: info.outbound, inbound: info.inbound },
    hotelUrl,
    ignavId: info?.ignavId ?? null,
  };
}

type RecRow = Database["public"]["Tables"]["recommendations"]["Row"];

function fromSaved(rec: RecRow): LiveCheck {
  const info = rec.flight_info as { outbound?: unknown; inbound?: unknown } | null;
  return {
    status: (rec.check_status as LiveCheck["status"]) ?? "failed",
    checkedAt: rec.live_price_checked_at!,
    flight: rec.live_flight_price === null ? null : Number(rec.live_flight_price),
    hotel: rec.live_hotel_price === null ? null : Number(rec.live_hotel_price),
    flightInfo: info?.outbound ? (info as LiveCheck["flightInfo"]) : null,
    hotelUrl: rec.hotel_booking_url,
  };
}

const fresh = (rec: RecRow | null | undefined) =>
  !!rec?.live_price_checked_at &&
  rec.check_status !== "failed" &&
  Date.now() - Date.parse(rec.live_price_checked_at) < REUSE_MINUTES * 60_000;

export type DecisionResult = { status: 200; decision: Decision } | { status: 403 | 404; error: string };

export async function buildDecision(client: Client, tripId: string, userId: string): Promise<DecisionResult> {
  const { data: trip } = await client
    .from("trips")
    .select("id, name, initial_idea, organizer_id, chosen_package_id")
    .eq("id", tripId)
    .maybeSingle();
  if (!trip) return { status: 404, error: "trip not found" };

  const { data: memberRows } = await client
    .from("members")
    .select("user_id, budget_min, budget_max, filled_at, profile:profiles!members_user_id_fkey(display_name), windows:member_windows(start_date, end_date)")
    .eq("trip_id", tripId);
  const rows = memberRows ?? [];
  if (!rows.some((m) => m.user_id === userId)) return { status: 403, error: "not a member" };

  const isOrganizer = trip.organizer_id === userId;
  if (!trip.chosen_package_id) return { status: 200, decision: { tripName: trip.name, isOrganizer, chosen: null } };

  const [{ data: pkg }, { data: rec }, { data: others }] = await Promise.all([
    client.from("packages").select("*").eq("id", trip.chosen_package_id).maybeSingle(),
    client.from("recommendations").select("*").eq("trip_id", tripId).eq("package_id", trip.chosen_package_id).maybeSingle(),
    client
      .from("packages")
      .select("id, destination, country, depart_date, return_date, flight_price, hotel_price, price_checked_at, is_test")
      .gte("depart_date", israelDate(new Date().toISOString()))
      .neq("id", trip.chosen_package_id),
  ]);
  if (!pkg) return { status: 200, decision: { tripName: trip.name, isOrganizer, chosen: null } };

  const members: MatchMember[] = rows
    .filter((m) => m.filled_at && m.budget_min != null && m.budget_max != null)
    .map((m) => ({
      userId: m.user_id,
      name: m.profile?.display_name ?? "",
      budgetMin: Number(m.budget_min),
      budgetMax: Number(m.budget_max),
      windows: m.windows.map((w) => ({ start: w.start_date, end: w.end_date })),
    }));

  // Live check (or a recent one).
  let live: LiveCheck;
  if (fresh(rec)) {
    live = fromSaved(rec!);
  } else {
    const now = await checkNow(client, pkg);
    const { ignavId, ...check } = now;
    live = check;
    if (now.status !== "failed" && cronSecret()) {
      const tableFlight = Number(pkg.flight_price);
      const tableHotel = Number(pkg.hotel_price);
      const price = (now.flight ?? tableFlight) + (now.hotel ?? tableHotel);
      const saved: Json = {
        matching_count: members.filter((m) => fitPackage({ ...asMatch(pkg), price }, [m], NO_IDEA).fits.length > 0).length,
        live_price: price,
        live_flight_price: now.flight,
        live_hotel_price: now.hotel,
        checked_at: now.checkedAt,
        flight_info: now.flightInfo ? { ...now.flightInfo, ignavId } : null,
        flight_booking_url: null,
        hotel_booking_url: now.hotelUrl,
        check_status: now.status,
      };
      try {
        await saveLiveCheck(client, tripId, pkg.id, saved);
      } catch (e) {
        console.warn((e as Error).message);
      }
    }
  }

  const table = {
    price: Number(pkg.flight_price) + Number(pkg.hotel_price),
    flight: Number(pkg.flight_price),
    hotel: Number(pkg.hotel_price),
    checkedAt: pkg.price_checked_at,
    isTest: pkg.is_test,
  };
  const price = (live.flight ?? table.flight) + (live.hotel ?? table.hotel);
  const chosenMatch = { ...asMatch(pkg), price };
  const fit = fitPackage(chosenMatch, members, NO_IDEA);
  const names = new Map(members.map((m) => [m.userId, m.name]));
  const overMax = members
    .filter((m) => fit.out.some((o) => o.userId === m.userId && o.reason === "budget"))
    .map((m) => ({ userId: m.userId, name: m.name, max: m.budgetMax, rose: table.price <= m.budgetMax }));

  // The price rose above someone's max: suggest the next option (table prices).
  let alternative: NonNullable<Decision["chosen"]>["alternative"] = null;
  const rose = overMax.filter((o) => o.rose).map((o) => o.userId);
  if (rose.length > 0) {
    const hints = ideaHintsFromText(trip.initial_idea, others ?? []);
    const ranked = (others ?? [])
      .map((p) => fitPackage(asMatch(p), members, hints))
      .filter((f) => f.fits.length > 0)
      .sort(compareFits);
    const pick = ranked.find((f) => rose.every((id) => f.fits.includes(id))) ?? ranked.find((f) => rose.some((id) => f.fits.includes(id))) ?? ranked[0];
    if (pick) {
      const p = (others ?? []).find((o) => o.id === pick.pkg.id)!;
      alternative = {
        packageId: p.id,
        destination: p.destination,
        country: p.country,
        departDate: p.depart_date,
        returnDate: p.return_date,
        price: pick.pkg.price,
        checkedAt: p.price_checked_at,
        fitsCount: pick.fits.length,
        bringsBack: rose.filter((id) => pick.fits.includes(id)).map((id) => names.get(id) ?? ""),
      };
    }
  }

  const query = hotelQueryOf(pkg.destination_code);
  return {
    status: 200,
    decision: {
      tripName: trip.name,
      isOrganizer,
      chosen: {
        packageId: pkg.id,
        destination: pkg.destination,
        country: pkg.country,
        departDate: pkg.depart_date,
        returnDate: pkg.return_date,
        nights: daysBetween(pkg.depart_date, pkg.return_date),
        hotelName: pkg.hotel_name,
        hotelRating: pkg.hotel_rating === null ? null : Number(pkg.hotel_rating),
        table,
        live,
        price,
        flightLink: pkg.flight_link ?? (pkg.destination_code ? googleFlightsLink(pkg.destination_code, pkg.depart_date, pkg.return_date) : null),
        hotelLink: live.hotelUrl ?? pkg.hotel_link ?? (query && pkg.hotel_name ? googleHotelsLink(pkg.hotel_name, query) : null),
        fits: fit.fits,
        filledCount: members.length,
        overMax,
        alternative,
      },
    },
  };
}

const NO_IDEA = { destinations: [], months: [], style: null, nights: null, unknownPlaces: [] };

function asMatch(p: Pick<PackageRow, "id" | "destination" | "country" | "depart_date" | "return_date" | "flight_price" | "hotel_price" | "price_checked_at" | "is_test">): MatchPackage {
  return {
    id: p.id,
    destination: p.destination,
    country: p.country,
    depart_date: p.depart_date,
    return_date: p.return_date,
    price: Number(p.flight_price) + Number(p.hotel_price),
    price_checked_at: israelDate(p.price_checked_at),
    is_test: p.is_test,
  };
}

/**
 * The booking link for the exact flight of the last live check (one Ignav request,
 * only when someone clicks). Falls back to a search for the same route and dates.
 */
export async function flightLinkFor(client: Client, tripId: string, userId: string): Promise<{ status: 200; url: string; exact: boolean } | { status: 403 | 404; error: string }> {
  const { data: trip } = await client.from("trips").select("id, chosen_package_id").eq("id", tripId).maybeSingle();
  if (!trip) return { status: 404, error: "trip not found" };
  const { data: me } = await client.from("members").select("user_id").eq("trip_id", tripId).eq("user_id", userId).maybeSingle();
  if (!me) return { status: 403, error: "not a member" };
  if (!trip.chosen_package_id) return { status: 404, error: "no package chosen" };

  const [{ data: pkg }, { data: rec }] = await Promise.all([
    client.from("packages").select("*").eq("id", trip.chosen_package_id).maybeSingle(),
    client.from("recommendations").select("*").eq("trip_id", tripId).eq("package_id", trip.chosen_package_id).maybeSingle(),
  ]);
  if (!pkg) return { status: 404, error: "package not found" };
  const fallback = pkg.flight_link ?? (pkg.destination_code ? googleFlightsLink(pkg.destination_code, pkg.depart_date, pkg.return_date) : "https://www.google.com/travel/flights?hl=he");
  // A saved link belongs to the flight it was made for (linkedId); a newer check found
  // its own flight, so an older link is not reused.
  const info = rec?.flight_info as { ignavId?: string; linkedId?: string } | null;
  const ignavId = info?.ignavId;
  if (rec?.flight_booking_url && ignavId && info?.linkedId === ignavId && fresh(rec)) return { status: 200, url: rec.flight_booking_url, exact: true };

  if (!rec || !ignavId || !ignavEnabled() || !cronSecret() || !fresh(rec)) return { status: 200, url: fallback, exact: false };
  try {
    if ((await countRequests(client, "ignav", "total", 0)) >= IGNAV_LIMIT - IGNAV_MARGIN) return { status: 200, url: fallback, exact: false };
    const url = await flightBookingLink(ignavId);
    if (!url) return { status: 200, url: fallback, exact: false };
    await countRequests(client, "ignav", "total", 1);
    await saveLiveCheck(client, tripId, pkg.id, {
      matching_count: rec.matching_count,
      live_price: rec.live_price,
      live_flight_price: rec.live_flight_price,
      live_hotel_price: rec.live_hotel_price,
      checked_at: rec.live_price_checked_at,
      flight_info: { ...(info ?? {}), linkedId: ignavId },
      flight_booking_url: url,
      hotel_booking_url: rec.hotel_booking_url,
      check_status: rec.check_status,
    });
    return { status: 200, url, exact: true };
  } catch (e) {
    console.warn("Flight booking link failed:", (e as Error).message);
    return { status: 200, url: fallback, exact: false };
  }
}
