// POST /api/trips/:id/board -> the trip's suggestions board.
// The browser sends its Supabase access token; the server reads the data with it,
// so RLS applies exactly as in the browser (anon key only, no service_role).
// POST (not GET) so it is never cached.
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { buildBoard } from "@/lib/server/board";

export async function POST(request: Request, ctx: RouteContext<"/api/trips/[id]/board">) {
  const { id } = await ctx.params;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return Response.json({ error: "Supabase is not configured" }, { status: 500 });

  const token = request.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return Response.json({ error: "sign in required" }, { status: 401 });
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "trip not found" }, { status: 404 });

  const client = createClient<Database>(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: user } = await client.auth.getUser(token);
  if (!user.user) return Response.json({ error: "sign in required" }, { status: 401 });

  const result = await buildBoard(client, id, user.user.id);
  if (result.status !== 200) return Response.json({ error: result.error }, { status: result.status });
  return Response.json(result.board);
}
