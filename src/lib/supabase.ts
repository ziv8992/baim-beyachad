import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** True when both Supabase env vars are set (in .env.local or in Vercel). */
export const isSupabaseConfigured = Boolean(url && anonKey);

/**
 * The shared Supabase client. It uses only the public anon key, so it is safe
 * in the browser: every read and write is limited by RLS in the database.
 * It is null when the env vars are missing, so the site still runs locally
 * before Supabase is set up.
 */
export const supabase: SupabaseClient<Database> | null = isSupabaseConfigured
  ? createClient<Database>(url!, anonKey!)
  : null;

/** For code that runs only after AuthProvider confirmed Supabase is configured. */
export function db(): SupabaseClient<Database> {
  if (!supabase) throw new Error("Supabase is not configured");
  return supabase;
}
