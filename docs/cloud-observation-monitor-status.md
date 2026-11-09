# Cloud observation monitor update — October 21, 2026

The existing Site is published as version 25, commit `4f28181da1748dca1c8eb60b3e8e763728f1aee2`:
https://walmart-dds-towers.zipline.chatgpt.site

The owner can now submit complete Snowflake observations through `submit_tower_observations`, or through `check_tower_alerts` with the optional `snowflake_result` argument. `get_tower_monitor_query` returns the exact read-only SQL. This moves the Snowflake read into the cloud task's own connection, avoiding unsupported nested connected-app calls from Site MCP.

The monitor preserves D1 state, the 30-minute delay, re-lowering cancellation, Slack webhook destination, and Jared mention. It rejects incomplete or invalid result payloads, ignores replayed observations, and suppresses reminders for stale telemetry and already-notified transitions. A first sighting establishes a baseline. Status includes source, last query ID, last successful check and stale tower count.

The UTC conversion in the query now explicitly uses UTC before formatting a timestamp with a Z suffix. No Snowflake or Fleet Wrangler records were changed. Seven focused tests, TypeScript checking and the production build pass.

## Scheduling limitation

The Sites cloud scheduler rejected the requested one-minute cadence with:

> Tasks can't run more than 1 times per hour. Try again with a less frequent schedule.

No recurring hourly fallback has been enabled while the user's preference is pending. A separate one-time cloud verification schedule was saved for October 21 at 12:37 PM America/Los_Angeles, named `Verify Walmart cloud tower monitor once`, ID `Automation_05c87386608c819197e695cea34333ff`. Its recurrence has COUNT=1. Saving is confirmed; successful execution must be verified separately.

## Data freshness limitation

At approximately 12:29 PM PDT, Snowflake's newest archived dock telemetry was from approximately noon, about 30 minutes behind the query time. A bounded catalog lookup exposed only `TELEMETRY_SERVICE.ARCHIVE.DOCK_STATUS` for dock status in that database. Polling more often does not remove this source delay. The unchanged ten-minute freshness guard prevents sending a reminder based solely on outdated tower positions.

A verified one-minute operational monitor needs an approved cloud scheduler capable of that cadence and a sufficiently fresh position source.

## Successful cloud verification

The one-time cloud task completed successfully at approximately 12:38 PM PDT. It independently retrieved the monitor query, queried Snowflake, submitted the unmodified result, and read back the stored state through the Site's cloud MCP connection.

- Query ID: `01c7e279-070e-292f-0296-8301086db313`
- Successful check: `2026-10-21T19:38:02.246Z`
- Source: `cloud-observations`
- Last error: null
- Input: 68 observations covering 15 towers
- Slack reminders sent: none
- All 15 towers established an initial raised baseline; no historical lowering was used to manufacture a new reminder.
- All 15 latest observations were approximately 38 minutes old and were marked stale. The ten-minute freshness guard held delivery.

The nested connector status still reports binding_unavailable, as expected, but that is independent of the successfully verified native-Snowflake-to-submission path. This is a completed cloud data-path verification, not proof of operational minute-level monitoring or a live Slack delivery test.

## Hourly fallback enabled

The user selected the hourly fallback. `Walmart tower raised reminders` is enabled and linked to this Site, ID `Automation_2739652345c08191812c8d5bf39daf12`. It runs hourly at five minutes past the hour, starting October 21, 2026 at 2:05 PM America/Los_Angeles. The saved schedule was read back successfully. The completed one-time verification schedule remains disabled.

Each recurring run queries Snowflake natively, submits observations to the Site and verifies the stored source/query/check time. The Site retains the reminder rules and existing Slack delivery configuration. Actual notification timing depends on the hourly check and source freshness; the 30-minute threshold does not mean an hourly task can guarantee delivery exactly 30 minutes after raising.

## Lowered notices and archive-delay repair

Version 27 (`f4c16b4c571e16349ff8a794bb37f8deb2e91e45`) adds untagged lowered notices and preserves Jared's resurvey mention. Saved state upgrades in place with pending/sent lowered markers. Multiple lowerings within one check are collapsed to one notice per tower, using the latest detected lowering. A notice remains pending even if the tower has subsequently raised; its text states both the lowering observation time and latest reported position.

Archive tolerance is now 90 minutes. The resurvey reminder requires the latest observation timestamp to be at least 30 minutes after the raising observation, so elapsed wall time alone cannot trigger it. Both message types include source timestamps. Observations older than 90 minutes still hold delivery.

The production check at `2026-10-21T21:19:14.006Z` used query `01c7e2df-070e-292c-0296-83010879b8bf`, observed 17 towers, reported zero stale towers and no error, and received Slack delivery acknowledgements for:

- Lowered notice without a mention: Lewisville tower 199.
- Resurvey reminders mentioning Jared: Bedford tower 139 and Lewisville tower 199.

Thirteen focused tests and the production build passed. The existing hourly schedule remains the recurring delivery cadence.
