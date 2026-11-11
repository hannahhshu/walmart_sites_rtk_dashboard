# Walmart DDS Towers and RTK Survey

The hosted dashboard displays Walmart RTK towers, docks, ZIPs, and operator-entered overrides. RTK Survey posts lowering requests to Slack, releases a lock code after authorized NTRIP confirmation, and sends tower and survey reminders.

**Current application source: [`site/`](site/).** The Node app and `data/` files at the repository root are the older local prototype, retained for history. Run current application commands from `site/`, not the repository root. Its old instructions are preserved in [the legacy guide](docs/legacy-local-app.md).

- [Live dashboard](https://walmart-dds-towers.zipline.chatgpt.site/)
- [Start the handoff](docs/handoff.md)
- [Architecture and feature map](docs/architecture.md)
- [Operations and deployment runbook](docs/runbook.md)
- [Coding-agent instructions](AGENTS.md)

## Local development

Requires Node.js 22.13 or newer, including `node:sqlite`, and npm. From the repository root:

```sh
cd site
npm run install:ci
node --test test/*.test.mjs
node node_modules/typescript/bin/tsc --noEmit --incremental false
npm run build
npm run dev
```

The development server normally uses `http://127.0.0.1:5173/`. Live Snowflake, Sites identity, runtime secrets, and production D1 state are not supplied by this repository. Local preview uses a development identity without production editor or NTRIP permissions. See the [runbook](docs/runbook.md) for local database setup and safe testing.

## Current workflow

1. When all RTK towers at a site are Active (at least two identified), a signed-in visitor can request lowering. Slack tags DFW GSSO on-call and the verified requester when a Slack identity can be matched.
2. The code stays held until an authorized person confirms NTRIP is disabled on the dashboard. The Slack button opens that signed-in confirmation page; the software does not disable NTRIP itself.
3. The code is posted once into the original thread and queued for hourly cleanup after three hours, normally within 3–4 hours.
4. Before code release starts, the requester or a dashboard editor can cancel the request. Cancellation deletes the stored Slack parent, removes approval controls, and blocks code release.
5. Observed lowering and survey reminders use one thread per lowering/resurvey cycle. Without a valid request, the lowered alert starts that cycle’s thread. A reminder requires observations spanning at least 30 minutes continuously raised after lowering.
6. A one-time follow-up is due 24 hours after the survey reminder. Automated survey claiming, reply interpretation, and completion/closure are not implemented.

The two active cloud jobs run hourly. Monitoring does not require the dashboard or a user's computer to remain open. Source latency, failed runs, and approval failures can delay messages.

## Source and deployment

This handoff captures **published Site version 84**, source commit `12ecff1f2a01ca719ba0dc4a4c2a5be309dbb5fa`, checked on November 10, 2026. [Snapshot provenance](docs/site-source-snapshot.json) records the original file hashes. Two copied operational guides are corrected to match the current behavior; application code is unchanged.

GitHub is a source/review handoff. A GitHub push does not publish the live Site, transfer Site ownership, copy runtime data, or transfer cloud jobs. Use the supported Sites workflow for the existing project, as described in the runbook.

## Data and credentials

Keep this source in an approved private repository: it contains internal operational configuration and access lists. Never commit Slack tokens, webhook URLs, actual lock codes, environment files, D1 exports, or browser/tool session data. Production secrets are configured in Sites; the database is managed separately. Run `node scripts/check-handoff.mjs` before a source handoff.
