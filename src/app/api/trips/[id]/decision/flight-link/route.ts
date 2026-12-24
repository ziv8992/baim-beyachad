// POST /api/trips/:id/decision/flight-link -> a booking link for the exact flight of the
// last live check (one Ignav request, only on click), or a search for the same route and dates.
import { flightLinkFor } from "@/lib/server/decision";
import { userFromRequest } from "@/lib/server/serverDb";

export async function POST(request: Request, ctx: RouteContext<"/api/trips/[id]/decision/flight-link">) {
  const { id } = await ctx.params;
  const user = await userFromRequest(request, id);
  if (user.error) return user.error;
  const result = await flightLinkFor(user.client, id, user.userId);
  if (result.status !== 200) return Response.json({ error: result.error }, { status: result.status });
  return Response.json({ url: result.url, exact: result.exact });
}
