# Architecture

## Data paths
- Browser: `site/app/page.tsx` hosts `site/public/dashboard.html` in a same-origin iframe. `public/app.js` calls authenticated `/api` endpoints and renders the directory.
- Current tower/site/tag and dock/ZIP/position reads: fixed Snowflake SQL in `lib/rtk-tower-sql.ts`, `/api/rtk-dock-zips`, and `lib/snowflake-result.ts`. Only unambiguous current bay assignments count; ZIP is latest seen, not guaranteed occupancy.
- Operator values and workflow state: existing Cloudflare D1 `DB`, schema in `db/schema.ts`, ordered Drizzle migrations. Lock codes are editor-restricted.
- Slack: `lib/slack-lock-codes.ts` sends through the bot API, stores exact message IDs, and enforces confirmation, expiry cleanup, claim/closure and duplicate-delivery protections.
- Cloud monitor: enabled hourly automation runs native Snowflake SQL then submits unchanged observations to `/mcp`. It continues with the browser/laptop closed when its account/connections remain valid. This is a managed AI cloud task, not a cron process in the repo.
- Connector boundary: `build/sites-worker.ts` forwards `ctx.props.CONNECTORS` into request-scoped context, consumed by `lib/connectors.ts`. Nested cloud MCP connectors can be unavailable; use native query plus submission.
- Health: delayed Snowflake archive by default; prepared Grafana HTTPS and optional Kafka HTTPS adapters only activate when approved Site secrets are configured. A separate Kafka container cannot run directly as a raw-TCP Sites Worker.

## Roles and state
See [manager guide](MANAGER_HANDOFF.md) for permissions. An active email grant is not Slack-group membership; a dashboard editor is not a hosting administrator. `/mcp` currently checks Hannah's email. Production D1, runtime secrets, source repository and schedule ownership are independent from the GitHub checkout.

## Timers
Observed Lowered -> Raised + 30 minutes raised evidence -> next successful hourly survey check. First claim + 24 hours -> next successful follow-up. Code post + 3 hours -> next successful hourly expiry cleanup. Human status updates remain explicit. Saved state prevents retries from duplicating messages.
