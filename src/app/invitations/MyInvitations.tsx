"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { Card, FormError, Loading, PageTitle } from "@/components/ui";

type Invitation = {
  id: string;
  trip: { name: string; initial_idea: string | null } | null;
  inviter: { display_name: string; username: string } | null;
};

/** "My invitations": pending ones, each with "join" / "not this time". */
export function MyInvitations() {
  const { profile } = useAuth();
  const router = useRouter();
  const [items, setItems] = useState<Invitation[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const userId = profile?.id;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    db()
      .from("invitations")
      .select(
        "id, trip:trips(name, initial_idea), inviter:profiles!invitations_invited_by_fkey(display_name, username)",
      )
      .eq("invited_user", userId)
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setError("לא הצלחנו לטעון את ההזמנות. נסו לרענן.");
        else setItems(data);
      });
    // Next.js keeps this page while you are elsewhere and reloads it when you return:
    // show "loading" then, not the old list.
    return () => {
      active = false;
      setItems(null);
      setNotice("");
    };
  }, [userId]);

  async function respond(inv: Invitation, accept: boolean) {
    setBusyId(inv.id);
    setError("");
    const { data: tripId, error } = await db().rpc("respond_to_invitation", {
      p_invitation_id: inv.id,
      p_accept: accept,
    });
    setBusyId(null);
    if (error || !tripId) {
      setError("לא הצלחנו לעדכן את ההזמנה. אולי היא כבר בוטלה. נסו לרענן.");
      return;
    }
    if (accept) {
      router.push(`/trips/${tripId}`);
    } else {
      setNotice(`סירבת להזמנה ל"${inv.trip?.name ?? "הטיול"}". אולי בפעם הבאה.`);
      setItems((list) => list?.filter((i) => i.id !== inv.id) ?? null);
    }
  }

  return (
    <>
      <PageTitle>הזמנות שלי</PageTitle>
      <FormError>{error}</FormError>
      {notice && <p className="mb-4 rounded-xl bg-stone-100 px-4 py-3 text-stone-700">{notice}</p>}
      {!items && !error && <Loading />}
      {items && items.length === 0 && <p className="text-stone-600">אין הזמנות שמחכות לתשובה.</p>}
      <ul className="flex flex-col gap-3">
        {items?.map((inv) => (
          <li key={inv.id}>
            <Card>
              <p className="text-stone-600">{inv.inviter?.display_name} הזמינ/ה אותך לטיול</p>
              <h2 className="mt-1 text-xl font-bold">{inv.trip?.name}</h2>
              {inv.trip?.initial_idea && <p className="mt-1 text-stone-700">{inv.trip.initial_idea}</p>}
              <div className="mt-5 flex gap-4">
                <button
                  type="button"
                  aria-label="מצטרף"
                  title="מצטרף"
                  onClick={() => respond(inv, true)}
                  disabled={busyId === inv.id}
                  className="flex size-14 items-center justify-center rounded-full bg-emerald-600 text-2xl font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  <span aria-hidden="true">✓</span>
                </button>
                <button
                  type="button"
                  aria-label="לא הפעם"
                  title="לא הפעם"
                  onClick={() => respond(inv, false)}
                  disabled={busyId === inv.id}
                  className="flex size-14 items-center justify-center rounded-full bg-red-600 text-2xl font-bold text-white transition hover:bg-red-700 disabled:opacity-50"
                >
                  <span aria-hidden="true">✗</span>
                </button>
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </>
  );
}
