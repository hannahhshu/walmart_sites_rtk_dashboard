# Project instructions

## Start here

- The current hosted app is in `site/`. Root-level `server.js`, `snowflake.js`, `public/`, and `data/` are the legacy local prototype. Do not change the legacy app unless specifically requested.
- Read `docs/handoff.md`, `docs/architecture.md`, and the relevant section of `docs/runbook.md` before implementation. Use their file map instead of asking the user to reconstruct prior chats.
- The checked-in snapshot is Site version 87. Before a live change, use Sites to locate and open the current published source. Reconcile newer production changes; this GitHub snapshot is not automatically synchronized.

## Preserve behavior and boundaries

- Preserve the existing Site project ID and audience. Do not create a replacement Site or make it public as a workaround.
- Snowflake and Fleet Wrangler are read-only. Do not invent observations or replace live tower/dock/ZIP identity with old fixture data.
- Requests do not physically lower towers or disable NTRIP. Only trusted server-side identities may approve code release or change access.
- Keep dashboard editing, editor management, NTRIP confirmation, cancellation, and owner-only MCP permissions separate. Individual editor grants do not inherit NTRIP confirmation or editor-management rights. Current @rtk-resurveyors membership grants editing plus NTRIP confirmation, survey claiming and explicit survey completion; it never grants editor management.
- Keep code release behind confirmation, concurrency checks, cleanup health, and durable message tracking. Codes must stay out of API responses and logs.
- Preserve monitor state, leases, notification markers, request threads, cancellation tombstones, and the existing Slack destination. Cancelled requests must not capture later tower alerts or cause older threads to be reused.
- Keep human confirmation independent of link opening: GET requests and Slack URL clicks must never approve or cancel anything.
- NTRIP authorization checks live @rtk-resurveyors membership using the verified Slack identity and fixed group/workspace IDs. It has no old-list or editor bypass and fails closed on lookup errors. Read `site/lib/ntrip-access.ts` before changing this boundary.
- Applied migrations `0000` through `0014`, their snapshots, and journal entries are immutable. Append migrations; do not seed live data in schema migrations.

## Validation and publication

From `site/`, use the tests relevant to the change, TypeScript checking when appropriate, and `npm run build`. The full suite uses `node --test test/*.test.mjs`. Preserve the Worker entrypoint's request-scoped connector binding.

Never send live Slack test requests, approve NTRIP, or cancel real requests merely to check rendering. Use unit fixtures or local synthetic previews unless the user authorizes a named live operation.

For GitHub-only documentation/handoff work, do not redeploy the Site. For a requested live change, apply reviewed changes to the current Sites checkout and follow the installed Sites skill for source preparation and publication; do not run its repository helper directly against this GitHub clone. GitHub pushes are not deployments.

Update the relevant handoff/runbook section when behavior, roles, scheduling, or deployment changes. Never add tokens, webhook URLs, lock codes, D1 dumps, generated builds, or local tool state. Check `scripts/check-handoff.mjs` before pushing. Do not push internal source into a public repository without resolving its audience with the owner.
