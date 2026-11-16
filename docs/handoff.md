# Maintainer handoff

This handoff records the implemented state on **November 16, 2026**, at Sites version **91**. Start in `site/`; the repository-root application is an older local prototype. Application files were exported from the exact published source commit, not copied from the root prototype or from uncommitted files.

## First session

1. Read `AGENTS.md`, [architecture](architecture.md), and [runbook](runbook.md).
2. Get access to the private source repository, the existing Site, its owner-operated schedules, and the RTK Survery Slack app as appropriate to your responsibilities.
3. Run the source tests from `site/`. Locate the current publication before editing the live app; the GitHub snapshot can become older than production.
4. Read the monitor and cleanup health tools without submitting observations or deleting messages.
5. Confirm who will own the Site, runtime secrets, Slack app administration, and cloud schedules after Hannah leaves. Record the accepted owners below.

## Ownership checklist

| Resource | Current reference | Handoff action |
| --- | --- | --- |
| Site | [Walmart DDS Towers](https://walmart-dds-towers.zipline.chatgpt.site/), project ID in `site/.openai/hosting.json` | Grant the maintainer the required Sites access; verify supported ownership transfer with the platform/admin. |
| Source repository | `hannahhshu/walmart_sites_rtk_dashboard` | Resolve the public/private audience before pushing this internal source. Decide whether Zipline organization ownership is required. |
| Site MCP owner gate | Hannah email in `site/app/mcp/route.ts` | Coordinate any authorized change with the account and cloud schedules. GitHub permission alone does not grant these actions. |
| Recurring tower monitor | `Walmart tower raised reminders`, enabled and hourly at inspection | Confirm the new owner can run the native Snowflake-to-MCP workflow and inspect run failures. |
| Recurring code cleanup | `Delete expired RTK lock-code replies`, enabled and hourly at inspection | Confirm ownership and continuity; a failed/stale heartbeat prevents new code release. |
| Slack app | RTK Survery, app ID `A0C75G2JHGS` | Arrange app collaboration/admin access and use approved secret-management processes. Do not copy credentials into chat or GitHub. |
| Slack destination | Private `#walmart-rtk-survey-alerts`, `C0C4DH5MTHB` | Preserve destination and bot membership. |
| Sites secrets | `SLACK_BOT_TOKEN`, `SLACK_WEBHOOK_URL` | Keep encrypted in Sites. Confirm successor administration and rotation procedure. No values are in this handoff. |
| D1 | Existing Site binding `DB` | Preserve data, leases, cancellation records, message queues and grants. Arrange authorized backup/recovery separately. |
| Snowflake | Declared read-only connector in the hosting manifest | Confirm the new operator/cloud task has approved connected access; no Snowflake writes are needed. |

There is also a disabled one-shot cloud verification task. It is not the recurring monitor and should not be mistaken for a disabled production job.

## Implemented

- Live tower/dock/ZIP data and operator overrides; fixed site RTK computer names.
- Editor-management modal: original 17 editors can add editor emails; added editors do not get management or NTRIP permissions.
- Real Slack lowering requests with RTK Resurveyors group and requester mentions; production messages no longer say they are tests.
- Explicit dashboard NTRIP approval, code held until approval, once-only thread release, and hourly expiry cleanup.
- Pending-request cancellation by requester or editor, with safe retries and cancellation tombstones. Older records without requester email are editor-only.
- One thread per lowering/resurvey cycle, including unrequested lowering; an evidence-based raised reminder and one-time 24-hour follow-up mentioning @rtk-resurveyors. NTRIP requests now mention @rtk-resurveyors.

## Known limitations and unfinished work

- NTRIP authorization uses verified current @rtk-resurveyors membership. The installed bot must have usergroups:read and existing directory scopes. Slack lookup failures block code release; there is no old-list fallback.
- Slack buttons open the dashboard. The bot does not listen to Slack confirmations, replies, or reactions. An immediate native Slack interaction flow would need a supported authenticated backend and Slack event/interaction configuration.
- Hourly cloud jobs and archive latency delay detection. Code expiry is normally 3–4 hours, not an exact three-hour deletion guarantee.
- Automatic requester directory matching was verified healthy after Slack admin approval and reinstall on November 4. The verified fallback map remains available for lookup failures.
- Survey volunteering is implemented through a Slack URL button and explicit dashboard confirmation. MX shift leads still create and assign Zerp work orders manually. Explicit group-only survey completion is implemented; Slack reply parsing and automatic closure remain unimplemented.
- There is no incident.io integration; that approach was abandoned.
- Owner-only MCP authorization and schedules currently depend on Hannah. Transfer is not completed by copying source to another account.
- Existing root-checkout uncommitted changes were deliberately excluded. The older prototype's committed files are retained at the root; its README is archived in [legacy-local-app.md](legacy-local-app.md).

## Last inspected health

Both recurring cloud jobs were enabled. The monitor's last successful check was `2026-11-04T18:07:38.019Z` with `source = cloud-observations` and no error. Cleanup reported healthy, no error, and zero pending code deletions at inspection. These are historical observations; re-read the health tools during handoff.

## Starting a change with Codex

The repository's `AGENTS.md` supplies persistent project instructions; see [OpenAI's workflow guide](https://developers.openai.com/cookbook/examples/codex/iterating-development-workflows-with-codex). A useful starting request is:

> Read AGENTS.md and the handoff/runbook. Implement [specific change] in the current Site app, preserve existing permissions and monitor state, run the relevant checks, and tell me what needs publication. If I request a live update, reconcile the current published source and use the existing Sites project.

Update these documents with the actual resulting behavior when a feature changes. Keep proposals and unimplemented features separate from working behavior.

## Version 64 update

New lowering requests require Active RTK status in both the UI and server. Status saves temporarily hide the request button. Existing approvals and cancellations remain available after a status change. Request links now include a Slack icon. Jason Proud has a verified Slack ID fallback; automatic lookup was subsequently approved, reinstalled, and verified healthy on November 4.

## Version 65 update

Hourly monitoring remains enabled. Survey reminders and 24-hour completion follow-ups mention only @dfw-gsso-oncall. Lowered notices remain untagged and still post without any lowering request, regardless of dashboard RTK status. A full-cycle regression covers standalone lowering, the 30-minute raised interval, deduplication, and the GSSO follow-up.

## Version 66: dock and position audit

Dock association now uses unambiguous active OBS bay assignments for both dashboard and monitor. The query returned 38 RTK-tagged towers, 37 docks assigned to 19 towers, and position readings for all 19 dock-associated towers. The remaining 19 have no dock in the current source; they remain visible with an explicit reason and no inferred position. Removed the obsolete Kaufman dock-197 association, scoped latest-ZIP queries to the assigned docks, and added Dallas-time position timestamps. See [source audit and unresolved assets](../site/docs/dock-position-data.md).

## Version 67: site-wide lowering eligibility

New lowering requests require at least two identified RTK towers at the site, with every RTK tower Active. Any Not active or Surveying in progress status blocks all new-request buttons at that site, even if filters hide the sibling. The POST handler independently resolves current site membership through Snowflake and checks the saved D1 statuses; unverifiable membership blocks sending. Existing confirmations/cancellations and monitoring remain intact. See [lowering eligibility](../site/docs/lowering-eligibility.md).

## Version 68: visible disabled request buttons

Ineligible sites keep grey disabled buttons labeled “Cannot request lowering”, with an explanation that all RTK towers at the site must be Active. Eligibility, server checks, existing approvals, and monitoring are unchanged. The affected 36 request/notification tests and production build pass; the grey state was verified in a read-only browser preview.

## Version 69: survey group and cycle threads

NTRIP requests continue to tag @dfw-gsso-oncall and the requester. Survey reminders and 24-hour follow-ups now tag only @rtk-resurveyors. Each lowering/resurvey cycle uses its request thread, or starts a thread with the lowered alert when no request exists. Later cycles start new threads. Existing queued follow-ups and monitor state are preserved; historical messages are not moved. See [cycle threading](../site/docs/tower-cycle-threads.md).

## Version 70: dashboard information guide

Every visitor can open Information beside the title. The accessible modal uses the existing Add editor backdrop style, with a close button, Escape dismissal, backdrop dismissal, and Got it action. It describes features, access, enabled lowering eligibility, NTRIP confirmation by GSSO, resurvey reminders, real hourly timing, and cycle threads. Update public/dashboard.html for guide copy, public/styles.css for styling, and public/app.js for interactions. It does not grant permissions or send Slack messages.

## Version 71: How to use label

The public guide button is labeled How to use, with a matching popup heading. A video is planned but has not been supplied or embedded.

## Version 72: expanded guide and request recipient

The How to use guide now explains summary cards, equipment, search/filtering, missing observations, column controls, request actions, and viewer/editor access. Only the Slack resource link remains. The procedure warning is highlighted in red, Cannot request lowering is bold, and questions point to the alerts channel. New lowering requests mention @rtk-resurveyors to disable NTRIP, superseding the v69 GSSO notification recipient. Survey messages use the same group. Existing confirmation permissions, pending requests, and saved monitor state remain unchanged.

## Version 75: survey volunteering

New raised-survey reminders include I’ll do this survey. The Slack URL opens an authenticated dashboard confirmation; GET and link opening never claim. One stable Sites user ID reserves each cycle with a verified Slack mention. The bot replies in the same thread asking MX shift leads to create/assign the work order, labels the reminder with its volunteer, removes the claim action, and always addresses the existing 24-hour follow-up to @rtk-resurveyors. Claims grant no editor/NTRIP permission and create no Zerp records. See [survey claims](../site/docs/survey-claims.md).

Reconciled from published v74 in a clean checkout. Delivery remains C0C4DH5MTHB. Migration 0012 retains historical follow-up channels; 0013 only adds nullable claim fields. Unpublished native Slack interaction work in the previous checkout was left untouched.

## Version 76: isolated survey test

An owner-only test action posts a synthetic survey in #rtk-bot-test. The real claim flow works on that test row, with explicit TEST labels and no real work request. Test IDs are excluded from hourly follow-up sending and counts. Real claims retain their original-channel checks. The owner can explicitly preview the 24-hour follow-up in the same test thread after claiming. Normal operational routing, source observations, and equipment overrides remain intact. See [survey claims](../site/docs/survey-claims.md).

## Version 77: owner browser test form

The authenticated owner can open /api/survey-claims/test to view a read-only page and explicitly submit a form to post the fixed-channel test. The page creates no message until submission. It shares the idempotent request ID and endpoint with the JSON test action. This avoids relying on an external HTTPS client for live QA.

## Version 78: iframe workflow links

A live test exposed that the outer Site page retained Slack query parameters while its same-origin dashboard iframe had none. workflowQueryValue now reads a local workflow ID first, then the same-origin parent query, with a guarded fallback for cross-origin parents. Both surveyClaim and ntripRequest use it; server authentication and explicit POST confirmation remain authoritative. A focused regression covers this actual wrapper path. The test message was posted by RTK Survery only in #rtk-bot-test at 1794012209.124459.

## Version 79: group-only completion follow-up

The 24-hour completion follow-up always tags @rtk-resurveyors, regardless of a saved survey volunteer. The claim owner, same-thread routing, queue/timers, and permissions stay unchanged. The test preview spells the group handle without an actual group ping.

## Version 80: live group authorization

Only current @rtk-resurveyors members can confirm NTRIP through the dashboard. Strict identity lookup and workspace verification precede the membership check. Membership is rechecked before release; no positive cache, owner/editor exception, or previous email allowlist is used. Noneditor group members can confirm; removed members cannot. The old native Slack interaction draft remains unpublished. See [authorization details](../site/docs/ntrip-group-access.md).

At the v80 live permission check, /api/ntrip-confirmations returned canConfirm=false and accessError="Slack membership lookup: missing_scope." The code is published, but usergroups:read must be approved/installed on RTK Survery before group-based confirmation can be used. Code release remains blocked; do not restore the old allowlist as a workaround.

## Version 81: Resurveyor editing and both workflow buttons

Current @rtk-resurveyors members receive dashboard field editing and are the only people who can confirm NTRIP or claim a survey. Group-only access disappears on removal. Existing baseline/individual editing grants remain; those grants do not bypass either group-only action. Access managers stay the original editor-management list. The authorization backend rechecks identity and membership at both the route and action.

The user authorized usergroups:read installation. Slack required Zipline administrator approval, and the request was submitted; OAuth & Permissions shows Request to Workspace Install Submitted. Approval and reinstall remain required before the installed token can read membership. No group-based access is claimed live while missing_scope persists.

## Slack group-read activation completed (November 6, 2026)

Zipline approved usergroups:read, and the user authorized the final Allow step accepting the app privacy agreement/terms. RTK Survery was reinstalled with #walmart-rtk-survey-alerts selected. The live read-only NTRIP endpoint returned canConfirm=true and accessError=null. The live saved test-survey endpoint returned isResurveyor=true and accessError=null; its existing claim remained unchanged. These checks confirm that the installed bot, not only the configured scope list, can now verify membership. Earlier missing_scope/pending-install notes are historical and resolved.

The v81 rules are active: current @rtk-resurveyors members receive dashboard editing and are the only people authorized for NTRIP confirmation and survey claiming. Original/individual editor grants and access-manager rights stay separate. Both read-only runtime health checks had no errors; cleanup was healthy and automatic requester matching remained available. No real NTRIP approval, lock-code release, survey claim, or new Slack message was made for activation verification.

## Version 82: confirmed Slack request controls

After saved NTRIP confirmation and successful code release, the bot replaces the original request with a confirmed status and removes both action buttons. The requester mention, tower/site, same thread and code-cleanup expiry are preserved. Failed message updates return a warning without undoing sent state; an authorized repeat confirmation only retries the parent update. Older confirmed parents are not bulk-edited by deployment.

## Version 83: silent lowering and dock-state reconciliation

Automatic lowered-position Slack messages are disabled; requests, NTRIP code release, resurvey reminders, volunteering and 24-hour follow-ups remain active. Lowering is tracked internally and binds the request/code thread. Unrequested lowering stays silent until a survey reminder is due. Each dock state is carried forward at tower event times; any fresh Lowered dock keeps the tower Lowered and Raised requires all assigned docks to be fresh/known. This fixes the Kaufman staggered-dock false-cycle split. Pending legacy standalone follow-ups and new volunteer notices resolve to their preceding request when it has no earlier survey cycle, preserving cancellation/channel boundaries. Already-posted historical messages are not moved or deleted.

## Version 84: visible workflow and action attribution

The request area now displays the latest workflow phase, trusted NTRIP confirmer, recorded survey volunteer, Dallas-time timestamp and original Slack thread link. A signed-in read-only projection excludes lock codes and synthetic test surveys. New requests supersede old summaries; stale positions, withheld codes and uncertain releases remain explicit. Claim links remain group-restricted and require confirmation. Successful code replies include a verified-confirmer mention in a separate section while the code stays plain text; no extra reply is created and existing cleanup applies to that reply. Persistent request status retains the original confirmer on retries. Survey-claim notices already mention the verified volunteer. This does not add survey completion/closure. See site/docs/workflow-status.md.

## Version 85: requester greeting in code reply

New code replies greet the original requester with a verified Slack mention, or an escaped saved name if no account match is available. The code remains in a plain-text block. The reply says “This lock-code message will be removed in 3–4 hours” and separately mentions who confirmed NTRIP was disabled. Actual hourly cleanup and failure behavior are unchanged. Replies are not duplicated on confirmation retry, and existing historical replies are not edited.

## Version 86: Dallas MX leads work-order mention

Survey volunteer notices and the updated reminder now tag @dallas-mx-leads (S0CH9607S1L), ask them to create a Zerp work order, assign it to the mentioned volunteer and share the link in the same thread. Work-order creation remains manual. The group has seven members including Mark Truty as verified November 12. This group grants no new dashboard/workflow permissions. Test notices remain isolated; 24-hour completion reminders still mention only @rtk-resurveyors.


## Version 87: claimed-survey timer and explicit completion

The follow-up is due 24 hours after the first saved claim, with pending legacy claims protected against early delivery. Unclaimed surveys have no completion countdown; retries keep the original deadline. The next successful hourly monitor check posts the reminder. Current @rtk-resurveyors members can close a cycle through Survey completed / close in Slack or Complete survey in the dashboard. Both open an explicit dashboard confirmation. Closure mentions its verified actor in the original thread, removes the bot’s survey action buttons, stops pending completion follow-ups and reminds the closer to set RTK Status to Active manually. Claim notices remind the volunteer to set Surveying in progress. Migration 0014 is additive; existing monitor state, codes and schedules stay intact. See [completion and recovery](../site/docs/survey-completion.md).


## Version 88: Slack completion check and simplified dashboard

New completion replies and completed survey reminder/follow-up labels show ✅ Survey completed in the original cycle thread. No extra Slack post or reaction permission is introduced. The dashboard table no longer shows Latest workflow cards; pending request actions and Slack links remain. A Slack-logo Join Slack channel link sits beside How to use and opens the existing private alerts channel without changing membership. Group-only closure, the claim-based 24-hour timer, state and schedules are unchanged.


## Version 89: informational RTK health

Site RTK Health (30m) lists configured station IDs and measured Healthy / Unhealthy / Stale / Unavailable states with Dallas-time observations. It uses Snowflake telemetry and the inspected NOC packet-rate threshold, not the live NOC API. Healthy means the latest complete usable observation is healthy and no older than 30 minutes, not continuous health for 30 minutes. Archive lag and unknown identities remain explicit. The user requested display only: lowering eligibility, approvals, surveys, schedules and saved state are unchanged. See [RTK health](../site/docs/rtk-health.md).


## Version 90: latest recorded health

At the user’s request, the health column no longer applies a 30-minute age cutoff or shows Stale. It displays Healthy or Unhealthy from the latest usable archive evidence, with observation times and source label retained. Unavailable remains for missing, invalid or unverifiable data. The existing three-hour query horizon, NOC packet-rate calculation, permissions and lowering eligibility are unchanged.


## Version 91: health badge only

The health table cell now contains only its aggregate Healthy or Unhealthy badge. Unavailable remains for unverifiable evidence. Station details, timestamps, explanation and the NOC link were removed from the cell at the user’s request. Backend evidence and health rules are unchanged.
