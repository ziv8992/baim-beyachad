"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import type { Tables } from "./database.types";

type Profile = Pick<Tables<"profiles">, "id" | "username" | "display_name">;

type AuthState = {
  /** True until the browser has read the saved session. */
  loading: boolean;
  session: Session | null;
  profile: Profile | null;
};

const AuthContext = createContext<AuthState>({ loading: true, session: null, profile: null });

/** Keeps the signed-in user (and their profile) available to every page. */
export function AuthProvider({ children }: { children: ReactNode }) {
  // Without Supabase settings there is nothing to load.
  const [state, setState] = useState<AuthState>({ loading: Boolean(supabase), session: null, profile: null });

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let cancelled = false;

    async function apply(session: Session | null) {
      let profile: Profile | null = null;
      if (session) {
        const { data } = await client
          .from("profiles")
          .select("id, username, display_name")
          .eq("id", session.user.id)
          .maybeSingle();
        profile = data;
        // A saved session for an account that no longer exists: sign out locally.
        if (!profile) {
          await client.auth.signOut({ scope: "local" });
          session = null;
        }
      }
      if (!cancelled) setState({ loading: false, session, profile });
    }

    client.auth.getSession().then(({ data }) => apply(data.session));
    const { data: sub } = client.auth.onAuthStateChange((event, session) => {
      // Token refreshes don't change who is signed in.
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        // Run outside the auth callback, as supabase-js recommends.
        setTimeout(() => apply(session), 0);
      }
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  return <AuthContext value={state}>{children}</AuthContext>;
}

export function useAuth() {
  return useContext(AuthContext);
}
