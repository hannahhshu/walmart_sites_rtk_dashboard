# Maintainer and Codex instructions

## Start here
- The current application is in `site/`. The obsolete root Express prototype is removed.
- Read `docs/MANAGER_HANDOFF.md`, `docs/architecture.md`, `docs/runbook.md`, and the relevant technical note before editing. `docs/FILE_MAP.md` explains every file. Do not ask the user to reconstruct the original chat.
- This export is published Site v120, commit `340b42577802c69afb812a9561d1c3580e10eb4b`, captured December 3, 2026. `docs/site-source-snapshot.json` records exact provenance and explicitly declared documentation/test corrections. Check the latest Site before any live edit; GitHub and Sites are not automatically synchronized.

## Preserve boundaries
- Keep the project ID and audience in `site/.openai/hosting.json`. Snowflake, Zerp and Fleet Wrangler are read-only in this project. Do not invent observations or restore old dock mappings by guesswork.
- All current directory towers may request lowering regardless of RTK status or peer count. An available button is not permission to lower. Preserve explicit current-group NTRIP approval and code-release safeguards.
- Current `@rtk-resurveyors` membership grants dashboard editing, Add editor, NTRIP confirmation, survey claiming and closure. Active individual grants give field editing only. Never infer authorization from a display name. Recheck server-side.
- Keep origin/identity checks. GET/link opening must not approve, claim, cancel or close workflows. A dashboard editor is not automatically a Site publisher or cloud-monitor operator.
- Preserve D1 monitor leases, observations, thread IDs, cancellation tombstones, expiry queues and sent/retryable/uncertain markers. Never clear them to force a notification. No codes, tokens or production dumps in chat, logs or GitHub.
- Current lowered announcements are off; Lowered -> Raised evidence plus 30 minutes raised gates resurvey reminders. Use one thread per cycle. Claim starts the 24-hour follow-up. Codes expire after 3 hours with hourly cleanup, not an exact wall-clock deletion guarantee.
- Use approved Site secrets for external APIs. The optional Grafana/Kafka integrations are not operational without access and live acceptance. Keep delayed Snowflake clearly labeled.
- All applied migrations 0000–0017 and their journal/snapshots are immutable history. Add new migrations rather than editing or deleting old ones. Hidden fields can still be used by existing migrations/APIs.
- The cloud MCP currently gates actions to Hannah's email. Transfer hosting/schedule ownership through the supported process and coordinate any narrow approved code change; do not remove the gate or enable all users.

## Validate and deliver
- From `site/`: `node --test test/*.test.mjs`, `npx tsc --noEmit`, `npm run build` as appropriate. Optional Kafka service tests run separately. Use fixtures for tests; no operational Slack messages or real NTRIP confirmations without explicit authorization.
- For GitHub/documentation work, do not redeploy the Site. For requested live work, use the installed Sites skill and open the current source in its own Sites checkout, not this GitHub clone. Follow its helper workflow, preserve the existing Site and verify deployment success.
- After a live change, sync the finished source into GitHub and update snapshot provenance, relevant docs and validation. A GitHub push is not a deployment.
- Run root `node scripts/check-handoff.mjs` and, when reconciling a snapshot, `node scripts/check-handoff.mjs --verify-snapshot`. Keep the repository private. Explain actual tests, publication status and unresolved access needs; do not claim unverified live integrations work.
