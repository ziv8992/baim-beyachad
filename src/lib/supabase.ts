import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/** True when both Supabase env vars are set (in .env.local or in Vercel). */
export const isSupabaseConfigured = Boolean(url && anonKey);

/**
 * The shared Supabase client. It uses only the public anon key, so it is safe
 * in the browser. It is null when the env vars are missing, so the site still
 * runs locally before Supabase is set up.
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url!, anonKey!)
  : null;
