import { env } from "cloudflare:workers";
import { connectorsForRequest } from "./connectors";
import { connectorDiagnostics } from "./connector-context";
import { TOWER_MONITOR_SQL } from "./tower-monitor-sql";
import { requesterMentionStatus } from "./slack-requesters";
import { sendLoweredNoticeInRequestThread, sendRaisedSurveyReminder, sendDueSurveyFollowups, surveyFollowupStatus } from "./slack-lock-codes";

import { decodeObservations, advanceTower, reminderDue, loweredNoticeDue, towerNotificationText, FRESH, type Observation, type Tower } from "./tower-observations";
type State = { towers: Record<string, Tower>; checkedAt: number; lastError: string | null; lastQueryId?: string; source?: string };
const EMPTY: State = { towers: {}, checkedAt: 0, lastError: null };

function database() {
  if (!env.DB) throw new Error("Monitor database is unavailable.");
  return env.DB;
}

function decode(result: any): Observation[] {
  if (result?.isError || !Array.isArray(result?.content)) throw new Error("Snowflake query failed.");
  const blocks = result.content.filter((x: any) => x.type === "text");
  if (blocks.length !== 1) throw new Error("Incomplete Snowflake result.");
  return decodeObservations(JSON.parse(blocks[0].text));
}

export async function submitTowerObservations(snowflakeResult: string) {
  if (typeof snowflakeResult !== "string" || snowflakeResult.length > 2_000_000) {
    throw new Error("Snowflake result must be JSON text of at most 2 MB.");
  }
  const payload = JSON.parse(snowflakeResult);
  const rows = decodeObservations(payload);
  return checkTowerAlerts(rows, payload.query_id);
}

function city(site: string) {
  const parts = site.split("/").filter(Boolean);
  const name = parts.at(-2) || parts.at(-1) || "Unknown city";
  const label = name.toLowerCase() === "dallas" ? `${name} ${parts.at(-1)}` : name;
  return label.replace(/[<>&\r\n]/g, " ").slice(0, 120);
}

async function loadState(): Promise<State> {
  const row = await database().prepare("SELECT state_json FROM tower_alert_monitor WHERE id = 1").first<{ state_json: string }>();
  return row ? JSON.parse(row.state_json) : structuredClone(EMPTY);
}

export async function monitorStatus() {
  const s = await loadState();
  return { checkedAt: s.checkedAt ? new Date(s.checkedAt).toISOString() : null,
    lastError: s.lastError, lastQueryId: s.lastQueryId || null, source: s.source || null,
    delayMinutes: 30, freshnessLimitMinutes: FRESH / 60_000,
    surveyFollowups: await surveyFollowupStatus(),
    requesterMentions: await requesterMentionStatus(),
    staleTowers: Object.values(s.towers).filter(t => Date.now() - t.at > FRESH).length,
    connectorDiagnostics: connectorDiagnostics(),
    connectorContext: await connectorsForRequest().getContext(),
    towers: Object.entries(s.towers).map(([towerId, t]) => ({ towerId, city: city(t.site),
      position: t.lowered ? "Lowered" : "Raised", observedAt: new Date(t.at).toISOString(),
      raisedAt: t.raisedAt ? new Date(t.raisedAt).toISOString() : null, notified: t.notified,
      pendingLoweredAt: t.pendingLoweredAt ? new Date(t.pendingLoweredAt).toISOString() : null,
      loweredNotifiedAt: t.loweredNotifiedAt ? new Date(t.loweredNotifiedAt).toISOString() : null })) };
}

export async function checkTowerAlerts(suppliedRows?: Observation[], queryId?: string) {
  const db = database();
  const now = Date.now();
  const lease = crypto.randomUUID();
  await db.prepare("INSERT OR IGNORE INTO tower_alert_monitor (id, state_json, lease_until, lease_id) VALUES (1, ?, 0, '')")
    .bind(JSON.stringify(EMPTY)).run();
  const claimed = await db.prepare("UPDATE tower_alert_monitor SET lease_until = ?, lease_id = ? WHERE id = 1 AND lease_until < ?")
    .bind(now + 5 * 60_000, lease, now).run();
  if (!claimed.meta.changes) return { skipped: "Another monitor run is in progress." };
  const state = await loadState();
  const sent: string[] = [];
  const loweredSent: string[] = [];
  try {
    const webhook = await env.SECRET_SLACK_WEBHOOK_URL?.get();
    if (!webhook || !/^https:\/\/hooks\.slack\.com\//.test(webhook)) throw new Error("Slack connection is unavailable.");
    const surveyFollowupsSent = await sendDueSurveyFollowups();
    let rows = suppliedRows;
    if (!rows) {
      const result = await connectorsForRequest().invoke("asdk_app_6a95f3aa16f881918644b64c4473e83d", "sql_exec_tool", { sql: TOWER_MONITOR_SQL });
      if (result.status !== "success") {
        throw new Error('Snowflake access: ' + result.status + '. ' + result.message + ' Use get_tower_monitor_query, query Snowflake directly, then submit_tower_observations.');
      }
      rows = decode(result.result);
    }
    if (!rows.length) throw new Error("Snowflake returned no current tower observations; no alerts sent.");
    const byTower = new Map<string, Observation[]>();
    for (const o of rows) byTower.set(o.tower, [...(byTower.get(o.tower) || []), o]);
    for (const [id, observations] of byTower) {
      state.towers[id] = advanceTower(state.towers[id], observations, state.checkedAt, now);
    }
    // Save observations before contacting Slack. A failed delivery remains pending.
    state.checkedAt = now;
    state.lastError = null;
    if (queryId) state.lastQueryId = queryId;
    state.source = suppliedRows ? 'cloud-observations' : 'site-connector';
    await db.prepare("UPDATE tower_alert_monitor SET state_json = ? WHERE id = 1 AND lease_id = ?")
      .bind(JSON.stringify(state), lease).run();
    for (const [id, t] of Object.entries(state.towers)) {
      if (!byTower.has(id)) continue;
      for (const kind of ['lowered', 'raised'] as const) {
        if (kind === 'lowered' ? !loweredNoticeDue(t, now) : !reminderDue(t, now)) continue;
        const text = towerNotificationText(kind, id, t);
        if (kind === 'raised') {
          await sendRaisedSurveyReminder(id, t.site, t.raisedAt!, t.loweredNotifiedAt ?? null, text);
        } else if (!await sendLoweredNoticeInRequestThread(id, t.pendingLoweredAt!, text)) {
          const response = await fetch(webhook, { method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ text }), redirect: "manual", signal: AbortSignal.timeout(15_000) });
          if (!response.ok || (await response.text()).trim() !== "ok") throw new Error(`Slack delivery failed (HTTP ${response.status}).`);
        }
        if (kind === 'lowered') {
          t.loweredNotifiedAt = t.pendingLoweredAt;
          t.pendingLoweredAt = null;
          loweredSent.push(id);
        } else {
          t.notified = true;
          sent.push(id);
        }
        await db.prepare("UPDATE tower_alert_monitor SET state_json = ? WHERE id = 1 AND lease_id = ?")
          .bind(JSON.stringify(state), lease).run();
      }
    }
    return { checkedAt: new Date(now).toISOString(), source: suppliedRows ? "cloud-observations" : "site-connector", queryId: queryId || null, observedTowers: byTower.size,
      staleTowers: [...byTower.values()].filter(xs => now - xs.at(-1)!.at > FRESH).length,
      sent, loweredSent, surveyFollowupsSent };
  } catch (error) {
    state.lastError = error instanceof Error ? error.message : "Monitor failed.";
    await db.prepare("UPDATE tower_alert_monitor SET state_json = ? WHERE id = 1 AND lease_id = ?")
      .bind(JSON.stringify(state), lease).run();
    throw error;
  } finally {
    await db.prepare("UPDATE tower_alert_monitor SET lease_until = 0, lease_id = '' WHERE id = 1 AND lease_id = ?").bind(lease).run();
  }
}
