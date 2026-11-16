# Operations and deployment runbook

Use the current published Site for operational checks. Local fixtures do not show live database or Snowflake state. Read [the architecture](architecture.md) for the timing and permission boundaries.

## Add an editor

An original access manager opens **Add editor** beside the dashboard title, enters the colleague's `@flyzipline.com` email, and submits. The server saves the grant and audit record in D1. The new editor signs in with that email and refreshes the page. Added editors can edit fields but cannot add editors or approve NTRIP release. The compact dialog and its controls are hidden from accounts without access-management permission; the API also enforces it.

There is no remove-editor interface in this version. Revocation of baseline editors requires an authorized source change; revocation of added grants requires an authorized database operation. Do not grant additional management rights merely to work around a field-editing issue.

## Confirm or cancel a request

The Slack URL button opens the exact request in the dashboard. Verify the tower and site. An NTRIP approver confirms only after the connection has actually been disabled. Confirmation releases the code into the stored request thread, provided cleanup is healthy.

To cancel, the requester or an editor selects **Cancel request**, reviews the dialog, and confirms. It deletes the original bot message and removes the pending approval. Cancellation is unavailable after release starts or lowering has been recorded. Older requests without a stored owner email require an editor. A failed cancellation blocks approval; retry the cancellation rather than creating a replacement code release.

The bot does not physically lower a tower, disable NTRIP, or restore it after cancellation.

## Change NTRIP approvers

Maintain @rtk-resurveyors membership in Slack. The server rechecks the authenticated person’s verified Slack identity, bot workspace, and fixed group membership on confirmation; no source edit is needed for rotation. The installed bot requires usergroups:read and its existing users:read/users:read.email scopes. Lookup errors block release. Editors and former approvers have no bypass. See [NTRIP group access](../site/docs/ntrip-group-access.md).

## Read health without sending messages

As the Site owner, use `get_tower_alert_status` and `get_lock_code_cleanup_status`. These are read-only. Check `checkedAt`, `lastError`, `source`, stale-data status, and `requesterMentions`. Do not run observation submission or cleanup merely to answer a status question.

The safe recurring tower workflow is:

1. Call `get_tower_monitor_query`.
2. Execute its exact read-only SQL using the cloud task's native Snowflake connection.
3. Forward the complete unmodified query result JSON to `submit_tower_observations` as `snowflake_result`.
4. Read `get_tower_alert_status`. Verify the query ID, advanced check time, `source = cloud-observations`, and no error.

The separate hourly cleanup job calls `cleanup_expired_tower_lock_codes`. It deletes expired stored code-reply IDs, not request parents. It has no Snowflake dependency. Keep healthy unchanged runs quiet and surface failed or blocked runs. Do not create a duplicate job when checking an existing one.

## Troubleshooting

| Symptom | Check and response |
| --- | --- |
| Dashboard works but cloud MCP says `binding_unavailable` | Use the cloud task's own Snowflake tool and submit observations. Preserve Worker request-context binding propagation. Reconnecting cannot repair a missing runtime binding. |
| New requester is named rather than pinged | Read `requesterMentions`. Verify installed bot permissions `users:read.email` and supporting `users:read`, workspace identity, and approved installation. Lookup was verified healthy after approval and reinstall on November 4, 2026; verified fallbacks remain active. Do not assume configured scopes are installed. |
| Slack says `channel_not_found` / `not_in_channel` | Confirm the stored bot is the RTK Survery app in the intended workspace and is a member of the existing private alerts channel. Do not replace the channel ID with an unverified name. |
| Code is withheld | Read cleanup health, request status, and whether a code is actually saved. A cleanup check must have succeeded within 90 minutes. Do not bypass the guard. |
| Approval or code delivery is uncertain | Inspect the named Slack thread without logging its code. Reconcile saved message references through an authorized recovery action. Do not automatically repost. |
| Cancellation failed | Retry deletion of the same stored parent. Approval remains blocked. Do not remove the tombstone or reset status to pending just to make confirmation available. |
| No lowering/survey message yet | Check enabled hourly job, last successful submission, source freshness, observed transition timestamps, and notification markers. Thirty minutes is an evidence interval, not a guarantee of a notification exactly 30 minutes later. |
| Sites appear missing just after publication | Refresh the dashboard after the update has propagated. Inspect source/auth errors; do not clear saved state or substitute empty/legacy snapshots for a failed query. |
| Local preview has no live data or cannot approve | Local credentials and D1 are separate. The development identity is not a production editor/approver. Use tests or isolated synthetic previews rather than adding it to production access lists. |

## Local development and checks

Run from `site/` with Node.js 22.13 or newer:

```sh
npm run install:ci
node --test test/*.test.mjs
node node_modules/typescript/bin/tsc --noEmit --incremental false
npm run build
npm run dev
```

Use one dependency installer at a time. Preserve the supplied lockfile and host package settings. No runtime secrets are in this repository; source-only tests use fixtures.

After a build creates `dist/server/wrangler.json`, apply only pending migrations to the local preview database, in order, using the real filenames:

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0011_lowering_request_cancellation.sql
```

This example applies only migration 0011. A fresh database needs all prior migrations first; an existing database must not replay applied migrations. Use `.wrangler/state`, not its internal `v3` subdirectory. Production migrations are applied by Sites publication, not this local command.

## Publish a reviewed change

GitHub pushes do not publish this Site. A maintainer needs the Sites plugin and appropriate Site access in addition to GitHub access.

1. Read the installed Sites skill. Locate project `appgprj_6ac827215f108191baf66db2fb884610`, inspect its current publication and sharing, and open its source using the supported helper and short-lived repository credential.
2. Apply the reviewed changes from `site/` to that current Sites checkout. Reconcile any changes made since this snapshot; do not overwrite a newer app or database history wholesale. Preserve the project ID, connector declarations, `DB` binding, and current audience.
3. Run the relevant tests, TypeScript check, and build. For database changes, generate and inspect an additive migration before the build. Do not edit applied migrations.
4. Package using the Sites source helper from the Sites checkout. Keep credentials in memory and pass them only through stdin. Keep build archives outside the source checkout or in its ignored output directory.
5. Save the exact pushed source SHA and its matching archive, then deploy that saved version using the operation appropriate to the existing audience. Poll the returned deployment ID until it succeeds or fails.
6. Verify the deployed URL and relevant read-only health checks. Use a named, explicitly authorized live request if end-to-end Slack testing is needed. Never approve a real NTRIP confirmation just to test code.
7. Update GitHub with the final reviewed source and documentation, including its new provenance. Runtime D1 state and secrets remain separate.

Use the Sites skill's supported recovery flow on a failed publish. An earlier migration may already have applied even if deployment failed. Do not blindly redeploy an old schema or reset state. A rollback must use a compatible saved version and preserve runtime data.

## Take a survey

Select I’ll do this survey on a new Slack survey reminder, verify the cycle on the signed-in dashboard, and explicitly confirm. A strictly verified Slack identity and current @rtk-resurveyors membership are required. Only one volunteer can reserve a cycle. MX shift leads still create/assign the Zerp work order and share its link in the thread. Opening the link alone does nothing.

Uncertain claim delivery stays reserved and must not be automatically reposted. Definitive bot-access failures allow only the same volunteer to retry. Repeating a successful claim can retry its idempotent reminder update without reposting the notice. No release/reassignment UI is implemented. See [claim recovery boundaries](../site/docs/survey-claims.md).

## Group-derived dashboard editing

Current @rtk-resurveyors members have dashboard editing access in addition to both workflow buttons. They do not gain Add editor/access-management rights. Removal revokes group-only rights; separately granted editing stays intact. If Slack membership cannot be read, group-only editing and both workflow actions are blocked. Original/individual editors retain editing. The bot requires only group-read access, not editing access to the dashboard.

## Version 83: silent lowering and dock-state reconciliation

Automatic lowered-position Slack messages are disabled; requests, NTRIP code release, resurvey reminders, volunteering and 24-hour follow-ups remain active. Lowering is tracked internally and binds the request/code thread. Unrequested lowering stays silent until a survey reminder is due. Each dock state is carried forward at tower event times; any fresh Lowered dock keeps the tower Lowered and Raised requires all assigned docks to be fresh/known. This fixes the Kaufman staggered-dock false-cycle split. Pending legacy standalone follow-ups and new volunteer notices resolve to their preceding request when it has no earlier survey cycle, preserving cancellation/channel boundaries. Already-posted historical messages are not moved or deleted.

## Version 84: visible workflow and action attribution

The request area now displays the latest workflow phase, trusted NTRIP confirmer, recorded survey volunteer, Dallas-time timestamp and original Slack thread link. A signed-in read-only projection excludes lock codes and synthetic test surveys. New requests supersede old summaries; stale positions, withheld codes and uncertain releases remain explicit. Claim links remain group-restricted and require confirmation. Successful code replies include a verified-confirmer mention in a separate section while the code stays plain text; no extra reply is created and existing cleanup applies to that reply. Persistent request status retains the original confirmer on retries. Survey-claim notices already mention the verified volunteer. This does not add survey completion/closure. See site/docs/workflow-status.md.


## Complete a survey and inspect its deadline

The completion follow-up is due 24 hours after the first saved claim and is sent on the next successful hourly monitor run. Unclaimed cycles have no completion countdown. Retrying a claim does not move the deadline; pending legacy claims use the later of their saved due time and claimed_at + 24 hours. Closed cycles are excluded.

Use Survey completed / close in the Slack follow-up or the exact saved surveyComplete dashboard link. The signed-in dashboard verifies current @rtk-resurveyors membership and requires explicit confirmation. Any current member can close it, including someone other than the volunteer. The bot mentions the closer in the original request/code thread and asks them to set RTK Status to Active; this remains a manual change. Claim notices remind the volunteer to set Surveying in progress when starting work.

Closure is saved once before Slack delivery. A definitive Slack access rejection lets only the same closer retry after access is fixed. Uncertain delivery remains closed and must be inspected without reposting. Failed button updates do not resend a successful closure notice. See [implementation and recovery boundaries](../site/docs/survey-completion.md). Migration 0014 only adds nullable audit/delivery columns. Never clear state or replay a claim to fix a deadline.


## Version 88 display changes

The table workflow cards have been removed. Pending NTRIP confirmations, cancellations and request-thread links remain in the lowering column. Survey claim/completion links from Slack still open their authenticated dashboard panels. Completed survey messages carry a green-check completion label; historical closed threads are not bulk edited. Join Slack channel beside How to use links to the existing alerts channel and does not grant channel access.


## Read measured RTK health

Site RTK Health refreshes with the dashboard and every five visible minutes. It displays only an aggregate status badge. Use the NOC RTK module separately for live verification. The 30-minute cutoff and Stale badge were removed in version 90. Health is the latest available archived result; export lag can delay it; detailed timestamps remain in the backend response. Unavailable can mean missing/ambiguous configuration, missing telemetry or source access failure; do not replace it with manual Active status. RTK Status remains an independent operator field. This column does not change request or confirmation eligibility. See [source rules](../site/docs/rtk-health.md).
