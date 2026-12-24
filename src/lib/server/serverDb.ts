// Writes that only the server may do (packages, live checks, request counters).
// No service_role: the anon key + functions in the database that check CRON_SECRET.
// The database keeps only the secret's SHA-256 hash.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "../database.types";

export function cronSecret(): string | null {
  return process.env.CRON_SECRET || null;
}

export function anonClient(token?: string): SupabaseClient<Database> | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createClient<Database>(url, anonKey, {
    global: token ? { headers: { Authorization: `Bearer ${token}` } } : undefined,
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** The request counter for one provider and period. add=0 only reads it. */
export async function countRequests(client: SupabaseClient<Database>, provider: "ignav" | "serpapi", period: string, add: number) {
  const secret = cronSecret();
  if (!secret) throw new Error("CRON_SECRET is not set");
  const { data, error } = await client.rpc("server_count_requests", { p_secret: secret, p_provider: provider, p_period: period, p_add: add });
  if (error) throw new Error(`count requests: ${error.message}`);
  return data;
}

export async function upsertPackages(client: SupabaseClient<Database>, rows: Json) {
  const { data, error } = await client.rpc("server_upsert_packages", { p_secret: cronSecret() ?? "", p_rows: rows });
  if (error) throw new Error(`upsert packages: ${error.message}`);
  return data;
}

export async function cleanupPackages(client: SupabaseClient<Database>) {
  const { data, error } = await client.rpc("server_cleanup_packages", { p_secret: cronSecret() ?? "" });
  if (error) throw new Error(`cleanup packages: ${error.message}`);
  return data as { past: number; test: number };
}

export async function saveLiveCheck(client: SupabaseClient<Database>, tripId: string, packageId: number, check: Json) {
  const { error } = await client.rpc("server_save_live_check", {
    p_secret: cronSecret() ?? "",
    p_trip_id: tripId,
    p_package_id: packageId,
    p_check: check,
  });
  if (error) throw new Error(`save live check: ${error.message}`);
}

/** "YYYY-MM": SerpApi's free searches are counted per month. */
export const monthKey = () => new Date().toISOString().slice(0, 7);

/**
 * The signed-in user of a route request: the browser sends its Supabase access token,
 * and the server reads with it, so RLS applies exactly as in the browser.
 */
export async function userFromRequest(request: Request, tripId: string) {
  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return { error: Response.json({ error: "sign in required" }, { status: 401 }) };
  if (!/^[0-9a-f-]{36}$/i.test(tripId)) return { error: Response.json({ error: "trip not found" }, { status: 404 }) };
  const client = anonClient(token);
  if (!client) return { error: Response.json({ error: "Supabase is not configured" }, { status: 500 }) };
  const { data } = await client.auth.getUser(token);
  if (!data.user) return { error: Response.json({ error: "sign in required" }, { status: 401 }) };
  return { client, userId: data.user.id };
}
