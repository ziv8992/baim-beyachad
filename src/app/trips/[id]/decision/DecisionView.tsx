"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Decision, FlightLegInfo } from "@/lib/decision-types";
import { checkedAtText, formatShekels, israelDate, israelTime, joinNames, shortDate } from "@/lib/explain";
import { useAuth } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { Button, buttonClass, Card, CardTitle, FormError, linkClass, Loading } from "@/components/ui";
import { Badge, InButton, PeopleLine } from "@/components/suggestions";

async function token() {
  const { data } = await db().auth.getSession();
  return data.session?.access_token ?? null;
}

async function fetchDecision(tripId: string): Promise<Decision | null> {
  const t = await token();
  if (!t) return null;
  const res = await fetch(`/api/trips/${tripId}/decision`, { method: "POST", headers: { Authorization: `Bearer ${t}` } });
  return res.ok ? res.json() : null;
}

/** Names of the trip's members, and who pressed "I'm in" on the chosen package. */
async function fetchPeople(tripId: string, packageId: number | null) {
  const client = db();
  const [{ data: members }, { data: votes }] = await Promise.all([
    client.from("members").select("user_id, profile:profiles!members_user_id_fkey(display_name)").eq("trip_id", tripId),
    packageId === null
      ? Promise.resolve({ data: [] as { user_id: string }[] })
      : client.from("votes").select("user_id").eq("trip_id", tripId).eq("package_id", packageId).eq("is_in", true),
  ]);
  return {
    names: Object.fromEntries((members ?? []).map((m) => [m.user_id, m.profile?.display_name ?? ""])) as Record<string, string>,
    inIds: (votes ?? []).map((v) => v.user_id),
  };
}

/** "נבדק ב-14:05", with the date when it was not today. */
function checkedWhen(iso: string) {
  const today = israelDate(new Date().toISOString());
  return israelDate(iso) === today ? `נבדק היום ב-${israelTime(iso)}` : `נבדק ב-${checkedAtText(iso)}`;
}

/** "06:10" from Ignav's local time ("2027-02-04T06:10:00" style). */
const clock = (local: string) => local.match(/T(\d{2}:\d{2})/)?.[1] ?? "";
const day = (local: string) => (local.length >= 10 ? shortDate(local.slice(0, 10)) : "");

function FlightLine({ label, leg }: { label: string; leg: FlightLegInfo }) {
  if (!leg.departs) return null;
  return (
    <p>
      <span className="font-semibold">{label}:</span> {leg.carrier}{" "}
      <span dir="ltr">{leg.flights.join(", ")}</span>, {day(leg.departs)} בשעה {clock(leg.departs)}, נוחתת ב-{clock(leg.arrives)}
      {leg.stops > 0 ? ` (${leg.stops === 1 ? "עצירה אחת" : `${leg.stops} עצירות`})` : " (ישירה)"}
    </p>
  );
}

export function DecisionView() {
  const { id } = useParams<{ id: string }>();
  const { profile } = useAuth();
  const router = useRouter();
  const [decision, setDecision] = useState<Decision | null | undefined>(undefined);
  const [people, setPeople] = useState<{ names: Record<string, string>; inIds: string[] }>({ names: {}, inIds: [] });
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const packageId = decision?.chosen?.packageId ?? null;

  useEffect(() => {
    let active = true;
    fetchDecision(id).then((d) => {
      if (active) setDecision(d);
    });
    return () => {
      active = false;
    };
  }, [id, reload]);

  // Live: the organizer changes the choice, someone presses "I'm in".
  useEffect(() => {
    let active = true;
    const client = db();
    const loadPeople = () =>
      fetchPeople(id, packageId).then((p) => {
        if (active) setPeople(p);
      });
    loadPeople();
    const channel = client
      .channel(`decision-${id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "trips", filter: `id=eq.${id}` }, () => setReload((k) => k + 1))
      .on("postgres_changes", { event: "*", schema: "public", table: "votes", filter: `trip_id=eq.${id}` }, loadPeople)
      .subscribe();
    return () => {
      active = false;
      client.removeChannel(channel);
    };
  }, [id, packageId]);

  if (decision === undefined || !profile) {
    return (
      <Card>
        <Loading />
        <p className="mt-2 text-sm text-slate-500">בודקים את המחיר עכשיו, זה לוקח כמה שניות.</p>
      </Card>
    );
  }
  if (decision === null) {
    return (
      <Card>
        <p className="mb-4">לא הצלחנו לטעון את מסך ההחלטה. אולי אין לך גישה לטיול הזה.</p>
        <Link href="/trips" className={linkClass}>חזרה לטיולים שלי</Link>
      </Card>
    );
  }

  const back = (
    <Link href={`/trips/${id}`} className={linkClass}>
      חזרה לדף הטיול
    </Link>
  );
  const c = decision.chosen;
  if (!c) {
    return (
      <Card>
        <h1 className="mb-2 text-2xl font-bold">{decision.tripName}</h1>
        <p className="mb-4 text-slate-700">עוד לא נבחרה חבילה. המארגנ/ת בוחר/ת אותה מלוח ההצעות.</p>
        {back}
      </Card>
    );
  }

  const myId = profile.id;
  const nameOf = (uid: string) => people.names[uid] ?? "";
  const dates = `${shortDate(c.departDate)}–${shortDate(c.returnDate)}.${c.returnDate.slice(0, 4)}`;
  const live = c.live;
  const rose = c.overMax.filter((o) => o.rose);
  const diff = Math.round(c.price - c.table.price);

  async function choose(packageId: number | null) {
    setBusy(true);
    setError("");
    const { error } = await db().rpc("choose_package", { p_trip_id: id, p_package_id: packageId });
    setBusy(false);
    if (error) {
      setError("לא הצלחנו לעדכן את הבחירה. נסו שוב.");
      return;
    }
    if (packageId === null) router.push(`/trips/${id}`);
    else {
      setDecision(undefined);
      setReload((k) => k + 1);
    }
  }

  async function toggleIn() {
    const wasIn = people.inIds.includes(myId);
    setPeople((p) => ({ ...p, inIds: wasIn ? p.inIds.filter((u) => u !== myId) : [...p.inIds, myId] }));
    const { error } = await db().rpc("set_my_vote", { p_trip_id: id, p_package_id: c!.packageId, p_is_in: !wasIn });
    if (error) setError("לא הצלחנו לשמור. נסו שוב.");
    setPeople(await fetchPeople(id, c!.packageId));
  }

  // The window opens on the click itself (so it is not blocked), then goes to the link.
  async function openFlight() {
    const w = window.open("about:blank", "_blank");
    if (w) w.opener = null;
    const t = await token();
    const res = t
      ? await fetch(`/api/trips/${id}/decision/flight-link`, { method: "POST", headers: { Authorization: `Bearer ${t}` } }).catch(() => null)
      : null;
    const url = res?.ok ? ((await res.json()) as { url: string }).url : c!.flightLink;
    if (!url) {
      w?.close();
      setError("לא מצאנו קישור לטיסה. נסו שוב.");
      return;
    }
    if (w) w.location.href = url;
    else window.location.href = url;
  }

  const shareText = [
    `החלטנו! ${decision.tripName}: ${c.destination}, ${c.country}, ${dates} (${c.nights} לילות).`,
    `בערך ${formatShekels(c.price)} לאדם, טיסה ומלון (${live.status === "failed" ? `מחיר מהטבלה, נבדק ב-${checkedAtText(c.table.checkedAt)}` : `נבדק ב-${checkedAtText(live.checkedAt)}`}). המחיר המחייב יופיע באתר ההזמנה.`,
    `${window.location.origin}/trips/${id}/decision`,
  ].join("\n");

  return (
    <div className="flex flex-col gap-6">
      <header className="brand-gradient overflow-hidden rounded-3xl text-white shadow-xl shadow-indigo-900/10">
        <div className="flex flex-col gap-6 p-6 sm:p-8">
          <div>
            <p className="inline-flex rounded-full bg-white/15 px-3 py-1 text-sm font-semibold ring-1 ring-white/30">
              {decision.tripName} · ההחלטה
            </p>
            <h1 className="mt-3 text-4xl font-extrabold tracking-tight sm:text-5xl">
              {c.destination}, {c.country}
            </h1>
            <p className="mt-1 text-lg text-white/90">
              {dates} · {c.nights} לילות
            </p>
            <p className="mt-3 inline-flex rounded-full bg-white px-4 py-1.5 font-bold text-emerald-800">
              ✓ מתאים ל-{c.fits.length} מתוך {c.filledCount}
            </p>
          </div>

          <div className="rounded-2xl bg-white/10 p-5 ring-1 ring-white/25">
            <h2 className="sr-only">המחיר</h2>
            {c.table.isTest && <Badge tone="amber">חבילת בדיקה: מחיר לדוגמה בלבד</Badge>}
            {live.status === "failed" ? (
              <div className="flex flex-col gap-1">
                <p className="font-semibold text-amber-200">לא הצלחנו לבדוק את המחיר עכשיו.</p>
                <p>
                  מחיר מהטבלה: בערך <span className="text-3xl font-extrabold">{formatShekels(c.table.price)}</span> לאדם, טיסה ומלון
                </p>
                <p className="text-sm text-white/90">{checkedWhen(c.table.checkedAt)}. המחיר המחייב יופיע באתר ההזמנה.</p>
              </div>
            ) : (
              <div className="flex flex-col gap-1">
                <p>
                  בערך <span className="text-4xl font-extrabold tracking-tight">{formatShekels(c.price)}</span> לאדם, טיסה ומלון
                </p>
                <p className="text-sm text-white/90">
                  {checkedWhen(live.checkedAt)}. המחיר המחייב יופיע באתר ההזמנה.
                </p>
                <ul className="mt-3 grid gap-1 text-sm text-white/90 sm:grid-cols-2">
                  <li>
                    ✈ טיסה הלוך-חזור: בערך {formatShekels(live.flight ?? c.table.flight)}
                    {live.flight === null && ` (לא נבדק עכשיו: מהטבלה, ${checkedWhen(c.table.checkedAt)})`}
                  </li>
                  <li>
                    🏨 מלון, לאדם בחדר זוגי: בערך {formatShekels(live.hotel ?? c.table.hotel)}
                    {live.hotel === null && ` (לא נבדק עכשיו: מהטבלה, ${checkedWhen(c.table.checkedAt)})`}
                  </li>
                </ul>
                {diff !== 0 && (
                  <p className="mt-2 text-sm text-white/90">
                    {diff > 0 ? `עלה בערך ב-${formatShekels(diff)}` : `ירד בערך ב-${formatShekels(-diff)}`} מאז הבדיקה הקודמת ({checkedWhen(c.table.checkedAt)}).
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      <FormError>{error}</FormError>

      {rose.length > 0 && (
        <Card tone="warning">
          <h2 className="mb-2 text-lg font-bold text-amber-900">המחיר עלה מעל התקציב של {joinNames(rose.map((o) => o.name))}</h2>
          <ul className="mb-3 text-amber-900">
            {rose.map((o) => (
              <li key={o.userId}>
                {o.name}: עד {formatShekels(o.max)} לאדם
              </li>
            ))}
          </ul>
          {c.alternative ? (
            <div className="rounded-2xl border border-amber-200 bg-white p-5">
              <p className="text-sm font-semibold text-slate-500">החלופה הבאה</p>
              <p className="text-lg font-bold">
                {c.alternative.destination}, {c.alternative.country} · {shortDate(c.alternative.departDate)}–{shortDate(c.alternative.returnDate)}
              </p>
              <p className="text-slate-700">
                בערך {formatShekels(c.alternative.price)} לאדם (מחיר מהטבלה, {checkedWhen(c.alternative.checkedAt)}) · מתאים ל-
                {c.alternative.fitsCount} מתוך {c.filledCount}
              </p>
              {c.alternative.bringsBack.length > 0 && (
                <p className="text-emerald-800">מתאימה גם {joinNames(c.alternative.bringsBack, "ל")}.</p>
              )}
              {rose.some((o) => !c.alternative!.bringsBack.includes(o.name)) && (
                <p className="text-amber-900">
                  גם היא לא מתאימה {joinNames(rose.filter((o) => !c.alternative!.bringsBack.includes(o.name)).map((o) => o.name), "ל")}.
                </p>
              )}
              {decision.isOrganizer ? (
                <Button className="mt-3" variant="secondary" disabled={busy} onClick={() => choose(c.alternative!.packageId)}>
                  לעבור לחלופה הזו
                </Button>
              ) : (
                <p className="mt-2 text-sm text-slate-500">המארגנ/ת יכול/ה לעבור לחלופה הזו.</p>
              )}
            </div>
          ) : (
            <p className="text-amber-900">אין כרגע חלופה אחרת שמתאימה. אפשר לחזור ללוח ולבחור מחדש.</p>
          )}
        </Card>
      )}

      <Card>
        <CardTitle>הטיסה והמלון</CardTitle>
        <div className="flex flex-col gap-2 text-slate-700">
          {live.flightInfo ? (
            <>
              <FlightLine label="הלוך" leg={live.flightInfo.outbound} />
              <FlightLine label="חזור" leg={live.flightInfo.inbound} />
            </>
          ) : (
            <p>פרטי הטיסה יופיעו באתר ההזמנה.</p>
          )}
          {c.hotelName && (
            <p>
              <span className="font-semibold">מלון:</span> <span dir="auto">{c.hotelName}</span>
              {c.hotelRating !== null && ` · דירוג ${c.hotelRating} מתוך 5 ב-Google`}
            </p>
          )}
        </div>
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <Button onClick={openFlight}>להזמנת הטיסה</Button>
          {c.hotelLink && (
            <a
              href={c.hotelLink}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClass("primary")}
            >
              להזמנת המלון
            </a>
          )}
        </div>
        <p className="mt-2 text-sm text-slate-500">נפתח באתר ההזמנה. המחיר שמופיע שם הוא הקובע.</p>
      </Card>

      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <PeopleLine label="בפנים:" names={people.inIds.map(nameOf)} tone="green" />
          <InButton pressed={people.inIds.includes(myId)} count={people.inIds.length} onClick={toggleIn} />
        </div>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonClass("success", "mt-4 w-full")}
        >
          שיתוף ההחלטה בוואטסאפ
        </a>
      </Card>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {back}
        {decision.isOrganizer && (
          <Button variant="secondary" disabled={busy} onClick={() => choose(null)}>
            לבחור חבילה אחרת
          </Button>
        )}
      </div>
    </div>
  );
}
