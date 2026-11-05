import { getChatGPTUser } from "@/app/chatgpt-auth";
import { sendLoweringThread } from "@/lib/slack-lock-codes";
import { resolveRequesterSlackId } from "@/lib/slack-requesters";
import { env } from "cloudflare:workers";
import { getRtkSiteMembers } from "@/lib/lowering-eligibility";

export const dynamic = "force-dynamic";

function json(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) {
    return json({ error: "This request must come from the dashboard." }, 403);
  }
  const user = await getChatGPTUser();
  if (!user) return json({ error: "Sign in to request tower lowering." }, 401);

  let input: Record<string, unknown>;
  try {
    const body = await request.text();
    if (body.length > 2048) return json({ error: "Request is too large." }, 400);
    input = JSON.parse(body);
  } catch {
    return json({ error: "Invalid request." }, 400);
  }
  if (!input || typeof input !== "object" || Array.isArray(input) ||
      Object.keys(input).some(key => key !== "towerId" && key !== "siteName") ||
      typeof input.towerId !== "string" || !/^p2-tower-\d{1,8}$/.test(input.towerId) ||
      typeof input.siteName !== "string" || input.siteName.length > 300 ||
      /[\r\n\x00-\x1f]/.test(input.siteName) || !/\/Walmart-\d{4}(?:\/|$)/i.test(input.siteName)) {
    return json({ error: "Choose a tower and site from the dashboard." }, 400);
  }

  try {
    if (!env.DB) return json({ error: "Dashboard storage is not available." }, 503);
    const group = await getRtkSiteMembers(input.towerId);
    if (!group) return json({ error: "This tower is no longer in the current RTK tower directory. Refresh the dashboard." }, 409);
    if (group.towerIds.length < 2) return json({ error: "At least two RTK towers must be identified at this site before requesting lowering." }, 409);
    const { results } = await env.DB.prepare(`SELECT tower_id, rtk_status FROM tower_overrides WHERE tower_id IN (${group.towerIds.map(() => "?").join(",")})`)
      .bind(...group.towerIds).all<{ tower_id: string; rtk_status: string | null }>();
    // Towers without an override use the dashboard's existing Active default.
    if (results.some(tower => (tower.rtk_status ?? "Active") !== "Active")) {
      return json({ error: "All RTK towers at this site must be Active before requesting lowering. A tower is Not active or Surveying in progress. Refresh the dashboard to see the latest statuses." }, 409);
    }
    const requester = user.displayName.replace(/[\r\n\x00-\x1f]/g, " ").slice(0, 200);
    // Use only the platform-authenticated email, never a client-supplied handle.
    const requesterId = await resolveRequesterSlackId(user.email);
    const result = await sendLoweringThread(input.towerId, group.siteName, requester, requesterId, user.email);
    return json(requesterId ? result : { ...result, warning: [result.warning,
      "Your Slack account could not be matched; the request was sent with your name without a Slack ping."].filter(Boolean).join(" ") });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Could not confirm Slack delivery. Check the channel before trying again." }, 502);
  }
}
