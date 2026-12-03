import { env } from "cloudflare:workers";
import { canConfirmNtrip, ntripAccessStatus } from "./ntrip-access";
import { hasDashboardEditAccess } from "./dashboard-editors";
import { resolveRequesterSlackId } from "./slack-requesters";

// Normal delivery restored; keep both channels for historical cleanup/cancellation.
const ORIGINAL_CHANNEL = "C0C4DH5MTHB";
const CHANNEL: string = "C0C4DH5MTHB";
const KNOWN_CHANNELS = new Set([ORIGINAL_CHANNEL, "C0CF79RJJCD"]);
const TEST_CHANNEL = "C0CF79RJJCD";
const TEAM = "T1NMQSRKN";
const RESURVEYORS = "<!subteam^S0CF5RJNGP5|rtk-resurveyors>";
const MX_LEADS = "<!subteam^S0CH9607S1L|dallas-mx-leads>";
const THREE_HOURS = 3 * 60 * 60_000;
const HEALTH_WINDOW = 90 * 60_000;

function database() {
  if (!env.DB) throw new Error("Dashboard storage is unavailable.");
  return env.DB;
}

async function slack(method: "chat.postMessage" | "chat.update" | "chat.delete" | "auth.test" | "reactions.add", payload: object) {
  const token = await env.SECRET_SLACK_BOT_TOKEN?.get();
  if (!token?.startsWith("xoxb-")) throw new Error("Slack bot token is unavailable.");
  const response = await fetch(`https://slack.com/api/${method}`, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload), redirect: "manual", signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Slack HTTP ${response.status}.`);
  const result = await response.json() as { ok?: boolean; error?: string; ts?: string; channel?: string; team_id?: string; bot_id?: string };
  if (!result.ok) {
    const code = typeof result.error === "string" && /^[a-z_]+$/.test(result.error) ? result.error : "request_failed";
    // Already-deleted messages are a successful cleanup retry.
    if (method === "chat.delete" && code === "message_not_found") return result;
    if (method === "reactions.add" && code === "already_reacted") return result;
    throw new Error(`Slack ${code}.`);
  }
  return result;
}

async function post(text: string, parentTs?: string, allowMentions = false, confirmationId?: string, surveyId?: string, channelId = CHANNEL, confirmationActorId?: string, codeRequesterId?: string, codeRequesterName?: string, completionId?: string, codeDeletionNotice?: string, codeRtkStatusReminderActorId?: string) {
  if (!KNOWN_CHANNELS.has(channelId)) throw new Error("Invalid Slack destination.");
  if (confirmationActorId && !/^[UW][A-Z0-9]{8,}$/.test(confirmationActorId)) throw new Error("Invalid confirmation actor.");
  if (codeRequesterId && !/^[UW][A-Z0-9]{8,}$/.test(codeRequesterId)) throw new Error("Invalid requester ID.");
  if (codeRtkStatusReminderActorId && !/^[UW][A-Z0-9]{8,}$/.test(codeRtkStatusReminderActorId)) throw new Error("Invalid RTK status reminder actor.");
  const safeRequesterName = (codeRequesterName || "Requester").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
  const greeting = confirmationActorId ? `${codeRequesterId ? `<@${codeRequesterId}>` : safeRequesterName}` : undefined;
  const codeRtkStatusReminder = codeRtkStatusReminderActorId ? `<@${codeRtkStatusReminderActorId}>, please update this tower’s RTK Status to “Not active” in the dashboard now that NTRIP is disabled.` : undefined;
  const result = await slack("chat.postMessage", {
    channel: channelId, text: (greeting ? greeting + "\n\n" + text : text) + (codeRtkStatusReminder ? "\n\n" + codeRtkStatusReminder : "") + (codeDeletionNotice ? "\n\n" + codeDeletionNotice : ""), mrkdwn: allowMentions, unfurl_links: false, unfurl_media: false,
    blocks: [...(greeting ? [{type:"section",text:{type:"mrkdwn",text:greeting}}] : []), { type: "section", text: allowMentions ? { type: "mrkdwn", text } : { type: "plain_text", text, emoji: false } },
      ...(codeRtkStatusReminder ? [{type:"section",text:{type:"mrkdwn",text:codeRtkStatusReminder}}] : []),
      ...(codeDeletionNotice ? [{type:"section",text:{type:"plain_text",text:codeDeletionNotice,emoji:false}}] : []),
      ...(confirmationId ? [{type: "actions", elements: [
        {type: "button", text: {type: "plain_text", text: "Confirm NTRIP disabled"}, url: `https://walmart-dds-towers.zipline.chatgpt.site/?ntripRequest=${confirmationId}`},
        {type: "button", text: {type: "plain_text", text: "Cancel request"}, url: `https://walmart-dds-towers.zipline.chatgpt.site/?ntripRequest=${confirmationId}`},
      ]}] : []),
      ...(completionId ? [{type:"actions",elements:[{type:"button",text:{type:"plain_text",text:"Survey completed / close"},url:`https://walmart-dds-towers.zipline.chatgpt.site/?surveyComplete=${encodeURIComponent(completionId)}`}]}] : []),
      ...(surveyId ? [{type: "actions", elements: [{type: "button", text: {type: "plain_text", text: "I’ll do this survey"}, url: `https://walmart-dds-towers.zipline.chatgpt.site/?surveyClaim=${encodeURIComponent(surveyId)}`}]}] : [])],
    ...(parentTs ? { thread_ts: parentTs, reply_broadcast: false } : {}),
  });
  if (result.channel !== channelId || !result.ts || !/^\d+\.\d+$/.test(result.ts)) {
    throw new Error("Slack did not return a valid message ID.");
  }
  return result.ts;
}

export async function lockCodeCleanupStatus() {
  const db = database();
  const state = await db.prepare("SELECT checked_at, last_error FROM slack_lock_code_cleanup WHERE id = 1")
    .first<{ checked_at: number; last_error: string | null }>();
  const counts = await db.prepare("SELECT COUNT(*) AS pending, MIN(expires_at) AS next_due FROM slack_lock_code_messages WHERE deleted_at IS NULL AND code_message_ts IS NOT NULL")
    .first<{ pending: number; next_due: number | null }>();
  return { checkedAt: state?.checked_at || null, lastError: state?.last_error || null,
    healthy: Boolean(state && !state.last_error && Date.now() - state.checked_at < HEALTH_WINDOW),
    pending: counts?.pending || 0, nextDueAt: counts?.next_due || null,
    delayHours: 3, cleanupCadence: "hourly" };
}

export async function sendLoweringThread(towerId: string, siteName: string, requester: string, requesterId?: string, requesterEmail?: string) {
  const db = database();
  if (requesterId && !/^[UW][A-Z0-9]{8,}$/.test(requesterId)) throw new Error("Invalid Slack requester ID.");
  const confirmationId = crypto.randomUUID();
  const escape = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const requestText = `Tower lowering request\n\n${RESURVEYORS} Please disable NTRIP connection for tower ${towerId} at ${escape(siteName)}.\n\nRequested by: ${requesterId ? `<@${requesterId}>` : escape(requester)}\n\nOnce NTRIP is disabled, select “Confirm NTRIP disabled” below to confirm on the <https://walmart-dds-towers.zipline.chatgpt.site/?ntripRequest=${confirmationId}|dashboard>.`;
  let parentTs: string;
  try {
    parentTs = await post(requestText, undefined, true, confirmationId);
  } catch (error) {
    // Only retry via the old webhook when Slack definitively rejected posting.
    // Never fall back after an uncertain network outcome (which could duplicate it).
    if (!(error instanceof Error) || ![
      "Slack invalid_auth.", "Slack not_authed.", "Slack missing_scope.",
      "Slack not_in_channel.", "Slack token_revoked.", "Slack bot token is unavailable.",
    ].includes(error.message)) throw error;
    // The legacy webhook is pinned to the original channel.
    if (CHANNEL !== ORIGINAL_CHANNEL) throw error;
    const webhook = await env.SECRET_SLACK_WEBHOOK_URL?.get();
    if (!webhook || !/^https:\/\/hooks\.slack\.com\/services\//.test(webhook)) throw error;
    const response = await fetch(webhook, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({text: requestText, mrkdwn: true, blocks: [{type:"section",text:{type:"mrkdwn",text:requestText}}]}),
      redirect: "manual", signal: AbortSignal.timeout(15000),
    });
    if (!response.ok || (await response.text()).trim() !== "ok") throw error;
    return { sent: true, codeSent: false, warning: "Request sent through the existing webhook. Lock-code replies are unavailable until the Slack bot token is corrected." };
  }
  // Keep the request thread independently of whether a lock code can be posted.
  await db.prepare("INSERT INTO tower_lowering_threads (parent_ts,tower_id,channel_id,created_at) VALUES (?,?,?,?)")
    .bind(parentTs, towerId, CHANNEL, Date.now()).run();
  await db.prepare("INSERT INTO tower_ntrip_approvals (parent_ts,id,tower_id,site_name,requester,requester_email,created_at) VALUES (?,?,?,?,?,?,?)")
    .bind(parentTs, confirmationId, towerId, siteName, requester, requesterEmail?.trim().toLowerCase() || null, Date.now()).run();
  return { sent: true, codeSent: false, awaitingConfirmation: true, parentTs };
}

export async function pendingNtripApprovals(actorEmail: string, verifiedCanConfirm?: boolean) {
  const email = actorEmail.trim().toLowerCase();
  const editor = await hasDashboardEditAccess(email);
  const viewAll = editor || (verifiedCanConfirm ?? await canConfirmNtrip(email));
  const { results } = await database().prepare("SELECT a.id, a.parent_ts AS parentTs, a.tower_id AS towerId, a.site_name AS siteName, a.requester, a.requester_email AS requesterEmail, a.created_at AS createdAt, a.confirmed_at AS confirmedAt, a.status, a.cancelled_at AS cancelledAt, t.lowered_at AS loweredAt FROM tower_ntrip_approvals a LEFT JOIN tower_lowering_threads t ON t.parent_ts = a.parent_ts WHERE a.status NOT IN ('sent','cancelled') AND (? = 1 OR a.requester_email = ?) ORDER BY a.created_at DESC LIMIT 200")
    .bind(viewAll ? 1 : 0, email)
    .all<{id:string; parentTs:string; towerId:string; siteName:string; requester:string; requesterEmail:string|null; createdAt:number; confirmedAt:number|null; status:string; cancelledAt:number|null; loweredAt:number|null}>();
  return results.map(({requesterEmail, cancelledAt, loweredAt, ...row}) => ({...row,
    confirmable: row.status === "pending" && Date.now() - row.createdAt <= 24 * 60 * 60_000,
    canCancel: (editor || requesterEmail === email) && loweredAt === null && (row.status === "pending" || row.status === "cancel_failed" || (row.status === "cancelling" && (cancelledAt || 0) < Date.now() - 60_000)),
  }));
}

export async function cancelLoweringRequest(parentTs: string, actorEmail: string) {
  const db = database();
  const email = actorEmail.trim().toLowerCase();
  const row = await db.prepare("SELECT a.status, a.requester_email, t.channel_id, t.lowered_at FROM tower_ntrip_approvals a JOIN tower_lowering_threads t ON t.parent_ts = a.parent_ts WHERE a.parent_ts = ?")
    .bind(parentTs).first<{status:string; requester_email:string|null; channel_id:string; lowered_at:number|null}>();
  if (!row) throw new Error("Lowering request was not found.");
  if (row.requester_email !== email && !await hasDashboardEditAccess(email)) throw new Error("Only the requester or a dashboard editor can cancel this request.");
  if (row.status === "cancelled") return {cancelled:true};
  if (!KNOWN_CHANNELS.has(row.channel_id)) throw new Error("Invalid lowering request channel.");
  if (row.lowered_at !== null) throw new Error("This tower has already been reported lowered. This request cannot be cancelled.");
  if (!["pending", "cancel_failed", "cancelling"].includes(row.status)) throw new Error("This request cannot be cancelled after code release has started.");
  const now = Date.now();
  // Claim against approval atomically, before touching Slack. A failed/uncertain
  // deletion keeps approval blocked; retry only the same stored message ID.
  const claimed = await db.prepare("UPDATE tower_ntrip_approvals SET status = 'cancelling', cancelled_by = ?, cancelled_at = ? WHERE parent_ts = ? AND (status IN ('pending','cancel_failed') OR (status = 'cancelling' AND cancelled_at < ?)) AND NOT EXISTS (SELECT 1 FROM tower_lowering_threads WHERE parent_ts = ? AND lowered_at IS NOT NULL) AND NOT EXISTS (SELECT 1 FROM slack_lock_code_messages WHERE parent_ts = ?)")
    .bind(email, now, parentTs, now - 60_000, parentTs, parentTs).run();
  if (claimed.meta.changes !== 1) throw new Error("Cancellation or code release is already in progress. Refresh the dashboard.");
  try {
    await db.prepare("UPDATE tower_lowering_threads SET cancelled_at = ? WHERE parent_ts = ?").bind(now, parentTs).run();
    await slack("chat.delete", {channel:row.channel_id,ts:parentTs});
    await db.prepare("UPDATE tower_ntrip_approvals SET status = 'cancelled' WHERE parent_ts = ? AND status = 'cancelling' AND cancelled_at = ?")
      .bind(parentTs, now).run();
    return {cancelled:true};
  } catch {
    await db.prepare("UPDATE tower_ntrip_approvals SET status = 'cancel_failed' WHERE parent_ts = ? AND status = 'cancelling' AND cancelled_at = ?")
      .bind(parentTs, now).run();
    throw new Error("Slack deletion could not be confirmed. Approval remains blocked; retry cancellation.");
  }
}

type ConfirmedRequest = {tower_id:string; site_name:string; requester:string; requester_email:string|null;confirmed_by:string|null};

async function updateConfirmedNtripRequest(parentTs:string, approval:ConfirmedRequest) {
  try {
    const escape = (value:string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const requesterId = approval.requester_email ? await resolveRequesterSlackId(approval.requester_email) : undefined;
    const requester = requesterId ? `<@${requesterId}>` : escape(approval.requester);
    const confirmerId = approval.confirmed_by ? await resolveRequesterSlackId(approval.confirmed_by) : undefined;
    const confirmer = confirmerId ? `<@${confirmerId}>` : approval.confirmed_by ? escape(approval.confirmed_by) : "an authorized resurveyor";
    const text = `Tower lowering request\n\nTower ${approval.tower_id} at ${escape(approval.site_name)}.\n\nRequested by: ${requester}\n\nNTRIP disabled — confirmed by ${confirmer}. Lock code posted in this thread.\n\n${confirmer}, please change this tower’s RTK Status to “Not active” on the <https://walmart-dds-towers.zipline.chatgpt.site/|dashboard>.`;
    // Replace the exact parent, including all blocks, so neither action remains.
    // This update is safe to repeat and never reposts the code or changes timers.
    await slack("chat.update", {channel:CHANNEL,ts:parentTs,text,
      blocks:[{type:"section",text:{type:"mrkdwn",text}}]});
    return {};
  } catch {
    return {warning:"NTRIP confirmation and code delivery are saved, but the Slack request buttons could not be removed. Retry the confirmation to update the message without sending another code."};
  }
}

export async function confirmNtripDisabled(parentTs: string, actorEmail: string) {
  const access = await ntripAccessStatus(actorEmail);
  if(access.error)throw new Error("NTRIP access could not be verified: "+access.error);
  if(!access.allowed || !access.slackId)throw new Error("Only current @rtk-resurveyors members can confirm NTRIP is disabled.");
  const db = database();
  const approval = await db.prepare("SELECT tower_id, site_name, requester, requester_email, confirmed_by, status, created_at FROM tower_ntrip_approvals WHERE parent_ts = ?")
    .bind(parentTs).first<ConfirmedRequest & {status: string; created_at: number}>();
  if (!approval) throw new Error("Lowering request was not found.");
  const thread = await db.prepare("SELECT channel_id FROM tower_lowering_threads WHERE parent_ts = ?")
    .bind(parentTs).first<{channel_id:string}>();
  if (thread?.channel_id !== CHANNEL) throw new Error("This request belongs to the previous Slack channel. Create a new request in the current channel.");
  if (approval.status === "sent") return { sent: true, codeSent: true, alreadySent: true, ...await updateConfirmedNtripRequest(parentTs, approval) };
  if (Date.now() - approval.created_at > 24 * 60 * 60_000) throw new Error("This request has expired. Create a new lowering request.");
  const claimed = await db.prepare("UPDATE tower_ntrip_approvals SET status = 'sending', confirmed_by = ?, confirmed_at = ? WHERE parent_ts = ? AND status = 'pending'")
    .bind(actorEmail.trim().toLowerCase(), Date.now(), parentTs).run();
  if (claimed.meta.changes !== 1) throw new Error("Code release is already in progress or uncertain. Check the Slack thread before retrying.");
  try {
    approval.confirmed_by = actorEmail.trim().toLowerCase();
    const result = await releaseApprovedLockCode(approval.tower_id, approval.site_name, parentTs, access.slackId, approval.requester_email, approval.requester);
    await db.prepare("UPDATE tower_ntrip_approvals SET status = ? WHERE parent_ts = ?")
      .bind(result.codeSent ? "sent" : result.deliveryUncertain ? "uncertain" : "pending", parentTs).run();
    return result.codeSent ? { ...result, ...await updateConfirmedNtripRequest(parentTs, approval) } : result;
  } catch (error) {
    await db.prepare("UPDATE tower_ntrip_approvals SET status = 'uncertain' WHERE parent_ts = ?").bind(parentTs).run();
    throw error;
  }
}

async function releaseApprovedLockCode(towerId: string, siteName: string, parentTs: string, actorSlackId:string, requesterEmail:string|null, requesterName:string): Promise<{sent: boolean; codeSent: boolean; warning?: string; deliveryUncertain?: boolean}> {
  const db = database();
  const row = await db.prepare("SELECT lock_code FROM tower_overrides WHERE tower_id = ?")
    .bind(towerId).first<{ lock_code: string | null }>();
  if (!row?.lock_code?.trim()) {
    await post("No lock code is saved for this tower. A dashboard editor needs to add it.", parentTs);
    return { sent: true, codeSent: false, warning: "Request sent, but this tower has no saved lock code." };
  }
  if (!(await lockCodeCleanupStatus()).healthy) {
    return { sent: true, codeSent: false, warning: "Request sent. Lock code withheld because automatic cleanup is not ready or its last check failed." };
  }
  const id = crypto.randomUUID();
  const now = Date.now();
  // Register a durable job before posting. Never store the code in this queue.
  await db.prepare("INSERT INTO slack_lock_code_messages (id,tower_id,channel_id,parent_ts,created_at,expires_at) VALUES (?,?,?,?,?,?)")
    .bind(id, towerId, CHANNEL, parentTs, now, now + THREE_HOURS).run();
  let codeTs: string;
  try {
    const requesterId = requesterEmail ? await resolveRequesterSlackId(requesterEmail) : undefined;
    codeTs = await post(`Lock code: ${row.lock_code}`, parentTs, false, undefined, undefined, CHANNEL, actorSlackId, requesterId, requesterName, undefined, "This message will be deleted in 3 hours.", actorSlackId);
  } catch {
    await db.prepare("UPDATE slack_lock_code_messages SET last_error = ? WHERE id = ?")
      .bind("Code delivery not confirmed; inspect the original thread before retrying.", id).run();
    return { sent: true, codeSent: false, deliveryUncertain: true, warning: "Request sent, but code delivery could not be confirmed. Check its Slack thread before retrying." };
  }
  try {
    await db.prepare("UPDATE slack_lock_code_messages SET code_message_ts = ?, expires_at = ? WHERE id = ?")
      .bind(codeTs, Date.now() + THREE_HOURS, id).run();
  } catch {
    // Compensate if the message ID cannot be saved for automatic deletion.
    await slack("chat.delete", { channel: CHANNEL, ts: codeTs });
    throw new Error("Request sent; code reply removed because its cleanup job could not be saved.");
  }
  return { sent: true, codeSent: true };
}

export async function sendLoweredNoticeInRequestThread(towerId: string, loweredAt: number, text: string) {
  const db = database();
  // A request made after the observed lowering must not capture an older event.
  // Always choose the newest preceding request, including already completed ones,
  // so a subsequent lowering cannot accidentally reuse an older open request.
  const thread = await db.prepare("SELECT parent_ts, channel_id, lowered_at, cancelled_at FROM tower_lowering_threads WHERE tower_id = ? AND (created_at <= ? OR lowered_at = ?) ORDER BY CASE WHEN lowered_at = ? THEN 0 ELSE 1 END, created_at DESC, parent_ts DESC LIMIT 1")
    .bind(towerId, loweredAt, loweredAt, loweredAt).first<{ parent_ts: string; channel_id: string; lowered_at: number | null; cancelled_at:number|null }>();
  if (!thread || thread.cancelled_at !== null || (thread.lowered_at !== null && thread.lowered_at !== loweredAt)) return false;
  if (!KNOWN_CHANNELS.has(thread.channel_id)) throw new Error("Invalid lowering thread channel.");
  if (thread.channel_id !== CHANNEL) return false;
  // If Slack succeeded but the monitor state save failed, don't send it again.
  if (thread.lowered_at === loweredAt) return true;
  await post(text, thread.parent_ts);
  await db.prepare("UPDATE tower_lowering_threads SET lowered_at = ? WHERE parent_ts = ?")
    .bind(loweredAt, thread.parent_ts).run();
  return true;
}

export async function sendTowerLoweredNotice(towerId: string, loweredAt: number, text: string) {
  if (await sendLoweredNoticeInRequestThread(towerId, loweredAt, text)) return;
  // Without a request, the lowered notice starts this cycle's conversation.
  // Save the bot's verified message ID so raising/survey updates can reply to it.
  const parentTs = await post(text);
  await database().prepare("INSERT INTO tower_lowering_threads (parent_ts,tower_id,channel_id,created_at,lowered_at) VALUES (?,?,?,?,?)")
    .bind(parentTs, towerId, CHANNEL, Date.now(), loweredAt).run();
}

// Observe lowering without posting. The latest request is the cycle anchor until
// it has a survey reminder; short conflicting dock transitions cannot split it.
export async function recordTowerLoweringCycle(towerId:string, loweredAt:number) {
  const db=database();
  const thread=await db.prepare("SELECT t.parent_ts,t.channel_id,t.cancelled_at FROM tower_lowering_threads t JOIN tower_ntrip_approvals a ON a.parent_ts=t.parent_ts WHERE t.tower_id=? AND t.created_at<=? ORDER BY t.created_at DESC,t.parent_ts DESC LIMIT 1")
    .bind(towerId,loweredAt).first<{parent_ts:string;channel_id:string;cancelled_at:number|null}>();
  if(!thread || thread.cancelled_at!==null || thread.channel_id!==CHANNEL)return;
  if(await db.prepare("SELECT id FROM tower_survey_followups WHERE parent_ts=? LIMIT 1").bind(thread.parent_ts).first())return;
  await db.prepare("UPDATE tower_lowering_threads SET lowered_at=? WHERE parent_ts=?").bind(loweredAt,thread.parent_ts).run();
}

// Repair legacy standalone roots only when the preceding request has no prior survey.
async function canonicalSurveyParent(towerId:string,parentTs:string,cycleId:string,remindedAt:number) {
  const db=database();
  if(await db.prepare("SELECT parent_ts FROM tower_ntrip_approvals WHERE parent_ts=?").bind(parentTs).first())return parentTs;
  const root=await db.prepare("SELECT lowered_at,channel_id FROM tower_lowering_threads WHERE parent_ts=?").bind(parentTs).first<{lowered_at:number|null;channel_id:string}>();
  if(!root?.lowered_at || root.channel_id!==CHANNEL)return parentTs;
  const request=await db.prepare("SELECT t.parent_ts,t.channel_id,t.cancelled_at FROM tower_lowering_threads t JOIN tower_ntrip_approvals a ON a.parent_ts=t.parent_ts WHERE t.tower_id=? AND t.created_at<=? ORDER BY t.created_at DESC,t.parent_ts DESC LIMIT 1")
    .bind(towerId,root.lowered_at).first<{parent_ts:string;channel_id:string;cancelled_at:number|null}>();
  if(!request || request.cancelled_at!==null || request.channel_id!==CHANNEL)return parentTs;
  if(await db.prepare("SELECT id FROM tower_survey_followups WHERE parent_ts=? AND id<>? AND reminded_at<=? LIMIT 1").bind(request.parent_ts,cycleId,remindedAt).first())return parentTs;
  return request.parent_ts;
}

export async function sendRaisedSurveyReminder(towerId: string, siteName: string, raisedAt: number, loweredAt: number | null, text: string) {
  const db = database();
  const id = `${towerId}:${raisedAt}`;
  if (await db.prepare("SELECT id FROM tower_survey_followups WHERE id = ?").bind(id).first()) return;
  // Follow the completed lowering cycle, even if a newer request has since been made.
  const thread = await db.prepare("SELECT parent_ts, channel_id FROM tower_lowering_threads WHERE tower_id = ? AND lowered_at = ? AND lowered_at <= ? AND cancelled_at IS NULL ORDER BY created_at DESC LIMIT 1")
    .bind(towerId, loweredAt, raisedAt).first<{ parent_ts: string; channel_id: string }>();
  if (thread && !KNOWN_CHANNELS.has(thread.channel_id)) throw new Error("Invalid survey thread channel.");
  const parentTs = thread?.channel_id === CHANNEL ? await canonicalSurveyParent(towerId,thread.parent_ts,id,Date.now()) : undefined;
  // Includes request roots and unrequested lowered-alert roots. Older cycles
  // with no saved root retain a standalone reminder as their follow-up parent.
  const reminderTs = await post(text, parentTs, true, undefined, id);
  const now = Date.now();
  await db.prepare("INSERT INTO tower_survey_followups (id,tower_id,site_name,parent_ts,reminder_ts,reminded_at,due_at,channel_id,reminder_text) VALUES (?,?,?,?,?,?,?,?,?)")
    .bind(id, towerId, siteName, parentTs || reminderTs, reminderTs, now, now + 24 * 60 * 60_000, CHANNEL, text).run();
}

// Called under the monitor's existing lease, independent of current tower position.
export async function sendDueSurveyFollowups() {
  const db = database();
  const rows = await db.prepare("SELECT id,tower_id,site_name,parent_ts,channel_id,claimed_slack_id,reminded_at FROM tower_survey_followups WHERE followup_ts IS NULL AND completed_at IS NULL AND claimed_at IS NOT NULL AND id NOT LIKE 'test-survey:%' AND MAX(due_at,claimed_at + 86400000) <= ? ORDER BY due_at LIMIT 50")
    .bind(Date.now()).all<{ id: string; tower_id: string; site_name: string; parent_ts: string; channel_id:string; claimed_slack_id:string|null;reminded_at:number }>();
  let sent = 0;
  for (const row of rows.results) {
    if (!KNOWN_CHANNELS.has(row.channel_id)) throw new Error("Invalid follow-up channel.");
    const site = row.site_name.replace(/[<>&\r\n]/g, " ");
    if(row.channel_id===CHANNEL) {
      const canonical=await canonicalSurveyParent(row.tower_id,row.parent_ts,row.id,row.reminded_at);
      if(canonical!==row.parent_ts) {
        await db.prepare("UPDATE tower_survey_followups SET parent_ts=? WHERE id=? AND parent_ts=?").bind(canonical,row.id,row.parent_ts).run();
        row.parent_ts=canonical;
      }
    }
    const recipient = RESURVEYORS;
    const ts = await post(`${recipient} Survey completion follow-up: it has been at least 24 hours since this RTK survey was claimed for tower ${row.tower_id.replace('p2-tower-', '')} at ${site}. Please confirm completion with “Survey completed / close” below. If the survey is still pending, please share the status in this thread.`, row.channel_id === CHANNEL ? row.parent_ts : undefined, true, undefined, undefined, CHANNEL, undefined, undefined, undefined, row.id);
    await db.prepare("UPDATE tower_survey_followups SET followup_ts = ? WHERE id = ?")
      .bind(ts, row.id).run();
    sent++;
  }
  return sent;
}

export async function surveyFollowupStatus() {
  const row = await database().prepare("SELECT COUNT(*) AS pending, MIN(MAX(due_at,claimed_at + 86400000)) AS next_due FROM tower_survey_followups WHERE followup_ts IS NULL AND completed_at IS NULL AND claimed_at IS NOT NULL AND id NOT LIKE 'test-survey:%'")
    .first<{ pending: number; next_due: number | null }>();
  return { pending: row?.pending || 0, nextDueAt: row?.next_due || null, delayHours: 24, startsFrom: "survey-claim", cadence: "hourly" };
}

export async function cleanupExpiredLockCodes() {
  const db = database();
  const now = Date.now();
  let deleted = 0;
  let failed = 0;
  try {
    const auth = await slack("auth.test", {});
    if (auth.team_id !== TEAM || !auth.bot_id) throw new Error("Slack token is not a Zipline bot token.");
    const rows = await db.prepare("SELECT id, channel_id, parent_ts, code_message_ts FROM slack_lock_code_messages WHERE deleted_at IS NULL AND code_message_ts IS NOT NULL AND expires_at <= ? AND lease_until < ? ORDER BY expires_at LIMIT 50")
      .bind(now, now).all<{ id: string; channel_id: string; parent_ts: string; code_message_ts: string }>();
    for (const row of rows.results) {
      const lease = crypto.randomUUID();
      const claimed = await db.prepare("UPDATE slack_lock_code_messages SET lease_until = ?, lease_id = ? WHERE id = ? AND deleted_at IS NULL AND lease_until < ?")
        .bind(now + 5 * 60_000, lease, row.id, now).run();
      if (!claimed.meta.changes) continue;
      try {
        if (!KNOWN_CHANNELS.has(row.channel_id) || row.code_message_ts === row.parent_ts) throw new Error("Invalid cleanup target.");
        await slack("chat.delete", { channel: row.channel_id, ts: row.code_message_ts });
        await db.prepare("UPDATE slack_lock_code_messages SET deleted_at = ?, last_error = NULL, lease_until = 0 WHERE id = ? AND lease_id = ?")
          .bind(Date.now(), row.id, lease).run();
        deleted++;
      } catch (error) {
        failed++;
        await db.prepare("UPDATE slack_lock_code_messages SET last_error = ?, lease_until = 0 WHERE id = ? AND lease_id = ?")
          .bind(error instanceof Error ? error.message : "Cleanup failed.", row.id, lease).run();
      }
    }
    const unknown = await db.prepare("SELECT COUNT(*) AS n FROM slack_lock_code_messages WHERE deleted_at IS NULL AND code_message_ts IS NULL AND created_at < ?")
      .bind(now - 5 * 60_000).first<{ n: number }>();
    failed += unknown?.n || 0;
    await db.prepare("INSERT INTO slack_lock_code_cleanup (id,checked_at,last_error) VALUES (1,?,?) ON CONFLICT(id) DO UPDATE SET checked_at=excluded.checked_at,last_error=excluded.last_error")
      .bind(now, failed ? `${failed} cleanup job(s) require attention.` : null).run();
    return { deleted, failed, ...(await lockCodeCleanupStatus()) };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Cleanup failed.";
    await db.prepare("INSERT INTO slack_lock_code_cleanup (id,checked_at,last_error) VALUES (1,?,?) ON CONFLICT(id) DO UPDATE SET checked_at=excluded.checked_at,last_error=excluded.last_error")
      .bind(now, message).run();
    throw new Error(message);
  }
}

// Survey volunteering is separate from NTRIP approval and Zerp assignment.
type SurveyRow = {completed_by:string|null;completed_name:string|null;completed_slack_id:string|null;completed_at:number|null;completion_notice_ts:string|null;completion_notice_state:string|null;followup_ts:string|null;reminded_at:number;id:string; tower_id:string; site_name:string; parent_ts:string; reminder_ts:string; channel_id:string; reminder_text:string|null; claimed_by:string|null; claimed_name:string|null; claimed_slack_id:string|null; claimed_at:number|null; claim_notice_ts:string|null; claim_notice_state:string|null};
function isSurveyTarget(row:SurveyRow) {
  return (row.id.startsWith("test-survey:") ? row.channel_id === TEST_CHANNEL : row.channel_id === CHANNEL) && /^\d+\.\d+$/.test(row.parent_ts) && /^\d+\.\d+$/.test(row.reminder_ts);
}
const SURVEY_COLUMNS = "completed_by,completed_name,completed_slack_id,completed_at,completion_notice_ts,completion_notice_state,followup_ts,reminded_at,id,tower_id,site_name,parent_ts,reminder_ts,channel_id,reminder_text,claimed_by,claimed_name,claimed_slack_id,claimed_at,claim_notice_ts,claim_notice_state";

export async function getSurveyClaim(id:string, actorUserId:string) {
  const row = await database().prepare(`SELECT ${SURVEY_COLUMNS} FROM tower_survey_followups WHERE id = ?`).bind(id).first<SurveyRow>();
  if (!row || !isSurveyTarget(row)) throw new Error("This survey is unavailable in the current Slack channel.");
  const parentTs=row.id.startsWith("test-survey:") ? row.parent_ts : await canonicalSurveyParent(row.tower_id,row.parent_ts,row.id,row.reminded_at);
  return {testOnly:row.id.startsWith("test-survey:"), id:row.id, towerId:row.tower_id, siteName:row.site_name, claimedName:row.claimed_name,
    claimedSlackId:row.claimed_slack_id, claimedAt:row.claimed_at, isMine:row.claimed_by === actorUserId,
    canClaim:!row.claimed_by && !row.completed_by, noticeState:row.claim_notice_state,
    completedAt:row.completed_at,completedName:row.completed_name,completedSlackId:row.completed_slack_id,completionNoticeState:row.completion_notice_state,completedIsMine:row.completed_by===actorUserId,canComplete:!row.completed_by,
    slackUrl:`https://flyzipline.enterprise.slack.com/archives/${row.channel_id}/p${parentTs.replace('.', '')}`};
}

function surveyAssignmentText(slackId:string) {
  return `Surveyor = <@${slackId}>\nPlease change RTK Status to “Surveying in progress” on the <https://walmart-dds-towers.zipline.chatgpt.site/|dashboard>.\n\n${MX_LEADS}, please create a work order and assign it to <@${slackId}>.\nShare the work order link in this thread.`;
}

async function updateSurveyClaimMessage(row:SurveyRow) {
  if (!row.claimed_slack_id || !/^[UW][A-Z0-9]{8,}$/.test(row.claimed_slack_id)) throw new Error("Invalid survey owner.");
  const text = row.reminder_text || `RTK survey requested for tower ${row.tower_id} at ${row.site_name.replace(/[<>&\r\n]/g, ' ')}.`;
  // Remove the claim action without repeating the assignment or pinging anyone.
  // The assignment and work-order instructions appear only in the immediate reply.
  await slack("chat.update", {channel:row.channel_id, ts:row.reminder_ts, text,
    blocks:[{type:"section",text:{type:"mrkdwn",text}}]});
}

export async function claimSurvey(id:string, actor:{userId:string; email:string; displayName:string; slackId:string}) {
  const db = database();
  const actorId = actor.userId;
  const access = await ntripAccessStatus(actor.email);
  if(access.error)throw new Error("Survey access could not be verified: "+access.error);
  if(!access.allowed)throw new Error("Only current @rtk-resurveyors members can claim a survey.");
  if(actor.slackId!==access.slackId)throw new Error("Survey identity does not match the verified Slack account.");
  if (!actorId || !/^[UW][A-Z0-9]{8,}$/.test(actor.slackId)) throw new Error("A verified Slack account is required to claim a survey.");
  let row = await db.prepare(`SELECT ${SURVEY_COLUMNS} FROM tower_survey_followups WHERE id = ?`).bind(id).first<SurveyRow>();
  if (!row || !isSurveyTarget(row)) throw new Error("This survey is unavailable in the current Slack channel.");
  if (row.completed_by)throw new Error("This survey has already been completed and closed.");
  if (row.claimed_by && row.claimed_by !== actorId) throw new Error("Someone has already claimed this survey. Check its Slack thread.");
  if (!row.claimed_by) {
    const claimedAt=Date.now();
    const won = await db.prepare("UPDATE tower_survey_followups SET claimed_by = ?, claimed_name = ?, claimed_slack_id = ?, claimed_at = ?, due_at = ?, claim_notice_state = 'sending' WHERE id = ? AND claimed_by IS NULL AND completed_by IS NULL")
      .bind(actorId, actor.displayName.replace(/[\r\n\x00-\x1f]/g,' ').slice(0,200), actor.slackId, claimedAt, claimedAt+24*60*60_000, id).run();
    if (won.meta.changes !== 1) throw new Error("This survey was just claimed. Refresh to see its owner.");
  } else if (row.claim_notice_state === 'sent') {
    try { await updateSurveyClaimMessage(row); return {claimed:true, alreadyClaimed:true}; }
    catch { return {claimed:true, alreadyClaimed:true, warning:"Your claim is saved. The Slack reminder could not be updated; use the thread reply."}; }
  } else if (row.claim_notice_state === 'retryable') {
    const won = await db.prepare("UPDATE tower_survey_followups SET claim_notice_state = 'sending' WHERE id = ? AND claimed_by = ? AND claim_notice_state = 'retryable'").bind(id,actorId).run();
    if (won.meta.changes !== 1) throw new Error("Claim notification is already in progress. Check Slack.");
  } else {
    return {claimed:true, alreadyClaimed:true, warning:"Your claim is saved, but Slack delivery is in progress or uncertain. Check the thread; do not post another claim."};
  }
  row = (await db.prepare(`SELECT ${SURVEY_COLUMNS} FROM tower_survey_followups WHERE id = ?`).bind(id).first<SurveyRow>())!;
  if(!row.id.startsWith("test-survey:")) {
    const canonical=await canonicalSurveyParent(row.tower_id,row.parent_ts,row.id,row.reminded_at);
    if(canonical!==row.parent_ts) {
      await db.prepare("UPDATE tower_survey_followups SET parent_ts=? WHERE id=? AND parent_ts=?").bind(canonical,row.id,row.parent_ts).run();
      row.parent_ts=canonical;
    }
  }
  try {

    const notice = row.id.startsWith("test-survey:") ? `THIS IS A TEST — <@${row.claimed_slack_id}> has volunteered for this synthetic survey. The claim and thread reply work; do not create a real work order or move a tower.` : surveyAssignmentText(row.claimed_slack_id!);
    const ts = await post(notice,row.parent_ts,true,undefined,undefined,row.channel_id);
    await db.prepare("UPDATE tower_survey_followups SET claim_notice_ts = ?, claim_notice_state = 'sent' WHERE id = ?").bind(ts,id).run();
  } catch (error) {
    const definitive = error instanceof Error && /^Slack (invalid_auth|not_authed|missing_scope|not_in_channel|channel_not_found|token_revoked)\.$/.test(error.message);
    await db.prepare("UPDATE tower_survey_followups SET claim_notice_state = ? WHERE id = ?").bind(definitive ? 'retryable' : 'uncertain',id).run();
    return {claimed:true, warning:definitive ? "Your claim is saved, but Slack rejected the notification. Retry after bot access is fixed." : "Your claim is saved, but Slack delivery could not be confirmed. Check the thread before taking any further action."};
  }
  try { await updateSurveyClaimMessage(row); return {claimed:true}; }
  catch { return {claimed:true, warning:"Your claim is saved and posted in the thread. The reminder label could not be updated; use the thread reply."}; }
}

async function updateCompletedSurveyMessages(row:SurveyRow) {
  const testOnly=row.id.startsWith("test-survey:");
  const text=`${testOnly?"THIS IS A TEST — ":""}*Survey completed*\n\n<@${row.completed_slack_id}> completed and closed the RTK survey for tower ${row.tower_id} at ${row.site_name.replace(/[<>&\r\n]/g,' ')}.${testOnly?" No equipment or status changes are needed.":` <@${row.completed_slack_id}>, please update RTK Status on the dashboard based on NTRIP: choose “Active” if NTRIP is enabled, or “Not active, survey completed” if the survey is complete and NTRIP remains disabled. If NTRIP status is unclear, confirm it before changing RTK Status.`}`;
  const failures:string[]=[];
  try {
    await slack("reactions.add",{channel:row.channel_id,timestamp:row.parent_ts,name:"white_check_mark"});
  } catch(error) {
    failures.push(error instanceof Error && error.message === "Slack missing_scope."
      ? "The completion reaction requires the Slack bot’s reactions:write permission."
      : "The completion reaction could not be added; retry this confirmation to repair it.");
  }
  for(const ts of new Set([row.reminder_ts,row.followup_ts].filter((ts):ts is string=>Boolean(ts)))) {
    try { await slack("chat.update",{channel:row.channel_id,ts,text,blocks:[{type:"section",text:{type:"mrkdwn",text}}]}); }
    catch { failures.push("Old Slack buttons could not be removed; their links cannot duplicate closure."); }
  }
  if(failures.length)throw new Error([...new Set(failures)].join(" "));
}

export async function completeSurvey(id:string,actor:{userId:string;email:string;displayName:string;slackId:string}) {
  const access=await ntripAccessStatus(actor.email);
  if(access.error)throw new Error("Survey access could not be verified: "+access.error);
  if(!access.allowed || !access.slackId)throw new Error("Only current @rtk-resurveyors members can complete a survey.");
  if(!actor.userId || actor.slackId!==access.slackId)throw new Error("Survey identity does not match the verified Slack account.");
  const db=database();let row=await db.prepare(`SELECT ${SURVEY_COLUMNS} FROM tower_survey_followups WHERE id=?`).bind(id).first<SurveyRow>();
  if(!row || !isSurveyTarget(row))throw new Error("This survey is unavailable in the current Slack channel.");
  if(!row.completed_by && row.claim_notice_state==='sending')throw new Error("Survey claim notification is still in progress. Please retry shortly.");
  if(row.completed_by) {
    if(row.completion_notice_state==='sent') {
      try{await updateCompletedSurveyMessages(row);return {completed:true,alreadyCompleted:true};}
      catch(error){return {completed:true,alreadyCompleted:true,warning:"Survey closure is saved. "+(error instanceof Error?error.message:"Slack completion markers could not be updated.")};}
    }
    if(row.completed_by!==actor.userId || row.completion_notice_state!=='retryable')return {completed:true,alreadyCompleted:true,warning:"This survey is closed. Slack delivery is in progress or uncertain; check its thread before retrying."};
    const retry=await db.prepare("UPDATE tower_survey_followups SET completion_notice_state='sending' WHERE id=? AND completed_by=? AND completion_notice_state='retryable'").bind(id,actor.userId).run();
    if(retry.meta.changes!==1)throw new Error("Completion notification is already in progress.");
  } else {
    const won=await db.prepare("UPDATE tower_survey_followups SET completed_by=?,completed_name=?,completed_slack_id=?,completed_at=?,completion_notice_state='sending' WHERE id=? AND completed_by IS NULL")
      .bind(actor.userId,actor.displayName.replace(/[\r\n\x00-\x1f]/g,' ').slice(0,200),actor.slackId,Date.now(),id).run();
    if(won.meta.changes!==1)throw new Error("This survey was just closed. Refresh to see who completed it.");
  }
  row=(await db.prepare(`SELECT ${SURVEY_COLUMNS} FROM tower_survey_followups WHERE id=?`).bind(id).first<SurveyRow>())!;
  if(!row.id.startsWith('test-survey:')) {
    const canonical=await canonicalSurveyParent(row.tower_id,row.parent_ts,row.id,row.reminded_at);
    if(canonical!==row.parent_ts){await db.prepare("UPDATE tower_survey_followups SET parent_ts=? WHERE id=?").bind(canonical,id).run();row.parent_ts=canonical;}
  }
  try {
    const testOnly=row.id.startsWith('test-survey:');
    const text=`${testOnly?"THIS IS A TEST — ":""}*Survey completed*\n\n<@${row.completed_slack_id}> completed and closed the RTK survey for tower ${row.tower_id} at ${row.site_name.replace(/[<>&\r\n]/g,' ')}.\n\n${testOnly?"No real survey, work order or dashboard status change is required.":`<@${row.completed_slack_id}>, please update RTK Status on the <https://walmart-dds-towers.zipline.chatgpt.site/|dashboard> based on NTRIP: choose “Active” if NTRIP is enabled, or “Not active, survey completed” if the survey is complete and NTRIP remains disabled. If NTRIP status is unclear, confirm it before changing RTK Status.`}`;
    const ts=await post(text,row.parent_ts,true,undefined,undefined,row.channel_id);
    await db.prepare("UPDATE tower_survey_followups SET completion_notice_ts=?,completion_notice_state='sent' WHERE id=?").bind(ts,id).run();row.completion_notice_state='sent';
  } catch(error) {
    const definitive=error instanceof Error && /^Slack (invalid_auth|not_authed|missing_scope|not_in_channel|channel_not_found|token_revoked)\.$/.test(error.message);
    await db.prepare("UPDATE tower_survey_followups SET completion_notice_state=? WHERE id=?").bind(definitive?'retryable':'uncertain',id).run();
    return {completed:true,warning:definitive?"Survey closure is saved, but Slack rejected the notification. The same closer can retry after bot access is fixed.":"Survey closure is saved, but Slack delivery could not be confirmed. Check the thread; do not repost."};
  }
  try{await updateCompletedSurveyMessages(row);return {completed:true};}
  catch(error){return {completed:true,warning:"Survey closure is saved and posted. "+(error instanceof Error?error.message:"Slack completion markers could not be updated.")};}
}

// Owner-triggered fixtures never enter the operational monitor or touch equipment.
export async function testSurveyClaim(requestId:string, action:"create"|"followup", actorUserId:string) {
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(requestId)) throw new Error("Invalid test request ID.");
  const db=database(), id="test-survey:"+requestId;
  let row=await db.prepare(`SELECT ${SURVEY_COLUMNS} FROM tower_survey_followups WHERE id = ?`).bind(id).first<SurveyRow>();
  if(action==="create" && !row){
    const text="THIS IS A TEST — RTK survey volunteering\n\nThis is a synthetic survey for testing the I’ll do this survey button. No tower needs surveying or lowering. No real work order should be created. Select the button and confirm on the dashboard to test your Slack mention and the thread reply.";
    const now=Date.now();
    // Reserve before posting. Repeating an uncertain create can never repost it.
    const won=await db.prepare("INSERT OR IGNORE INTO tower_survey_followups (id,tower_id,site_name,parent_ts,reminder_ts,reminded_at,due_at,channel_id,reminder_text) VALUES (?,?,?,?,?,?,?,?,?)").bind(id,"TEST ONLY","Synthetic survey — no real equipment","pending","pending",now,now+24*60*60_000,TEST_CHANNEL,text).run();
    if(won.meta.changes!==1)throw new Error("Test creation already started. Inspect the test channel before retrying.");
    const ts=await post(text,undefined,true,undefined,id,TEST_CHANNEL);
    await db.prepare("UPDATE tower_survey_followups SET parent_ts = ?, reminder_ts = ? WHERE id = ?").bind(ts,ts,id).run();
  }
  row=await db.prepare(`SELECT ${SURVEY_COLUMNS} FROM tower_survey_followups WHERE id = ?`).bind(id).first<SurveyRow>();
  if(!row || !isSurveyTarget(row))throw new Error("Test creation is unavailable or its Slack delivery is uncertain. Inspect the test channel.");
  if(action==="followup"){
    if(!row.claimed_slack_id || !row.claimed_by)throw new Error("Claim the test survey first.");
    const won=await db.prepare("UPDATE tower_survey_followups SET followup_ts = 'sending' WHERE id = ? AND followup_ts IS NULL").bind(id).run();
    if(won.meta.changes===1){
      const ts=await post(`THIS IS A TEST — @rtk-resurveyors survey completion follow-up preview (group mention suppressed in this test). In a real cycle this arrives after 24 hours on the next successful hourly check. Please confirm the test claim appeared correctly. No survey or work order is required.`,row.parent_ts,true,undefined,undefined,TEST_CHANNEL);
      await db.prepare("UPDATE tower_survey_followups SET followup_ts = ? WHERE id = ?").bind(ts,id).run();
    }
  }
  return {...await getSurveyClaim(id,actorUserId),testOnly:true,claimUrl:`https://walmart-dds-towers.zipline.chatgpt.site/?surveyClaim=${encodeURIComponent(id)}`};
}


export async function towerWorkflowStatus() {
  const db=database();
  const approvals=await db.prepare("SELECT a.id,a.tower_id,a.parent_ts,a.created_at,a.status,a.confirmed_by,a.confirmed_at,t.lowered_at FROM tower_ntrip_approvals a LEFT JOIN tower_lowering_threads t ON t.parent_ts=a.parent_ts WHERE a.parent_ts=(SELECT b.parent_ts FROM tower_ntrip_approvals b WHERE b.tower_id=a.tower_id ORDER BY b.created_at DESC,b.parent_ts DESC LIMIT 1) ORDER BY a.created_at DESC LIMIT 200").all<{id:string;tower_id:string;parent_ts:string;created_at:number;status:string;confirmed_by:string|null;confirmed_at:number|null;lowered_at:number|null}>();
  const surveys=await db.prepare("SELECT f.id,f.tower_id,f.parent_ts,f.reminded_at,f.claimed_name,f.claimed_slack_id,f.claimed_at,f.claim_notice_state,f.followup_ts,f.completed_at,f.completed_name,f.completed_slack_id FROM tower_survey_followups f WHERE f.id NOT LIKE 'test-survey:%' AND f.id=(SELECT b.id FROM tower_survey_followups b WHERE b.tower_id=f.tower_id AND b.id NOT LIKE 'test-survey:%' ORDER BY b.reminded_at DESC,b.id DESC LIMIT 1) ORDER BY f.reminded_at DESC LIMIT 200").all<{id:string;tower_id:string;parent_ts:string;reminded_at:number;claimed_name:string|null;claimed_slack_id:string|null;claimed_at:number|null;claim_notice_state:string|null;followup_ts:string|null;completed_at:number|null;completed_name:string|null;completed_slack_id:string|null}>();
  const saved=await db.prepare("SELECT state_json FROM tower_alert_monitor WHERE id=1").first<{state_json:string}>();
  let observations:Record<string,{lowered:boolean;at:number;raisedAt:number|null}>={};try{observations=JSON.parse(saved?.state_json||"{}").towers||{}}catch{}
  const result:Record<string,object>={};
  const labels:Record<string,string>={pending:"Awaiting NTRIP confirmation",sending:"Code release in progress",uncertain:"Check Slack — delivery uncertain",cancelling:"Cancelling request",cancel_failed:"Cancellation needs attention",cancelled:"Request cancelled",sent:"NTRIP confirmed · code released"};
  for(const a of approvals.results){
    let label=labels[a.status]||"Check request status",tone="waiting";
    if(a.status==='pending' && a.confirmed_at)label="NTRIP confirmed · code withheld";
    if(a.status==='pending' && Date.now()-a.created_at>24*60*60_000)label="Request expired";
    const o=observations[a.tower_id];let detail=a.confirmed_by && a.confirmed_at ? "Confirmed by "+a.confirmed_by.split('@')[0].replace(/[._]/g,' '):"";
    if(a.status==='sent'){
      tone="confirmed";
      if(o && o.at>=a.created_at && Date.now()-o.at<=90*60_000 && o.lowered){label="Maintenance · tower observed lowered";detail+=" · observed position";}
      else if(o && o.at>=a.created_at && Date.now()-o.at<=90*60_000 && o.raisedAt && (a.lowered_at || o.raisedAt>=a.created_at)){label="Raised · awaiting resurvey reminder";}
      else detail+=" · waiting for current position evidence";
    }
    if(['uncertain','cancel_failed','sending','cancelling'].includes(a.status))tone="attention";
    result[a.tower_id]={requestId:a.id,label,tone,detail,parentTs:a.parent_ts,updatedAt:a.confirmed_at||a.created_at};
  }
  for(const f of surveys.results){
    const a=approvals.results.find(a=>a.tower_id===f.tower_id);
    if(a && a.created_at>f.reminded_at)continue;
    const parentTs=await canonicalSurveyParent(f.tower_id,f.parent_ts,f.id,f.reminded_at);
    if(f.completed_at){result[f.tower_id]={requestId:a?.id||null,label:"Survey completed / closed",tone:"confirmed",detail:(f.completed_name||"An RTK resurveyor")+" closed the survey · update RTK Status based on NTRIP",parentTs,updatedAt:f.completed_at,completedAt:f.completed_at};continue;}
    result[f.tower_id]={requestId:a?.id||null,label:f.claimed_at?"Survey claimed":"Needs resurvey",tone:f.claimed_at?"assigned":"waiting",
      detail:f.claimed_at ? (f.claimed_name||"A resurveyor")+" volunteered · MX work order still required" : "Waiting for an RTK resurveyor to volunteer",
      volunteerSlackId:f.claimed_slack_id||null,surveyId:f.id,parentTs,updatedAt:f.claimed_at||f.reminded_at,
      followupSent:Boolean(f.followup_ts),noticeState:f.claim_notice_state};
  }
  return result;
}
