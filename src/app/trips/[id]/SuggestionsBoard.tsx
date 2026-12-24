"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Board } from "@/lib/board-types";
import { db } from "@/lib/supabase";
import { Card, FormError, Loading } from "@/components/ui";
import { Badge, SuggestionCard } from "@/components/suggestions";

const MONTHS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];

/** The board from the server route, using this browser's session. */
async function fetchBoard(tripId: string): Promise<Board | null> {
  const { data } = await db().auth.getSession();
  const token = data.session?.access_token;
  if (!token) return null;
  const res = await fetch(`/api/trips/${tripId}/board`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
  return res.ok ? res.json() : null;
}

/** packageId -> userIds who are in. */
async function fetchVotes(tripId: string) {
  const { data } = await db().from("votes").select("package_id, user_id").eq("trip_id", tripId).eq("is_in", true);
  const byPackage: Record<number, string[]> = {};
  for (const v of data ?? []) (byPackage[v.package_id] ??= []).push(v.user_id);
  return byPackage;
}

type Props = {
  tripId: string;
  myId: string;
  /** Changes whenever someone joins or saves their constraints, to rebuild the board. */
  dataKey: string;
  nameOf: (userId: string) => string;
  /** Only the organizer chooses the package. */
  isOrganizer: boolean;
};

/**
 * The shared suggestions board. Live: it rebuilds when constraints change
 * (dataKey), and "I'm in" counts update through Supabase Realtime.
 */
export function SuggestionsBoard({ tripId, myId, dataKey, nameOf, isOrganizer }: Props) {
  const router = useRouter();
  const [board, setBoard] = useState<Board | null | undefined>(undefined);
  const [votes, setVotes] = useState<Record<number, string[]>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetchBoard(tripId).then((b) => {
      if (active) setBoard(b);
    });
    return () => {
      active = false;
    };
  }, [tripId, dataKey]);

  useEffect(() => {
    let active = true;
    const client = db();
    const reload = () =>
      fetchVotes(tripId).then((v) => {
        if (active) setVotes(v);
      });
    reload();
    const channel = client
      .channel(`trip-votes-${tripId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "votes", filter: `trip_id=eq.${tripId}` }, reload)
      .subscribe();
    return () => {
      active = false;
      client.removeChannel(channel);
    };
  }, [tripId]);

  async function toggle(packageId: number) {
    const wasIn = (votes[packageId] ?? []).includes(myId);
    setBusy(packageId);
    setError("");
    // Show the change right away; Realtime brings everyone else's.
    setVotes((v) => ({
      ...v,
      [packageId]: wasIn ? (v[packageId] ?? []).filter((id) => id !== myId) : [...(v[packageId] ?? []), myId],
    }));
    const { error } = await db().rpc("set_my_vote", { p_trip_id: tripId, p_package_id: packageId, p_is_in: !wasIn });
    if (error) setError("לא הצלחנו לשמור. נסו שוב.");
    setVotes(await fetchVotes(tripId));
    setBusy(null);
  }

  async function choose(packageId: number) {
    setBusy(packageId);
    setError("");
    const { error } = await db().rpc("choose_package", { p_trip_id: tripId, p_package_id: packageId });
    setBusy(null);
    if (error) setError("לא הצלחנו לבחור את החבילה. נסו שוב.");
    else router.push(`/trips/${tripId}/decision`);
  }

  if (board === undefined) return <Card><Loading /></Card>;
  if (board === null) return <FormError>לא הצלחנו לטעון את ההצעות. נסו לרענן את הדף.</FormError>;

  const [best, ...alternatives] = board.suggestions;
  const idea = [
    ...board.idea.destinations,
    ...board.idea.months.map((m) => MONTHS[m - 1]),
    board.idea.style,
    board.idea.nights && `${board.idea.nights.min}–${board.idea.nights.max} לילות`,
  ].filter((h): h is string => Boolean(h));

  return (
    <section aria-labelledby="board-title" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
        <h2 id="board-title" className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">הצעות לטיול</h2>
        <p className="text-slate-600">
          לפי {board.filledCount} מתוך {board.memberCount} שמילאו
        </p>
      </div>
      {idea.length > 0 && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
          מסודר גם לפי הרעיון:
          {idea.map((h) => (
            <Badge key={h} tone="violet">{h}</Badge>
          ))}
        </p>
      )}
      {board.ideaNotes.length > 0 && (
        <ul className="flex flex-col gap-1 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700">
          {board.ideaNotes.map((n) => (
            <li key={n} className="flex gap-2">
              <span aria-hidden className="text-indigo-600">ⓘ</span>
              {n}
            </li>
          ))}
        </ul>
      )}
      <FormError>{error}</FormError>

      {board.filledCount === 0 ? (
        <Card tone="brand"><p className="text-slate-700">ההצעות יופיעו אחרי שמישהו ימלא תאריכים ותקציב.</p></Card>
      ) : !best ? (
        <Card>
          <p className="text-slate-700">
            אין עדיין חבילה שמתאימה למישהו מהחברים. אפשר להוסיף חלונות תאריכים או להגדיל את התקציב.
          </p>
        </Card>
      ) : (
        <>
          <SuggestionCard
            s={best}
            filledCount={board.filledCount}
            nameOf={nameOf}
            inIds={votes[best.packageId] ?? []}
            myId={myId}
            onToggle={() => toggle(best.packageId)}
            busy={busy === best.packageId}
            onChoose={isOrganizer ? () => choose(best.packageId) : undefined}
          />
          {alternatives.length > 0 && (
            <>
              <h3 className="mt-4 text-xl font-bold text-slate-900">חלופות</h3>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {alternatives.map((s) => (
                  <SuggestionCard
                    key={s.packageId}
                    s={s}
                    filledCount={board.filledCount}
                    nameOf={nameOf}
                    inIds={votes[s.packageId] ?? []}
                    myId={myId}
                    onToggle={() => toggle(s.packageId)}
                    busy={busy === s.packageId}
                    onChoose={isOrganizer ? () => choose(s.packageId) : undefined}
                  />
                ))}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
