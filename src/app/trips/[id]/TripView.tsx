"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { formatDate, formatShekels } from "@/lib/validate";
import { shortDate } from "@/lib/explain";
import { Button, Card, FormError, Loading } from "@/components/ui";
import { AvailabilityChart } from "@/components/AvailabilityChart";
import { STATUS_LABEL } from "../MyTrips";
import { ConstraintsForm } from "./ConstraintsForm";
import { InvitePanel } from "./InvitePanel";
import { SuggestionsBoard } from "./SuggestionsBoard";

type Trip = {
  id: string;
  name: string;
  initial_idea: string | null;
  status: string;
  organizer_id: string;
  organizer: { display_name: string } | null;
  chosen_package_id: number | null;
  chosen: { destination: string; country: string; depart_date: string; return_date: string } | null;
};

export type Member = {
  id: string;
  user_id: string;
  budget_min: number | null;
  budget_max: number | null;
  windows: { start_date: string; end_date: string }[];
  filled_at: string | null;
  profile: { display_name: string; username: string } | null;
};

async function fetchMembers(tripId: string): Promise<Member[]> {
  const { data } = await db()
    .from("members")
    .select(
      "id, user_id, budget_min, budget_max, filled_at, profile:profiles!members_user_id_fkey(display_name, username), windows:member_windows(start_date, end_date)",
    )
    .eq("trip_id", tripId)
    .order("created_at");
  // Windows in date order.
  return (data ?? []).map((m) => ({
    ...m,
    windows: [...m.windows].sort((a, b) => a.start_date.localeCompare(b.start_date)),
  }));
}

function budgetRange(m: Pick<Member, "budget_min" | "budget_max">) {
  if (m.budget_min == null || m.budget_max == null) return "";
  return m.budget_min === m.budget_max
    ? formatShekels(m.budget_max)
    : `${formatShekels(m.budget_min)}–${formatShekels(m.budget_max)}`;
}

function WindowList({ windows }: { windows: Member["windows"] }) {
  return (
    <ul className="flex flex-col gap-0.5">
      {windows.map((w) => (
        <li key={w.start_date + w.end_date}>
          {formatDate(w.start_date)} עד {formatDate(w.end_date)}
        </li>
      ))}
    </ul>
  );
}

/** Trip, members, and my pending invitation to it (if I was invited but haven't answered). */
async function fetchTripPage(tripId: string, userId: string) {
  const client = db();
  const { data: trip } = await client
    .from("trips")
    .select(
      "id, name, initial_idea, status, organizer_id, chosen_package_id, organizer:profiles!trips_organizer_id_fkey(display_name), chosen:packages!trips_chosen_package_id_fkey(destination, country, depart_date, return_date)",
    )
    .eq("id", tripId)
    .maybeSingle();
  if (!trip) return { trip: null, members: [], invitationId: null };
  const [members, { data: inv }] = await Promise.all([
    fetchMembers(tripId),
    client.from("invitations").select("id").eq("trip_id", tripId).eq("invited_user", userId).eq("status", "pending").maybeSingle(),
  ]);
  return { trip, members, invitationId: inv?.id ?? null };
}

/** The shared trip page. Live: the member list updates through Supabase Realtime. */
export function TripView() {
  const { id } = useParams<{ id: string }>();
  const { profile } = useAuth();
  const router = useRouter();
  const [trip, setTrip] = useState<Trip | null | undefined>(undefined);
  const [members, setMembers] = useState<Member[]>([]);
  const [myInvitationId, setMyInvitationId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");

  // Bumped after joining, to load the page again as a member.
  const [reloadKey, setReloadKey] = useState(0);
  const userId = profile?.id;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    fetchTripPage(id, userId).then((page) => {
      if (!active) return;
      setTrip(page.trip);
      setMembers(page.members);
      setMyInvitationId(page.invitationId);
    });
    return () => {
      active = false;
    };
  }, [id, userId, reloadKey]);

  // Realtime: the organizer chooses a package -> show it.
  useEffect(() => {
    const client = db();
    const channel = client
      .channel(`trip-row-${id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "trips", filter: `id=eq.${id}` }, () => setReloadKey((k) => k + 1))
      .subscribe();
    return () => {
      client.removeChannel(channel);
    };
  }, [id]);

  // Realtime: someone joins or fills in -> reload the list.
  useEffect(() => {
    const client = db();
    const channel = client
      .channel(`trip-members-${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "members", filter: `trip_id=eq.${id}` }, () => {
        fetchMembers(id).then(setMembers);
      })
      .subscribe();
    return () => {
      client.removeChannel(channel);
    };
  }, [id]);

  async function respond(accept: boolean) {
    if (!myInvitationId) return;
    setError("");
    const { error } = await db().rpc("respond_to_invitation", { p_invitation_id: myInvitationId, p_accept: accept });
    if (error) {
      setError("לא הצלחנו לעדכן את ההזמנה. נסו לרענן.");
      return;
    }
    if (accept) setReloadKey((k) => k + 1);
    else router.push("/invitations");
  }

  if (trip === undefined || !profile) return <Loading />;
  if (trip === null) {
    return (
      <Card>
        <p className="mb-4">הטיול לא נמצא, או שאין לך גישה אליו.</p>
        <Link href="/trips" className="font-medium text-emerald-800 underline">חזרה לטיולים שלי</Link>
      </Card>
    );
  }

  const isOrganizer = trip.organizer_id === profile.id;
  const me = members.find((m) => m.user_id === profile.id);
  const filledCount = members.filter((m) => m.filled_at).length;
  // Changes when someone joins or saves constraints: the board rebuilds then.
  const boardKey = members.map((m) => `${m.id}:${m.filled_at ?? ""}`).join(",");
  const nameOf = (userId: string) => members.find((m) => m.user_id === userId)?.profile?.display_name ?? "";
  const board = me && (
    <SuggestionsBoard tripId={trip.id} myId={profile.id} dataKey={boardKey} nameOf={nameOf} isOrganizer={isOrganizer} />
  );

  return (
    <>
      <header className="mb-8">
        <p className="text-sm text-stone-500">
          {isOrganizer ? "בארגון שלך" : `בארגון של ${trip.organizer?.display_name ?? ""}`} · {STATUS_LABEL[trip.status] ?? trip.status}
        </p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">{trip.name}</h1>
        {trip.initial_idea && <p className="mt-2 text-lg text-stone-700">{trip.initial_idea}</p>}
      </header>

      <FormError>{error}</FormError>

      {me && trip.chosen && (
        <Card className="mb-6 border-2 border-emerald-600 bg-emerald-50">
          <p className="text-sm font-semibold text-emerald-900">החבורה בחרה</p>
          <p className="mt-1 text-2xl font-bold">
            {trip.chosen.destination}, {trip.chosen.country} · {shortDate(trip.chosen.depart_date)}–{shortDate(trip.chosen.return_date)}
          </p>
          <Link
            href={`/trips/${trip.id}/decision`}
            className="mt-3 inline-flex min-h-12 items-center justify-center rounded-full bg-emerald-700 px-6 font-semibold text-white hover:bg-emerald-800"
          >
            למסך ההחלטה: מחיר עדכני והזמנה
          </Link>
        </Card>
      )}

      {!me && myInvitationId && (
        <Card className="mb-6 border-amber-300 bg-amber-50">
          <p className="mb-4 font-medium">{trip.organizer?.display_name} הזמינ/ה אותך לטיול הזה.</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button onClick={() => respond(true)}>מצטרף/ת</Button>
            <Button variant="secondary" onClick={() => respond(false)}>לא הפעם</Button>
          </div>
        </Card>
      )}

      {/* Board first once I've filled in; before that, the form comes first. */}
      {me?.filled_at && <div className="mb-8">{board}</div>}

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr] lg:items-start">
        <div className="flex flex-col gap-6">
          {me && (
            <Card className={me.filled_at ? "" : "border-2 border-emerald-600"}>
              <h2 className="mb-3 text-xl font-bold">התאריכים והתקציב שלי</h2>
              {me.filled_at && !editing ? (
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="text-stone-700">
                    <WindowList windows={me.windows} />
                    <p className="mt-2">{budgetRange(me)} לאדם</p>
                  </div>
                  <Button variant="secondary" onClick={() => setEditing(true)}>עריכה</Button>
                </div>
              ) : (
                <ConstraintsForm
                  tripId={trip.id}
                  initial={{
                    windows: me.windows.map((w) => ({ start: w.start_date, end: w.end_date })),
                    budgetMin: me.budget_min,
                    budgetMax: me.budget_max,
                  }}
                  onSaved={() => {
                    setEditing(false);
                    fetchMembers(trip.id).then(setMembers);
                  }}
                  onCancel={me.filled_at ? () => setEditing(false) : undefined}
                />
              )}
            </Card>
          )}

          <Card>
            <div className="mb-4 flex items-baseline justify-between gap-3">
              <h2 className="text-xl font-bold">מי בטיול</h2>
              <span className="text-lg font-semibold text-emerald-800" aria-live="polite">
                {filledCount} מתוך {members.length} מילאו
              </span>
            </div>
            <ul className="divide-y divide-stone-100">
              {members.map((m) => (
                <li key={m.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-start sm:justify-between">
                  <span className="font-medium">
                    {m.profile?.display_name}
                    <span className="ms-2 text-sm text-stone-500" dir="ltr">@{m.profile?.username}</span>
                    {m.user_id === trip.organizer_id && (
                      <span className="ms-2 rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-600">מארגנ/ת</span>
                    )}
                  </span>
                  {m.filled_at ? (
                    <div className="text-sm text-emerald-800">
                      <p>✓ {budgetRange(m)}</p>
                      <WindowList windows={m.windows} />
                    </div>
                  ) : (
                    <span className="text-sm text-amber-800">עוד לא מילא/ה</span>
                  )}
                </li>
              ))}
            </ul>
          </Card>

          {filledCount > 0 && (
            <Card>
              <h2 className="mb-3 text-xl font-bold">מתי כולם פנויים</h2>
              <AvailabilityChart
                rows={members.map((m) => ({
                  id: m.id,
                  name: m.profile?.display_name ?? "",
                  windows: m.windows.map((w) => ({ start: w.start_date, end: w.end_date })),
                }))}
              />
            </Card>
          )}
        </div>

        {isOrganizer && <InvitePanel tripId={trip.id} tripName={trip.name} members={members} organizerId={profile.id} />}
      </div>

      {me && !me.filled_at && <div className="mt-8">{board}</div>}
    </>
  );
}
