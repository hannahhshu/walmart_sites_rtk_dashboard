# Maintenance runbook

Start with [manager guide](MANAGER_HANDOFF.md). Gather the tower/site, action, time, published version and exact error. Read logs and saved state before taking a write action. Never include lock codes or credentials in diagnostic output.

## Monitor and schedules
Read `get_tower_alert_status` and cleanup status. Healthy means the expected `checkedAt` advances, `lastError` is null and `lockCodeCleanup.healthy` is true. Inspect source freshness as well; one old inactive tower does not by itself mean the entire job is broken. An enabled toggle alone is not proof of a recent successful run.

The supported hourly path is `get_tower_monitor_query` -> native Snowflake `sql_exec_tool` -> unchanged full JSON text to `submit_tower_observations` -> read status. Submission performs real due notifications and cleanup; do not submit invented fixtures to production. A lease skip can mean another run is active; inspect status first. Do not call nested `check_tower_alerts` in cloud MCP as a reconnect workaround for `binding_unavailable`.

The main hourly job was enabled on December 3. Old one-shot verifier and separate cleanup schedule were disabled because cleanup is integrated into submission. Do not enable a second sender blindly. If the task fails, inspect its run, identity and connected permissions. Coordinate successor ownership with the explicit email gate in `site/app/mcp/route.ts`.

## Missing survey or MX notification
Check actual Lowered -> Raised history, >=30 minutes raised evidence, <=90-minute latest-source freshness, assigned docks and saved cycle/thread. Requests do not prove movement. No telemetry means staff must coordinate in the thread. No MX prompt before claim is expected: a successful claim triggers the surveyor/MX work-order message. Inspect `tower_survey_followups` claimed fields, notice state and exact Slack thread. Respect sent/uncertain markers; never reset them merely to retry.

## Code held or Slack error
Verify code exists without printing it, current resurveyor membership, token/app/workspace/channel membership, cleanup heartbeat and saved delivery state. `channel_not_found` often requires checking private-channel bot membership and channel ID. `missing_scope` requires an approved app permission/reinstall, not deleting workflow state. A definitive rejection can allow the stored actor to retry. Ambiguous delivery requires inspecting Slack before recovery. The bot never rotates a physical code.

## Edits do not save
Inspect authentication, group membership or active editor grant, response status and D1 readback. `public/app.js` keeps optimistic saves from being overwritten by a refresh through revision checks and pending-save guards; tests cover overlap and rollback. Do not use a whole-document stale overwrite or remove server authorization.

## Missing equipment or health
Inspect current nondeleted Zerp RTK tags and current unambiguous bay assignments. Missing docks may be real installations pending completion. Latest ZIP is last seen, not guaranteed present. Never revive a historical association automatically. For health inspect station IDs, current tag slot, timestamps, missing archive history and decoder validity. Anna 264 uses verified missing-ID fallback 66; Bedford 139 uses 63. Empty non-null payloads are zero-frame carriers, not malformed packets. Missing station history is No data, not Off.

## Rollback and recovery
For code: use the Sites version history and supported rollback/deployment of a known saved version with the existing audience. Source from the current version must first be retained in Git. Database migrations and runtime secrets may not roll back with code. Coordinate schema compatibility and authorized backups; do not drop tables, reset leases or run old seed migrations as a recovery shortcut. Use D1 schema-aware append migrations for new changes.

## Routine check
After a deployment or ownership change: verify the expected published version, read-only directory/health, one authorized field-edit test using a nonoperational fixture where possible, and the next legitimate cloud run. Live Slack tests require an explicitly approved target and content. Record what was actually verified and any unresolved access or data limitations.

## Slow Snowflake directory reads

The v125 directory keeps a single refresh active through transient connector/network timeouts. It leaves existing rows visible with an out-of-date notice, waits two minutes before a new read, and resumes attempts only while the tab is visible. Leave the page open; do not repeatedly reload it. Rate-limit delays are honored. Explicit permission/consent/SQL failures still need repair. This recovery does not remove platform time limits or guarantee data during a sustained upstream outage. Check query queued time versus execution time before attributing a delay to warehouse capacity. No automatic write retries are enabled.

The regular browser directory refresh is now every five minutes (v126). Snowflake health refreshes also respect their five-minute interval, including failures. Manual Refresh is still available; directory timeout recovery retains its two-minute cooldown. Cloud Slack monitoring remains hourly.

RTK status saves update in place. The PATCH response includes the stored rtkStatus; older acknowledgements are reconciled with a read-only overrides GET. A save warning does not necessarily mean the write failed: never automatically repeat writes after an uncertain result. This storage path is independent of Snowflake.

## Station MAC addresses

See [station MAC technical note](../site/docs/station-mac-addresses.md). Initial values are exact tower-ID matches from RTK Computer Info, imported December 11, 2026; the sheet is not polled. An editor can edit or clear a value. Saved D1 values, including empty strings, take priority over defaults. Not recorded means no verified mapping. Do not copy tower 222's address to tower 224 without verification. Migration 0018 is schema-only and preserves existing overrides and workflow history.
