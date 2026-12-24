"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { Avatar, buttonClass, Card, FormError, Loading, PageTitle } from "@/components/ui";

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
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <PageTitle sub="כל הטיולים שלך, גם הקודמים">הטיולים שלי</PageTitle>
        <Link href="/trips/new" className={buttonClass("primary", "mb-8 px-8")}>
          ✈ פותחים טיול
        </Link>
      </div>

      {pending > 0 && (
        <Link href="/invitations" className="mb-6 flex min-h-14 items-center rounded-3xl border border-amber-300 bg-amber-50 px-5 py-4 font-semibold text-amber-900 transition hover:bg-amber-100">
          {pending === 1 ? "יש לך הזמנה אחת שמחכה לתשובה" : `יש לך ${pending} הזמנות שמחכות לתשובה`} ←
        </Link>
      )}

      <FormError>{error}</FormError>
      {!trips && !error && <Loading />}
      {trips && trips.length === 0 && (
        <Card className="text-center">
          <p className="text-lg text-slate-700">עוד אין טיולים. פותחים טיול חדש, או מחכים להזמנה מחברים.</p>
        </Card>
      )}

      <TripList trips={active} />
      {past.length > 0 && (
        <>
          <h2 className="mb-3 mt-10 text-lg font-bold text-slate-600">טיולים קודמים</h2>
          <TripList trips={past} />
        </>
      )}
    </>
  );
}

function TripList({ trips }: { trips: TripRow[] }) {
  if (trips.length === 0) return null;
  return (
    <ul className="grid gap-4 md:grid-cols-2">
      {trips.map((t) => (
        <li key={t.id}>
          <Link
            href={`/trips/${t.id}`}
            className="group flex h-full flex-col gap-3 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-sm shadow-slate-900/5 transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-xl font-bold text-slate-900 group-hover:text-indigo-700">{t.name}</h3>
              <span
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                  t.status === "decided" ? "bg-emerald-100 text-emerald-900" : "bg-indigo-100 text-indigo-900"
                }`}
              >
                {STATUS_LABEL[t.status] ?? t.status}
              </span>
            </div>
            {t.initial_idea && <p className="text-slate-700">{t.initial_idea}</p>}
            <p className="mt-auto flex items-center gap-2 text-sm text-slate-500">
              {t.organizer && <Avatar name={t.organizer.display_name} size="sm" />}
              {t.isOrganizer ? "בארגון שלך" : `בארגון של ${t.organizer?.display_name ?? ""}`}
            </p>
            {!t.iFilled && t.status === "collecting" && (
              <p className="w-fit rounded-full bg-amber-100 px-3 py-1 text-sm font-semibold text-amber-900">עוד לא מילאת תאריכים ותקציב</p>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}
