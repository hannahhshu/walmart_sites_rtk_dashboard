export type Observation = { tower: string; site: string; lowered: boolean; at: number };
export type Tower = { site: string; lowered: boolean; at: number; raisedAt: number | null; notified: boolean;
  pendingLoweredAt?: number | null; loweredNotifiedAt?: number | null };
export const DELAY = 30 * 60_000;
// Archive telemetry is batched; tolerate one hourly batch plus delivery delay.
// Reminders still require observations spanning the full raised interval.
export const FRESH = 90 * 60_000;

// The owner-operated cloud task forwards the unmodified Snowflake result payload.
// Reject partial or invalid results before acquiring a lease or changing saved state.
export function decodeObservations(payload: any, now = Date.now()): Observation[] {
  const data = payload?.result_set?.data;
  const meta = payload?.result_set?.resultSetMetaData;
  if (typeof payload?.query_id !== 'string' || !/^[a-zA-Z0-9-]{1,128}$/.test(payload.query_id) ||
      !Array.isArray(data) || !data.length || data.length > 10_000 || meta?.numRows !== data.length ||
      JSON.stringify(meta.rowType?.map((c: any) => c.name)) !==
      JSON.stringify(['TOWER_ID', 'SITE_NAME', 'IS_LOWERED', 'OBSERVED_AT'])) {
    throw new Error('Incomplete Snowflake result; forward the complete query payload unchanged.');
  }
  const rows = data.map((r: any): Observation => {
    const at = Array.isArray(r) ? Date.parse(r[3]) : NaN;
    if (!Array.isArray(r) || r.length !== 4 || typeof r[0] !== 'string' || !/^p2-tower-\d+$/.test(r[0]) ||
        typeof r[1] !== 'string' || !/^US\/[^\r\n<>]{1,240}\/Walmart-[A-Za-z0-9-]+$/.test(r[1]) ||
        !['true', 'false', true, false].includes(r[2]) || !Number.isFinite(at) ||
        !String(r[3]).endsWith('Z') || at > now + 60_000 || at < now - 6 * 60 * 60_000 - 15 * 60_000) {
      throw new Error('Invalid Snowflake observation.');
    }
    return { tower: r[0], site: r[1], lowered: r[2] === true || r[2] === 'true', at };
  }).sort((a: Observation, b: Observation) => a.at - b.at);
  return rows;
}

export function advanceTower(previous: Tower | undefined, observations: Observation[], checkedAt: number, now: number): Tower {
  const latest = observations.at(-1)!;
  if (!previous || now - checkedAt > 6 * 60 * 60_000) {
    return { site: latest.site, lowered: latest.lowered, at: latest.at, raisedAt: null, notified: false,
      pendingLoweredAt: latest.lowered && (!previous || !previous.lowered || previous.loweredNotifiedAt == null)
        ? latest.at : previous?.pendingLoweredAt ?? null,
      loweredNotifiedAt: previous?.loweredNotifiedAt ?? null };
  }
  // Upgrade saved state without resetting existing raised timers or sent markers.
  previous = { ...previous, pendingLoweredAt: previous.pendingLoweredAt ??
    (previous.lowered && previous.loweredNotifiedAt == null ? previous.at : null) };
  for (const o of observations) {
    if (o.at <= previous.at) continue;
    previous = { ...previous, site: o.site, lowered: o.lowered, at: o.at,
      pendingLoweredAt: o.lowered && !previous.lowered ? o.at : previous.pendingLoweredAt,
      raisedAt: o.lowered ? null : previous.lowered ? o.at : previous.raisedAt,
      notified: o.lowered ? false : previous.lowered ? false : previous.notified };
  }
  return previous;
}

export function reminderDue(t: Tower, now: number) {
  return !t.lowered && !t.notified && t.raisedAt !== null && t.at - t.raisedAt >= DELAY && now - t.at <= FRESH;
}

export function loweredNoticeDue(t: Tower, now: number) {
  return t.pendingLoweredAt != null && t.pendingLoweredAt > (t.loweredNotifiedAt ?? 0) && now - t.at <= FRESH;
}

const notificationTime = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Chicago', month: 'short', day: 'numeric', year: 'numeric',
  hour: 'numeric', minute: '2-digit', second: '2-digit', timeZoneName: 'short',
});

export function formatNotificationTime(at: number) {
  return notificationTime.format(new Date(at));
}

export function towerNotificationText(kind: 'lowered' | 'raised', id: string, t: Tower) {
  const parts = t.site.split('/').filter(Boolean);
  const city = parts.at(-2) || 'Unknown city';
  const label = (city.toLowerCase() === 'dallas' ? `${city}/${parts.at(-1)}` : city).replace(/[<>&\r\n]/g, ' ');
  const observed = formatNotificationTime(t.at);
  if (kind === 'lowered') {
    return `Tower ${id.replace('p2-tower-', '')} at ${label} was reported lowered at ${formatNotificationTime(t.pendingLoweredAt!)}. Latest Snowflake observation: ${t.lowered ? 'Lowered' : 'Raised'} as of ${observed}.`;
  }
  const loweredAt = t.pendingLoweredAt ?? t.loweredNotifiedAt;
  const lowered = loweredAt != null && Number.isFinite(loweredAt) && loweredAt > 0 && t.raisedAt != null && loweredAt <= t.raisedAt
    ? formatNotificationTime(loweredAt) : 'Not recorded';
  return `Tower ${id.replace('p2-tower-', '')} at ${label} RTK needs to be resurveyed.\n\nObserved lowered: ${lowered}\nObserved raised: ${t.raisedAt != null ? formatNotificationTime(t.raisedAt) : 'Not recorded'}\n\n<!subteam^S0CF5RJNGP5|rtk-resurveyors>`;
}
