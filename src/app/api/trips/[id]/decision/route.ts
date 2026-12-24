// POST /api/trips/:id/decision -> the chosen package, with a live price check
// (or one from the last 30 minutes). POST so it is never cached.
import { buildDecision } from "@/lib/server/decision";
import { userFromRequest } from "@/lib/server/serverDb";

export const maxDuration = 60;

export async function POST(request: Request, ctx: RouteContext<"/api/trips/[id]/decision">) {
  const { id } = await ctx.params;
  const user = await userFromRequest(request, id);
  if (user.error) return user.error;
  const result = await buildDecision(user.client, id, user.userId);
  if (result.status !== 200) return Response.json({ error: result.error }, { status: result.status });
  return Response.json(result.decision);
}
