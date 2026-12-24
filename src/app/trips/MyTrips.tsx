"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { FormError, Loading, PageTitle } from "@/components/ui";

type TripRow = {
  id: string;
  name: string;
  initial_idea: string | null;
  status: string;
  created_at: string;
  organizer: { display_name: string } | null;
  iFilled: boolean;
  isOrganizer: boolean;
};

export const STATUS_LABEL: Record<string, string> = {
  collecting: "אוספים תאריכים ותקציבים",
  deciding: "בוחרים חבילה",
  decided: "הוחלט",
};

/** "My trips": every trip I'm a member of, newest first, including past ones. */
export function MyTrips() {
  const { profile } = useAuth();
  const [trips, setTrips] = useState<TripRow[] | null>(null);
  const [pending, setPending] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!profile) return;
    const client = db();
    (async () => {
      const [{ data, error }, { count }] = await Promise.all([
        client
          .from("members")
          .select(
            "filled_at, trip:trips!inner(id, name, initial_idea, status, created_at, organizer_id, organizer:profiles!trips_organizer_id_fkey(display_name))",
          )
          .eq("user_id", profile.id),
        client
          .from("invitations")
          .select("id", { count: "exact", head: true })
          .eq("invited_user", profile.id)
          .eq("status", "pending"),
      ]);
      if (error) {
        setError("לא הצלחנו לטעון את הטיולים. נסו לרענן.");
        return;
      }
      setPending(count ?? 0);
      setTrips(
        (data ?? [])
          .map((m) => ({
            ...m.trip,
            iFilled: Boolean(m.filled_at),
            isOrganizer: m.trip.organizer_id === profile.id,
          }))
          .sort((a, b) => b.created_at.localeCompare(a.created_at)),
      );
    })();
    // Next.js keeps this page while you are elsewhere and reloads it when you return:
    // show "loading" then, not the old list.
    return () => {
      setTrips(null);
      setError("");
    };
  }, [profile]);

  const active = trips?.filter((t) => t.status !== "decided") ?? [];
  const past = trips?.filter((t) => t.status === "decided") ?? [];

  return (
    <>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <PageTitle>הטיולים שלי</PageTitle>
        <Link
          href="/trips/new"
          className="inline-flex min-h-12 items-center justify-center rounded-full bg-emerald-700 px-8 font-semibold text-white hover:bg-emerald-800"
        >
          פותחים טיול
        </Link>
      </div>

      {pending > 0 && (
        <Link href="/invitations" className="mb-6 block rounded-2xl bg-amber-50 px-5 py-4 font-medium text-amber-900 hover:bg-amber-100">
          {pending === 1 ? "יש לך הזמנה אחת שמחכה לתשובה" : `יש לך ${pending} הזמנות שמחכות לתשובה`} ←
        </Link>
      )}

      <FormError>{error}</FormError>
      {!trips && !error && <Loading />}
      {trips && trips.length === 0 && (
        <p className="text-stone-600">עוד אין טיולים. פותחים טיול חדש, או מחכים להזמנה מחברים.</p>
      )}

      <TripList trips={active} />
      {past.length > 0 && (
        <>
          <h2 className="mb-3 mt-10 text-lg font-semibold text-stone-500">טיולים קודמים</h2>
          <TripList trips={past} />
        </>
      )}
    </>
  );
}

function TripList({ trips }: { trips: TripRow[] }) {
  if (trips.length === 0) return null;
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {trips.map((t) => (
        <li key={t.id}>
          <Link href={`/trips/${t.id}`} className="block h-full rounded-2xl border border-stone-200 bg-white p-5 hover:border-emerald-600">
            <h3 className="text-lg font-bold">{t.name}</h3>
            {t.initial_idea && <p className="mt-1 text-stone-700">{t.initial_idea}</p>}
            <p className="mt-3 text-sm text-stone-500">
              {t.isOrganizer ? "בארגון שלך" : `בארגון של ${t.organizer?.display_name ?? ""}`} · {STATUS_LABEL[t.status] ?? t.status}
            </p>
            {!t.iFilled && t.status === "collecting" && (
              <p className="mt-2 text-sm font-medium text-amber-800">עוד לא מילאת תאריכים ותקציב</p>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
