"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { Avatar, Card, FormError, Loading, PageTitle } from "@/components/ui";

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
      <PageTitle sub="טיולים שחברים הזמינו אותך אליהם">הזמנות שלי</PageTitle>
      <FormError>{error}</FormError>
      {notice && <p className="mb-4 rounded-2xl bg-slate-100 px-4 py-3 text-slate-700">{notice}</p>}
      {!items && !error && <Loading />}
      {items && items.length === 0 && (
        <Card className="text-center">
          <p className="text-lg text-slate-700">אין הזמנות שמחכות לתשובה.</p>
        </Card>
      )}
      <ul className="grid gap-4 md:grid-cols-2">
        {items?.map((inv) => (
          <li key={inv.id}>
            <Card>
              <p className="flex items-center gap-2 text-slate-600">
                {inv.inviter && <Avatar name={inv.inviter.display_name} size="sm" />}
                {inv.inviter?.display_name} הזמינ/ה אותך לטיול
              </p>
              <h2 className="mt-3 text-2xl font-extrabold text-slate-900">{inv.trip?.name}</h2>
              {inv.trip?.initial_idea && <p className="mt-1 text-slate-700">{inv.trip.initial_idea}</p>}
              <div className="mt-5 flex gap-4">
                <button
                  type="button"
                  aria-label="מצטרף"
                  title="מצטרף"
                  onClick={() => respond(inv, true)}
                  disabled={busyId === inv.id}
                  className="flex size-14 items-center justify-center rounded-full bg-emerald-700 text-2xl font-bold text-white shadow-sm shadow-emerald-700/30 transition hover:bg-emerald-800 disabled:opacity-50"
                >
                  <span aria-hidden="true">✓</span>
                </button>
                <button
                  type="button"
                  aria-label="לא הפעם"
                  title="לא הפעם"
                  onClick={() => respond(inv, false)}
                  disabled={busyId === inv.id}
                  className="flex size-14 items-center justify-center rounded-full border-2 border-red-600 bg-white text-2xl font-bold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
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
