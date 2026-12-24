"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase";
import { Loading } from "./ui";

/** Shows its children only to a signed-in user; others go to the login page. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { loading, session, profile } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !session) {
      const next = window.location.pathname;
      router.replace(`/login?next=${encodeURIComponent(next)}`);
    }
  }, [loading, session, router]);

  if (!isSupabaseConfigured) {
    return <p>Supabase לא מוגדר. צריך למלא את `.env.local`.</p>;
  }
  if (loading || !session || !profile) return <Loading />;
  return <>{children}</>;
}
