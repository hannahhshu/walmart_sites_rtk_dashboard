# Walmart RTK Dashboard: Manager Handoff

Prepared December 3, 2026. Source baseline: published Site version 120, commit 340b42577802c69afb812a9561d1c3580e10eb4b. This guide describes the inspected implementation, not a promise that future schedules or upstream data will remain healthy.

## Start here

You do not need the original Codex chat to maintain this project. Clone the private GitHub repository, open its folder in Codex, and ask Codex to read AGENTS.md and this guide before making changes. Codex can do most routine coding, tests, investigation, documentation and publication when it has the required tools and access. You remain responsible for operational decisions, approvals, account ownership and checking the result.

Dashboard: https://walmart-dds-towers.zipline.chatgpt.site/
GitHub: https://github.com/hannahhshu/walmart_sites_rtk_dashboard
Slack coordination: https://flyzipline.enterprise.slack.com/archives/C0C4DH5MTHB

The application is in site/. Start with site/public/app.js for browser behavior and site/lib/slack-lock-codes.ts for Slack workflow behavior. GitHub stores code; the published Site, production database, secrets and cloud schedules are separate resources. Cloning the repository does not copy or deploy those resources.

## Complete these ownership steps before Hannah leaves

1. Give the incoming maintainer access to the private GitHub repository and confirm she can clone and push. Decide with the team whether the repository should move from Hannah's personal account into the Zipline organization. No ownership transfer has been performed by this handoff.
2. Give her the required Sites editing/administration access to the existing Site. Dashboard field-editor access is a different permission and does not grant deployment rights. Confirm the supported ownership-transfer process with the platform/admin; do not assume a code change transfers the Site.
3. Transfer or recreate the hourly cloud schedule under the approved continuing owner, with approved Snowflake and Site MCP connections. The monitor endpoint currently checks hannah.shu@flyzipline.com in site/app/mcp/route.ts. Coordinate any narrow owner-gate change with the schedule identity; do not remove authentication or allow all viewers to send alerts.
4. Arrange Slack app administration/collaborator access for RTK Survery and secure administration of the existing Site secrets. Keep the bot in #walmart-rtk-survey-alerts. Use approved secret handling and rotation; never put credentials in GitHub, chat or browser code.
5. Confirm who owns database recovery and who can use the live @rtk-resurveyors Slack group. Preserve all saved request, claim, completion, cleanup and monitor records during transfer.
6. After the transfer, verify one cloud run under the successor: lastError is null, checkedAt advances, source is cloud-observations, and lockCodeCleanup.healthy is true. Avoid two enabled schedules sending the same workflow. Verify both the new owner and the old task state before retiring the old schedule.

GitHub access alone does not keep the bot running after Hannah's account is deactivated. These account and automation steps are the highest-priority remaining handoff work.

## What the dashboard does

- Directory: searches by site, tower, dock and ZIP; filters by RTK status, position and available health; current equipment associations; most recent ZIP seen at a dock with a timestamp. Most recent seen is not a guarantee of current occupancy.
- Equipment details: site RTK computer name, tower tags, editable local IP and network switch, lock-code access for editors, and position observations from assigned docks. Tower-level cells are shared across that tower's dock rows; computer names sit under the site name.
- Display controls: summary cards, refresh/reset, column pinning/hiding, a How to use dialog and Slack-channel link. Browser preferences stay on that browser.
- RTK status: Active; Not active, survey completed; Surveying in progress; Not active. The surveyed-but-inactive option appears above Surveying in progress, with a lighter red dot. Not active uses darker red. The separate Survey / Activation column and visible latest-workflow card are removed.
- Lowering requests: any signed-in viewer can request for a current directory tower regardless of RTK status or number of peer towers. The server verifies tower/site identity. A request is not clearance to lower or an automatic NTRIP switch.
- Slack workflow: requester mentions, group-based NTRIP confirmation, code replies, eligible pending-request cancellation, threaded resurvey reminders, survey claiming, MX work-order prompts, 24-hour claim-based follow-up, explicit closure and a checkmark reaction.
- RTK health: currently delayed Snowflake measurements. Rate >=7 messages/second is Healthy; >0 and <7 is Unhealthy; measured zero is Off; missing or unverifiable evidence is No data. These readings do not control lowering eligibility or verify the receiver's NTRIP configuration.

Only the two Slack secrets were configured at inspection. Grafana and Kafka adapters exist in source but are not activated. Do not describe the health column as live Grafana or a deployed Kafka service.

## The operational workflow

1. First check whether ZIPs can be repositioned to complete the work without lowering the tower. If lowering is necessary, identify the correct site and tower and submit Request Tower Lowering.
2. The bot tags @rtk-resurveyors and the requester. Resurveyors review both RTK stations and decide whether lowering is acceptable, whether the active station must be switched, and which NTRIP connection must be disabled. Those are human decisions and actions.
3. A current resurveyor disables NTRIP, opens the request's dashboard link and explicitly confirms. Opening a Slack URL or GET request alone never releases a code. The bot attributes the confirmer, posts the code in the original thread, and queues deletion. The RTK status must be updated manually.
4. MX performs the work and raises the tower. Telemetry must show Lowered, then Raised, with at least 30 minutes of raised evidence before a survey reminder is eligible. Already raised alone is insufficient. Checks run hourly and source data can lag. No assigned dock means no position telemetry; staff must coordinate in the thread rather than inventing a sensor reading.
5. A resurveyor selects I'll do this survey and confirms on the dashboard. A single volunteer is saved. The bot mentions the surveyor and @dallas-mx-leads to create and assign the Zerp work order and share its link. It does not create or assign work orders in Zerp.
6. The completion reminder becomes due 24 hours after the first claim, then posts on the next successful hourly check. It tags @rtk-resurveyors. It is not an exact-to-the-minute delivery guarantee; failures delay it. Unclaimed surveys do not start that completion countdown.
7. Any current resurveyor can explicitly close the survey. The bot attributes the closer, removes old workflow buttons, and adds a native green-check reaction to the original thread parent. Set RTK Status manually: Active if NTRIP is enabled, or Not active, survey completed if the survey is done but NTRIP remains disabled.

Code cleanup is due three hours after the code reply is posted. An hourly check removes the exact stored code message on its first successful run after expiry, generally within 3–4 hours; a failed run can delay deletion. A stale/failed cleanup heartbeat deliberately blocks new code release. Deleting a Slack message does not change or rotate the physical lock code.

All messages for one lowering/resurvey cycle should use its original request/code thread. A later cycle may have a different thread. Lowered-event announcements are disabled, but lowering observations are still tracked. If no request exists, a qualifying resurvey cycle can create its own reminder thread. No Jared mentions are intended in the current flow.

## Who can do what

- Site viewer: read the directory and submit lowering requests; cancel their own eligible pending request.
- Dashboard editor: edit allowed fields and cancel eligible pending requests. Current @rtk-resurveyors membership grants editing; explicit active email grants can also grant field editing.
- Current @rtk-resurveyors member: confirm NTRIP, claim and close surveys, and use Add editor. Individually added editors do not inherit these group-only powers. Membership is checked server-side against Slack rather than inferred from a displayed name.
- Site maintainer: edit/publish code only with Sites permissions. This is distinct from the dashboard roles above.
- Monitor operator: must pass the owner-email gate and have usable cloud connections. GitHub or Slack-group membership alone does not grant this access.

Add editor grants application field-editing access, not Slack membership or Sites hosting access. Removing a user from the group does not automatically revoke an independently active editor grant; inspect both authorization sources.

## How the backend runs

The published application runs on Sites as a Cloudflare Worker using Vinext, TypeScript, plain browser JavaScript, Cloudflare D1 and Drizzle migrations. It does not require Hannah's laptop or a Mac mini to serve pages. The browser calls Site APIs; APIs read Snowflake or D1 and make authenticated Slack HTTP requests. Production secrets are read through server-only SECRET_<KEY>.get() bindings.

An enabled hourly cloud automation named Walmart tower raised reminders performs unattended checks. It obtains the monitor SQL, runs it through the cloud task's native Snowflake connection and submits the complete, unchanged result to the Site MCP. Submission also runs expired-code cleanup. The separate old cleanup schedule and the one-shot verifier were disabled at inspection; that does not mean the primary monitor is disabled.

The working cloud path is get_tower_monitor_query -> native Snowflake sql_exec_tool -> submit_tower_observations -> get_tower_alert_status. A nested Snowflake invocation through check_tower_alerts can report binding_unavailable. Reconnecting Snowflake does not create a missing runtime binding; use the supported native-query/submission path. Preserve the Worker entrypoint's request-scoped CONNECTORS forwarding.

The hosted job is an AI-assisted cloud schedule, not a conventional always-on backend timer. The source repository does not contain or automatically recreate its enabled state, owner, model or connection permissions. Verify the schedule in the product. The model was not independently verified during this handoff; do not rely on an earlier chat's model name.

## Repository map

- README.md: entry point, quick setup and links to maintained instructions.
- AGENTS.md: instructions Codex reads before editing, including safety boundaries, current source and publication rules.
- docs/MANAGER_HANDOFF.md: this guide, also supplied as a Google Doc.
- docs/architecture.md: data paths, runtime and role boundaries.
- docs/runbook.md: symptom-by-symptom troubleshooting and recovery.
- docs/DEV_SETUP.md: clone, install, local preview, tests and supported publication.
- docs/CODEX_PROMPTS.md: ready-to-use prompts that include verification and preservation requirements.
- docs/FILE_MAP.md: exhaustive source-file inventory with each file or generated-file family's purpose, plus the purpose of every technical document.
- docs/validation.md: checks completed for this handoff and their limits.
- docs/site-source-snapshot.json: published version/commit and SHA-256 inventory used to verify the GitHub export. Declared documentation/test corrections are distinguished from application changes.
- docs/cleanup-manifest.json: removed prototype files, excluded local artifacts and preserved resources.
- scripts/check-handoff.mjs: checks for recognized secret patterns, generated/private files, broken documentation links and source-snapshot differences.
- site/public/: dashboard.html holds page/dialog structure; app.js renders tables, saves edits and runs browser interactions; styles.css controls layout and colors.
- site/app/api/: authenticated backend routes for directory data, field edits, editor grants, lowering/cancellation, NTRIP confirmations, survey claims/completion and health.
- site/lib/: fixed read-only SQL, connector parsing, access rules, Slack requests/code cleanup, tower observations/timers and optional live-health adapters.
- site/build/: Sites Worker entrypoint and build/connector glue. These are required runtime integration files, not disposable compiled output.
- site/db/ and site/drizzle/: schema and the complete ordered migration history, including snapshots/journal. Keep applied migrations even when a column is no longer visible.
- site/test/: regression tests for saves, access, state transitions, threading, idempotency, mapping and health calculations.
- site/components/, hooks/ and vendor/: shared UI scaffolding and its licenses. The main dashboard uses public/; these files are not old production-data archives.
- site/scripts/ and configuration files: install/build/preview helpers, package lockfile, TypeScript/Vite/Drizzle and hosting configuration. The lockfile makes dependency installs repeatable.
- site/services/rtk-rate-consumer/: optional Kafka consumer implementation and its own tests/runbook. It is retained as unfinished engineering work, clearly marked not deployed; no Kafka credentials are included.

The obsolete root-level Express prototype and its sample data were removed from the working handoff. Git history retains prior code. Local deployment archives, screenshots, credentials, database contents and abandoned Grafana drafts are not part of the GitHub handoff. Migration files with historical names are required history, not archives to delete.

## Run locally and make a change

Install Git and Node.js 22.13 or newer; use a currently supported compatible Node version. Install Codex and connect the approved Sites/GitHub tools. Clone the repository through your own authorized account, then open the folder in Codex.

Run these commands from the cloned repository:

```sh
git clone git@github.com:hannahhshu/walmart_sites_rtk_dashboard.git
cd walmart_sites_rtk_dashboard/site
npm run install:ci
npm run dev
```

The portable development server normally uses http://localhost:5173. Its local mock sign-in can simulate a test identity; it does not grant real Slack-group membership. A local preview does not automatically have production Snowflake consent, D1 data or Site secrets. Use synthetic fixtures for UI work. Ask Codex to set up the supported Sites connector preview when real read access is needed; do not copy production database contents or tokens to make a preview work.

From site/, run node --test test/*.test.mjs, then npx tsc --noEmit and npm run build for code changes that warrant these checks. The optional Kafka service has separate tests. npm start serves the built Worker locally through Wrangler; it does not publish the Site. An example is npm start -- --port 8787.

For publication, ask Codex to use the installed Sites skill, select the existing project ID from site/.openai/hosting.json, open the latest published source, apply the reviewed change, test/build/package and publish a new version. GitHub push is a separate source backup, not a deployment trigger. Require Codex to sync the resulting source back to this GitHub repository and update the version snapshot after each live change. Do not run the Sites repository helper directly in the GitHub clone and confuse the two remotes.

## Troubleshooting without guessing

Missing tower/dock/ZIP: refresh, inspect the current source identifiers and RTK tags, then current unambiguous bay assignments. A dock can legitimately be uninstalled; never restore an old association solely because it existed historically. Tower 129 and the existing Mesquite exclusion are deliberate source exceptions; inspect them before changing scope.

RTK edit appears to revert: check the save response, current editor authorization and D1 readback. The client uses a revision guard to stop an older refresh overwriting a newer save. Relevant files are public/app.js and the live-tower-overrides APIs. Do not fix this by disabling authorization or overwriting all fields together.

Slack channel_not_found: verify the configured channel ID, correct bot/workspace and bot membership, particularly in private channels. Do not switch destinations or rotate tokens merely to investigate. missing_scope needs an approved Slack app change and reinstall by the authorized administrator.

No MX work-order prompt: it triggers when a survey is successfully claimed, not just when lowering is requested. Check claimed_at, claim_notice_state, claim_notice_ts and the original Slack thread. A successful sent marker must not be cleared to force a duplicate message. MX still creates the actual work order manually.

No resurvey reminder: check enabled cloud schedule, lastError, source freshness and actual Lowered -> Raised evidence with at least 30 minutes raised. If no docks/position data exist, the system cannot infer the transition. Ask staff to coordinate; do not fabricate observations or send a manual operational reminder without authorization.

No lock code after confirmation: check stored confirmation, configured code, cleanup heartbeat, bot access and delivery state. sending/uncertain records may already have posted; inspect Slack before retrying. Do not clear markers or reset state blindly. Never print a lock code while debugging.

Health shows No data: distinguish source failure, missing station mapping, missing archive history and invalid bundles. IDs 66 and 63 are verified missing-metadata fallbacks for Anna 264 and Bedford 139. An assigned upstream ID wins. Empty non-null carrier payloads count as zero frames; malformed non-empty data is rejected. Never copy the peer's reading into a missing station. The Grafana legend alone does not prove a current sample exists.

For an actual outage, ask Codex to gather the exact error, route, timestamp, request/cycle ID, latest published version and relevant read-only logs before proposing a fix. Preserve evidence and saved state. The runbook contains the detailed checks.

## Remaining engineering work

Grafana: the server adapter is prepared, but no approved Site Grafana credential was configured at inspection. Core Infra must approve read-only datasource metadata/query access for the Site's server. The intended future refresh discussed with the team is 30–60 seconds while open; the prepared live code currently polls every 15 seconds. Change and validate that cadence when activating. Do not call it live until an authenticated production query and published display have been checked. Existing Snowflake health refreshes roughly every five minutes while visible and remains delayed.

Kafka: implemented as a separate Node/KafkaJS service, but not deployed. It still needs approved hosting/network access, broker/topic/group permissions, credentials and a verified production wire decoder. ChatGPT Sites cannot directly host a raw-TCP Kafka consumer. The example JSON decoder is not confirmation of the real production format.

Other boundaries: Slack buttons open the secure dashboard; the app does not listen to ordinary Slack replies, reactions or native interactive callbacks. Physical NTRIP switching, lowering, surveys and Zerp work orders remain human work. Code expiry deletes a bot message rather than rotating a code. Ownership transfer is still a human/admin task.

## How to prompt Codex

Start every new chat in the repository folder. You can describe the behavior in plain language; you do not need to name every file. Give one concrete example, the desired result and anything that must stay unchanged. Ask Codex to investigate first, implement the change, test it, publish only if requested, and report the result with evidence.

First-session prompt: Read AGENTS.md, docs/MANAGER_HANDOFF.md and docs/FILE_MAP.md. Explain the architecture and what access I need. Compare this snapshot with the current published Site before changing anything. Do not send Slack messages or change operational data.

Small UI prompt: Move the RTK status control below the tower details on mobile. Preserve desktop behavior, access checks, saved fields, all Slack workflows and the current Site audience. Use the current published source, test the affected UI and publish to the existing Site. Sync the finished source and documentation back to GitHub.

Bug prompt: Tower [number] at [site] did not receive [expected notification] after [action/time]. Inspect cloud-monitor status, stored workflow markers and the original Slack thread. Explain the verified cause, then fix it with a regression test. Do not clear saved state, invent observations or repost messages without checking delivery.

Ownership prompt: Help transfer maintenance from Hannah to [approved successor email]. Inspect the Site owner, schedule identity, owner-only MCP gate, Slack app administration and repository access. Prepare a concrete transfer checklist and proposed code changes. Preserve the existing Site, database, audience and Slack destination; do not broaden access as a workaround.

Health prompt: Verify the mapping and latest archived rate for [tower]. Compare current Zerp tags, site metadata and the station registry. Keep no data distinct from zero, and keep delayed Snowflake distinct from live Grafana. Do not change the source records.

Codex can write and test most changes, but it cannot approve its own new permissions, know undocumented physical work, or guarantee an external schedule keeps running. Review its explanation, the changed files, test results and deployment status. Ask for a simpler explanation whenever needed. Never paste credentials or lock codes into a prompt.
