"use client";

import { useEffect, useState } from "react";
import { db } from "@/lib/supabase";
import { BRAND } from "@/lib/brand";
import { Avatar, Button, buttonClass, Card, CardTitle, Field, FormError } from "@/components/ui";
import type { Member } from "./TripView";

type Profile = { id: string; username: string; display_name: string };
type Invitation = { id: string; status: string; invited_user: string; profile: { display_name: string; username: string } | null };

async function fetchInvitations(tripId: string): Promise<Invitation[]> {
  const { data } = await db()
    .from("invitations")
    .select("id, status, invited_user, profile:profiles!invitations_invited_user_fkey(display_name, username)")
    .eq("trip_id", tripId)
    .neq("status", "joined")
    .order("created_at");
  return data ?? [];
}

const STATUS: Record<string, string> = { pending: "ממתין/ה לתשובה", declined: "לא הפעם", joined: "הצטרף/ה" };

/** Organizer only: find people by username and invite them, or send a sign-up link on WhatsApp. */
export function InvitePanel({ tripId, tripName, members, organizerId }: {
  tripId: string;
  tripName: string;
  members: Member[];
  organizerId: string;
}) {
  const [query, setQuery] = useState("");
  // Results are kept with the query they belong to, so old results never show for new text.
  const [search, setSearch] = useState<{ q: string; results: Profile[] }>({ q: "", results: [] });
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [error, setError] = useState("");

  // Characters that have a meaning in the search filter are dropped.
  const q = query.trim().replace(/[,()%*\\]/g, "");
  const searched = q.length >= 2 && search.q === q;
  const results = searched ? search.results : [];

  useEffect(() => {
    let active = true;
    const reload = () =>
      fetchInvitations(tripId).then((list) => {
        if (active) setInvitations(list);
      });
    reload();
    const client = db();
    const channel = client
      .channel(`trip-invitations-${tripId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "invitations", filter: `trip_id=eq.${tripId}` }, reload)
      .subscribe();
    return () => {
      active = false;
      client.removeChannel(channel);
    };
  }, [tripId]);

  // Search by username or name, a moment after typing stops.
  useEffect(() => {
    if (q.length < 2) return;
    const timer = setTimeout(async () => {
      const { data } = await db()
        .from("profiles")
        .select("id, username, display_name")
        .or(`username.ilike.%${q}%,display_name.ilike.%${q}%`)
        .neq("id", organizerId)
        .limit(8);
      setSearch({ q, results: data ?? [] });
    }, 300);
    return () => clearTimeout(timer);
  }, [q, organizerId]);

  const loadInvitations = () => fetchInvitations(tripId).then(setInvitations);

  const memberIds = new Set(members.map((m) => m.user_id));
  const invitedIds = new Set(invitations.map((i) => i.invited_user));

  async function invite(p: Profile) {
    setError("");
    const { error } = await db().from("invitations").insert({ trip_id: tripId, invited_user: p.id, invited_by: organizerId });
    if (error) {
      setError(error.code === "23505" ? `@${p.username} כבר הוזמנ/ה לטיול הזה` : "לא הצלחנו לשלוח את ההזמנה. נסו שוב.");
      return;
    }
    loadInvitations();
  }

  async function cancel(inv: Invitation) {
    await db().from("invitations").delete().eq("id", inv.id);
    loadInvitations();
  }

  function whatsappHref() {
    const signUp = `${window.location.origin}/login?mode=signup`;
    const text = `היי! אני מארגנ/ת טיול "${tripName}" באתר ${BRAND.name}. נרשמים כאן: ${signUp}\nאחרי ההרשמה שלחו לי את שם המשתמש שלכם, ואזמין אתכם לטיול.`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }

  return (
    <Card>
      <CardTitle>הזמנת חברים</CardTitle>
      <Field id="invite-search" label="חיפוש לפי שם משתמש או שם" placeholder="למשל: dana" autoComplete="off"
        value={query} onChange={(e) => setQuery(e.target.value)} />

      {results.length > 0 && (
        <ul className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200">
          {results.map((p) => {
            const already = memberIds.has(p.id) ? "כבר בטיול" : invitedIds.has(p.id) ? "כבר הוזמנ/ה" : null;
            return (
              <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-2">
                <span className="flex min-w-0 items-center gap-2">
                  <Avatar id={p.id} name={p.display_name} size="sm" />
                  <span className="truncate">
                    {p.display_name} <span className="text-sm text-slate-500" dir="ltr">@{p.username}</span>
                  </span>
                </span>
                {already ? (
                  <span className="text-sm text-slate-500">{already}</span>
                ) : (
                  <Button className="min-h-10 px-4 text-sm" onClick={() => invite(p)}>הזמנה</Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {searched && results.length === 0 && (
        <p className="mt-3 text-sm text-slate-600">לא מצאנו משתמש כזה. אולי עוד אין לו/ה חשבון? אפשר להזמין בוואטסאפ.</p>
      )}
      <div className="mt-3">
        <FormError>{error}</FormError>
      </div>

      <a href={whatsappHref()} target="_blank" rel="noopener noreferrer"
        className={buttonClass("success", "mt-4 w-full")}>
        הזמן בוואטסאפ (למי שאין חשבון)
      </a>

      {invitations.length > 0 && (
        <>
          <h3 className="mb-2 mt-6 font-bold text-slate-900">הזמנות שנשלחו</h3>
          <ul className="divide-y divide-slate-100">
            {invitations.map((inv) => (
              <li key={inv.id} className="flex items-center justify-between gap-3 py-2">
                <span className="flex items-center gap-2">
                  <Avatar name={inv.profile?.display_name ?? ""} size="sm" />
                  {inv.profile?.display_name}
                  <span className="text-sm text-slate-500">{STATUS[inv.status] ?? inv.status}</span>
                </span>
                <button type="button" onClick={() => cancel(inv)} className="min-h-10 text-sm text-red-700 hover:underline">
                  {inv.status === "pending" ? "ביטול" : "הסרה"}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}
