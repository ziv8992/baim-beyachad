"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { db } from "@/lib/supabase";

/** Top bar: links for a signed-in user, with a live count of pending invitations. */
export function SiteHeader() {
  const { session, profile } = useAuth();
  const router = useRouter();
  const [pending, setPending] = useState(0);
  const userId = session?.user.id;

  useEffect(() => {
    if (!userId) return;
    const client = db();
    const load = async () => {
      const { count } = await client
        .from("invitations")
        .select("id", { count: "exact", head: true })
        .eq("invited_user", userId)
        .eq("status", "pending");
      setPending(count ?? 0);
    };
    load();
    const channel = client
      .channel(`my-invitations-${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "invitations", filter: `invited_user=eq.${userId}` }, load)
      .subscribe();
    return () => {
      client.removeChannel(channel);
    };
  }, [userId]);

  async function signOut() {
    await db().auth.signOut();
    router.push("/");
  }

  return (
    <header className="border-b border-stone-200 bg-white">
      <nav className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-5 py-3 sm:px-8">
        <Link href="/" className="me-auto text-lg font-extrabold">
          באים ביחד
        </Link>
        {session && profile ? (
          <>
            <Link href="/trips" className="flex min-h-12 items-center font-medium hover:underline">
              הטיולים שלי
            </Link>
            <Link href="/invitations" className="flex min-h-12 items-center gap-1.5 font-medium hover:underline">
              הזמנות שלי
              {pending > 0 && (
                <span className="rounded-full bg-amber-500 px-2 text-sm font-bold text-white" aria-label={`${pending} ממתינות`}>
                  {pending}
                </span>
              )}
            </Link>
            <span className="text-sm text-stone-500" dir="ltr">@{profile.username}</span>
            <button type="button" onClick={signOut} className="min-h-12 text-sm text-stone-600 hover:underline">
              יציאה
            </button>
          </>
        ) : (
          <Link href="/login" className="flex min-h-12 items-center font-medium hover:underline">
            כניסה / הרשמה
          </Link>
        )}
      </nav>
    </header>
  );
}
