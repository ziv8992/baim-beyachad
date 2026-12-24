"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { db } from "@/lib/supabase";
import { Avatar, buttonClass, Logo } from "./ui";

/** Top bar: the logo, and links for a signed-in user with a live count of pending invitations. */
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

  const navLink = "flex min-h-12 items-center gap-1.5 rounded-full px-2 text-sm font-semibold sm:px-3 sm:text-base text-slate-700 transition hover:bg-slate-100 hover:text-indigo-700";

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-white/85 backdrop-blur">
      <nav className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-1 gap-y-1 px-4 py-2 sm:px-8">
        <Link href="/" className="me-1 flex min-h-12 items-center sm:me-6" aria-label="דף הבית">
          <Logo nameClassName={session ? "max-sm:sr-only" : ""} />
        </Link>
        {/* The links sit beside the logo; the account actions are pushed to the far side. */}
        <Link href="/#how" className={`${navLink} hidden md:flex`}>
          איך זה עובד
        </Link>
        {session && profile ? (
          <>
            <Link href="/trips" className={navLink}>
              הטיולים שלי
            </Link>
            <Link href="/invitations" className={navLink}>
              הזמנות שלי
              {pending > 0 && (
                <span className="rounded-full bg-amber-500 px-2 text-sm font-bold text-slate-900" aria-label={`${pending} ממתינות`}>
                  {pending}
                </span>
              )}
            </Link>
            <span className="ms-auto flex items-center gap-2">
              <span className="max-sm:hidden"><Avatar id={profile.id} name={profile.display_name} size="sm" /></span>
              <span className="hidden text-sm text-slate-500 sm:inline" dir="ltr">
                @{profile.username}
              </span>
            </span>
            <button type="button" onClick={signOut} className="min-h-12 rounded-full px-2 text-sm font-medium sm:px-3 text-slate-600 hover:bg-slate-100">
              יציאה
            </button>
            <Link href="/trips/new" className={buttonClass("primary", "min-h-11 px-5 max-sm:hidden")}>
              ✈ פותחים טיול
            </Link>
          </>
        ) : (
          <span className="ms-auto flex items-center gap-2">
            <Link href="/login" className={buttonClass("secondary", "min-h-11 px-5")}>
              התחברות
            </Link>
            <Link href="/trips/new" className={buttonClass("primary", "min-h-11 px-5 max-sm:hidden")}>
              ✈ פותחים טיול
            </Link>
          </span>
        )}
      </nav>
    </header>
  );
}
