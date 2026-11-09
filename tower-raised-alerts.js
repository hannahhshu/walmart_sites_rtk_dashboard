import { readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));
const alertStateFile = join(root, 'data', 'tower-raised-alert-state.json');
const raisedDelayMs = 30 * 60 * 1000;
const pollIntervalMs = 60 * 1000;

function positionFromLowered(value) {
  if (value === true || value === 1 || (typeof value === 'string' && ['true', '1'].includes(value.trim().toLowerCase()))) return 'Lowered';
  if (value === false || value === 0 || (typeof value === 'string' && ['false', '0'].includes(value.trim().toLowerCase()))) return 'Raised';
  return '';
}

function timestampMillis(value) {
  if (!value) return 0;
  const timestamp = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function latestPositionByTower(rows) {
  const positions = new Map();
  for (const row of rows) {
    const towerId = String(row.TOWER_ID || '').trim();
    const position = positionFromLowered(row.IS_LOWERED);
    const observedAt = timestampMillis(row.LOWERED_STATUS_TS);
    if (!towerId || !position || !observedAt) continue;
    const key = towerId.toLowerCase();
    const previous = positions.get(key);
    if (!previous || observedAt > previous.observedAt || (observedAt === previous.observedAt && position === 'Lowered')) {
      positions.set(key, {
        towerId,
        siteName: row.SITE_NAME || '',
        position,
        observedAt,
      });
    }
  }
  return positions;
}

function siteIdLabel(siteName) {
  const parts = String(siteName || '').split('/').filter(Boolean);
  const finalPart = parts.at(-1) || '';
  const walmart = finalPart.match(/^Walmart-(.+)$/i);
  if (walmart) return `Walmart - ${walmart[1]} (${parts.at(-2) || 'Unknown location'})`;
  return finalPart || 'unknown site';
}

async function readAlertState() {
  try {
    const parsed = JSON.parse(await readFile(alertStateFile, 'utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

async function saveAlertState(state) {
  const temporaryFile = alertStateFile + '.tmp';
  await writeFile(temporaryFile, JSON.stringify(state, null, 2) + '\n', 'utf8');
  await rename(temporaryFile, alertStateFile);
}

async function postRaisedMessage(webhookUrl, observation) {
  const response = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      text: 'RTK needs to be resurveyed at ' + siteIdLabel(observation.siteName) + '. Tower ' + observation.towerId + ' has been raised for 30 minutes after being lowered. Please resurvey this RTK.',
    }),
  });
  if (!response.ok) throw new Error('Slack returned HTTP ' + response.status + '.');
}

export function startTowerRaisedAlerts(getRtkDockZips) {
  const webhookUrl = process.env.SLACK_WEBHOOK_URL?.trim();
  if (!webhookUrl) return;

  let state;
  let polling = false;

  const poll = async () => {
    if (polling) return;
    polling = true;
    try {
      state ??= await readAlertState();
      const observations = latestPositionByTower(await getRtkDockZips());
      const now = Date.now();

      for (const [key, observation] of observations) {
        const previous = state[key];
        if (!previous) {
          // Establish a baseline at startup; alert only on a Lowered -> Raised transition.
          state[key] = { position: observation.position, raisedAt: null, notified: false };
          continue;
        }

        if (observation.position === 'Lowered') {
          state[key] = { position: 'Lowered', raisedAt: null, notified: false };
          continue;
        }

        if (previous.position === 'Lowered') {
          state[key] = { position: 'Raised', raisedAt: new Date(observation.observedAt).toISOString(), notified: false };
        } else if (previous.position !== 'Raised') {
          state[key] = { position: 'Raised', raisedAt: null, notified: false };
        }

        const raised = state[key];
        const raisedAt = timestampMillis(raised.raisedAt);
        if (raised.position !== 'Raised' || raised.notified || !raisedAt || now - raisedAt < raisedDelayMs) continue;

        try {
          await postRaisedMessage(webhookUrl, observation);
          raised.notified = true;
          raised.notifiedAt = new Date().toISOString();
          console.log('Slack raised-tower notification sent for ' + observation.towerId + '.');
        } catch (error) {
          console.error('Slack raised-tower notification failed for ' + observation.towerId + ': ' + error.message);
        }
      }

      await saveAlertState(state);
    } catch (error) {
      console.error('Raised-tower Slack monitor could not refresh Snowflake data' + (error.code ? ' (' + error.code + ')' : '.'));
    } finally {
      polling = false;
    }
  };

  const timer = setInterval(() => void poll(), pollIntervalMs);
  timer.unref();
  void poll();
  console.log('Raised-tower Slack notifications are enabled; checking once per minute.');
}
