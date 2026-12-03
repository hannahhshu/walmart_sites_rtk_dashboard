import { checkTowerAlerts, monitorStatus, submitTowerObservations } from "@/lib/tower-monitor";
import { TOWER_MONITOR_SQL } from "@/lib/tower-monitor-sql";
import { cleanupExpiredLockCodes, lockCodeCleanupStatus } from "@/lib/slack-lock-codes";

export const dynamic = "force-dynamic";
const tools = [
  { name: "cleanup_expired_tower_lock_codes", description: "Delete only queued RTK Survey lock-code thread replies whose three-hour lifetime has elapsed. Preserve original request messages. Uses the existing bot token and durable D1 jobs; no Snowflake or Fleet Wrangler access. Run hourly as the Site owner. Report failures; healthy unchanged runs stay quiet.", inputSchema: { type: "object", properties: {}, additionalProperties: false }, annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true } },
  { name: "get_lock_code_cleanup_status", description: "Read lock-code cleanup health, pending count and next due time. Does not read or return lock codes, post messages, or delete anything.", inputSchema: { type: "object", properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true } },
  { name: "get_tower_monitor_query", description: "Get the read-only Snowflake query and cloud monitor instructions. Execute the returned SQL through the cloud task's own Snowflake connection, then forward the complete result payload to submit_tower_observations. No nested connected-app calls.", inputSchema: { type: "object", properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true } },
  { name: "submit_tower_observations", description: "Accept the owner's complete, unmodified Snowflake query result, persist tower observations, and mention @rtk-resurveyors in the existing Slack channel when a Lowered-to-Raised transition has remained raised for 30 minutes. Also deletes only expired queued lock-code replies and reports cleanup health. Retries preserve timers and already-sent markers. Does not query or modify Snowflake or Fleet Wrangler.", inputSchema: { type: "object", properties: { snowflake_result: { type: "string", maxLength: 2000000, description: "JSON text containing the complete Snowflake query payload, including query_id, result_set.data and result_set.resultSetMetaData. Forward unchanged from get_tower_monitor_query SQL output; never fabricate observations." } }, required: ["snowflake_result"], additionalProperties: false } },
  { name: "check_tower_alerts", description: "Check tower reminders using a complete Snowflake result supplied by the owner as snowflake_result. The cloud task queries Snowflake directly first; this avoids nested connector calls. Without observations, a direct Site connector read is attempted. Preserves the 30-minute delay and existing Slack destination and @rtk-resurveyors mention.", inputSchema: { type: "object", properties: { snowflake_result: { type: "string", maxLength: 2000000, description: "Complete unmodified JSON result payload from the monitor's Snowflake query." } }, additionalProperties: false } },
  { name: "get_tower_alert_status", description: "Read the background tower monitor's last check, saved positions, and pending 24-hour survey follow-ups. Does not send alerts.", inputSchema: { type: "object", properties: {}, additionalProperties: false }, annotations: { readOnlyHint: true } },
];

export async function POST(request: Request) {
  let rpc: any;
  try { rpc = await request.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
  const reply = (result: unknown) => Response.json({ jsonrpc: "2.0", id: rpc.id ?? null, result }, { headers: { "Cache-Control": "private, no-store" } });
  if (rpc.method === "server/discover") return reply({ supportedVersions: ["2026-07-28"], capabilities: { tools: {} } });
  if (rpc.method === "initialize") return reply({ protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "Walmart tower alerts", version: "1.0.0" } });
  if (rpc.method?.startsWith("notifications/")) return new Response(null, { status: 202 });
  if (rpc.method === "tools/list") return reply({ tools });
  if (rpc.method !== "tools/call") return Response.json({ jsonrpc: "2.0", id: rpc.id ?? null, error: { code: -32601, message: "Method not found" } });
  // The cloud schedule runs as Hannah. A Site viewer cannot run the alert sender.
  if (request.headers.get("oai-authenticated-user-email")?.trim().toLowerCase() !== "hannah.shu@flyzipline.com") {
    return reply({ isError: true, content: [{ type: "text", text: "Only the Site owner can access the alert monitor." }] });
  }
  try {
    const args = rpc.params?.arguments || {};
    if (!args || typeof args !== 'object' || Array.isArray(args)) throw new Error("Invalid arguments.");
    const submitting = rpc.params?.name === "submit_tower_observations" ||
      (rpc.params?.name === "check_tower_alerts" && Object.hasOwn(args, 'snowflake_result'));
    if (submitting ? Object.keys(args).length !== 1 || typeof args.snowflake_result !== 'string' : Object.keys(args).length !== 0) throw new Error("Invalid arguments for this tool.");
    const result = rpc.params?.name === "cleanup_expired_tower_lock_codes" ? await cleanupExpiredLockCodes()
      : rpc.params?.name === "get_lock_code_cleanup_status" ? await lockCodeCleanupStatus()
      : submitting ? await submitTowerObservations(args.snowflake_result)
      : rpc.params?.name === "get_tower_monitor_query" ? { sql: TOWER_MONITOR_SQL, instructions: "Execute this SQL using the cloud task's native Snowflake sql_exec_tool. Forward its complete JSON text payload unchanged as snowflake_result to submit_tower_observations, then read get_tower_alert_status. Submission also runs expired-code cleanup; report lockCodeCleanup.healthy=false as a workflow failure. Do not call check_tower_alerts from cloud MCP: nested connectors are unsupported. Never invent rows, alter timestamps or send Slack separately. Fail visibly on source or submission errors; stay quiet on healthy unchanged runs." }
      : rpc.params?.name === "check_tower_alerts" ? await checkTowerAlerts()
      : rpc.params?.name === "get_tower_alert_status" ? await monitorStatus() : null;
    if (!result) throw new Error("Unknown tool.");
    return reply({ content: [{ type: "text", text: JSON.stringify(result) }] });
  } catch (error) {
    return reply({ isError: true, content: [{ type: "text", text: error instanceof Error ? error.message : "Monitor failed." }] });
  }
}
