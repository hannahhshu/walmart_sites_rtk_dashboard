import { getChatGPTUser } from "@/app/chatgpt-auth";
import { cancelLoweringRequest } from "@/lib/slack-lock-codes";

export const dynamic = "force-dynamic";
const json = (body:object,status=200) => Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});

export async function POST(request:Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return json({error:"Cancel from the dashboard."},403);
  const user = await getChatGPTUser();
  if (!user) return json({error:"Sign in to cancel a lowering request."},401);
  let input;
  try {
    const body = await request.text();
    if (body.length > 1024) return json({error:"Invalid cancellation."},400);
    input = JSON.parse(body);
  } catch { return json({error:"Invalid cancellation."},400); }
  if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).some(key=>key!=="parentTs") || typeof input.parentTs !== "string" || !/^\d+\.\d+$/.test(input.parentTs)) return json({error:"Choose a pending lowering request."},400);
  try { return json(await cancelLoweringRequest(input.parentTs,user.email!)); }
  catch (error) {
    const message = error instanceof Error ? error.message : "Cancellation could not be confirmed.";
    return json({error:message},message.startsWith("Only the requester") ? 403 : 409);
  }
}
