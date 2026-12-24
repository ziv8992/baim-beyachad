// GET /api/cron/refresh-packages: the weekly price refresh (Vercel Cron, see vercel.json).
// Vercel sends "Authorization: Bearer <CRON_SECRET>". Without it the route does nothing.
// ?all=1 refreshes every destination (for a manual first run); otherwise half of them.
import { timingSafeEqual } from "node:crypto";
import { refreshPackages } from "@/lib/server/refresh";

export const maxDuration = 300;

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  const sent = request.headers.get("authorization") ?? "";
  if (!secret) return false;
  const a = Buffer.from(sent);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  if (!authorized(request)) return Response.json({ error: "not allowed" }, { status: 401 });
  const all = new URL(request.url).searchParams.get("all") === "1";
  try {
    const report = await refreshPackages({ all });
    console.info("Price refresh:", JSON.stringify(report));
    return Response.json(report);
  } catch (e) {
    console.error("Price refresh failed:", (e as Error).message);
    return Response.json({ error: "refresh failed" }, { status: 500 });
  }
}
