import { getChatGPTUser } from "@/app/chatgpt-auth";
import { ntripAccessStatus, assertCanConfirmNtrip } from "@/lib/ntrip-access";
import { confirmNtripDisabled, pendingNtripApprovals, towerWorkflowStatus } from "@/lib/slack-lock-codes";

export const dynamic = "force-dynamic";
const json = (body: object, status = 200) => Response.json(body, {status, headers: {"Cache-Control": "private, no-store"}});

export async function GET() {
  const user = await getChatGPTUser();
  if (!user) return json({error: "Sign in to the dashboard."}, 401);
  const access = await ntripAccessStatus(user.email);
  const canConfirm = access.allowed;
  return json({canConfirm, accessError:access.error, requests: await pendingNtripApprovals(user.email!,canConfirm), workflows: await towerWorkflowStatus()});
}

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return json({error: "Confirm from the dashboard."}, 403);
  const user = await getChatGPTUser();
  if (!user) return json({error: "Sign in to confirm."}, 401);
  try { await assertCanConfirmNtrip(user.email); }
  catch(error) {const message=error instanceof Error?error.message:"NTRIP access could not be verified.";return json({error:message},message.startsWith("Only current")?403:503);}
  let input;
  try {
    const body = await request.text();
    if (body.length > 1024) return json({error: "Invalid confirmation."}, 400);
    input = JSON.parse(body);
  } catch { return json({error: "Invalid confirmation."}, 400); }
  if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).some(key => !["parentTs", "ntripDisabled"].includes(key)) ||
      typeof input.parentTs !== "string" || !/^\d+\.\d+$/.test(input.parentTs) || input.ntripDisabled !== true) return json({error: "Confirm that NTRIP is disabled for this request."}, 400);
  try { return json(await confirmNtripDisabled(input.parentTs, user.email!)); }
  catch (error) { return json({error: error instanceof Error ? error.message : "Code release could not be confirmed. Check the Slack thread."}, 409); }
}
