# File and document map

Paths below are relative to the repository root. This inventory covers every file captured from published v120; generated tsbuildinfo is intentionally excluded. The manager guide explains the architecture and current workflow. The documentation/test-only handoff corrections are recorded in the snapshot manifest.

## Handoff documents

| File | Purpose |
| --- | --- |
| `docs/MANAGER_HANDOFF.md` | Manager-facing guide, ownership, operation and Codex use. |
| `docs/handoff.md` | Compatibility entry point to the current manager guide. |
| `docs/architecture.md` | Runtime, data flow and authorization boundaries. |
| `docs/DEV_SETUP.md` | Clone/install/preview/check/publish instructions. |
| `docs/runbook.md` | Operational troubleshooting, recovery and validation. |
| `docs/CODEX_PROMPTS.md` | Copy-ready maintenance prompts. |
| `docs/FILE_MAP.md` | This exhaustive inventory. |
| `docs/validation.md` | Actual validation results and limitations. |
| `docs/site-source-snapshot.json` | Version, source commit, hashes and declared handoff-only differences. |
| `docs/cleanup-manifest.json` | Removed/excluded files and preserved history. |

## Application source

| File | What it does |
| --- | --- |
| `site/.gitignore` | Exclude dependency/build/cache/secret files. |
| `site/.npmrc` | Repository npm installation options. |
| `site/.openai/hosting.json` | Existing Site ID, D1/MCP declarations and allowed read-only connector declarations. |
| `site/README.md` | Application quick start and links to current root handoff docs. |
| `site/app/api/dashboard-editors/route.ts` | List/add active field editors; current group-only management. |
| `site/app/api/live-tower-overrides/[towerId]/route.ts` | Authorize/validate and persist one tower field edit without overwriting other fields. |
| `site/app/api/live-tower-overrides/route.ts` | Read D1 overrides with editor-restricted lock-code values. |
| `site/app/api/ntrip-confirmations/route.ts` | Read pending approvals and explicitly confirm NTRIP via authorized POST. |
| `site/app/api/rtk-dock-zips/route.ts` | Read current directory mappings and latest ZIP/dock position telemetry. |
| `site/app/api/rtk-health/route.ts` | Authenticated same-origin health API with private/no-store responses. |
| `site/app/api/sites/[id]/route.ts` | Individual site endpoint and its source validation. |
| `site/app/api/sites/route.ts` | Directory response for the browser. |
| `site/app/api/snowflake-login/route.ts` | Supported top-level Snowflake app-consent navigation. |
| `site/app/api/survey-claims/route.ts` | Authenticated explicit claim and completion API; rechecks current group. |
| `site/app/api/survey-claims/test/route.ts` | Protected synthetic survey preview/testing endpoint. |
| `site/app/api/tower-lowering-requests/cancel/route.ts` | Requester/editor cancellation and durable safe deletion state. |
| `site/app/api/tower-lowering-requests/route.ts` | Validate current tower/site and send a held-code lowering request. |
| `site/app/chatgpt-auth.ts` | Reads trusted hosted identity and provides supported sign-in helpers. |
| `site/app/globals.css` | Outer page/frame styles. |
| `site/app/layout.tsx` | Root application layout and document metadata. |
| `site/app/mcp/route.ts` | Cloud MCP tool definitions, owner-email gate and observation/cleanup dispatch. |
| `site/app/page.tsx` | Hosts the dashboard iframe. |
| `site/build/connector-preview-plugin.mjs` | Vite local connector-preview integration. |
| `site/build/connector-preview-worker.mjs` | Worker side of local connector preview. |
| `site/build/sites-vite-plugin.LICENSE` | Required license for the Sites build plugin. |
| `site/build/sites-vite-plugin.ts` | Sites build/runtime packaging integration. |
| `site/build/sites-worker.ts` | Worker fetch entrypoint and request-scoped connector forwarding. |
| `site/cloudflare-env.d.ts` | Worker D1/secret binding TypeScript declarations, without secret values. |
| `site/components.json` | UI-generator configuration. |
| `site/components/connector-error.tsx` | App connector-error/consent presentation component. |
| `site/components/ui/accordion.tsx` | Reusable accordion UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/alert-dialog.tsx` | Reusable alert dialog UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/alert.tsx` | Reusable alert UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/aspect-ratio.tsx` | Reusable aspect ratio UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/attachment.tsx` | Reusable attachment UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/avatar.tsx` | Reusable avatar UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/badge.tsx` | Reusable badge UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/breadcrumb.tsx` | Reusable breadcrumb UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/bubble.tsx` | Reusable bubble UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/button-group.tsx` | Reusable button group UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/button.tsx` | Reusable button UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/calendar.tsx` | Reusable calendar UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/card.tsx` | Reusable card UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/carousel.tsx` | Reusable carousel UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/chart.tsx` | Reusable chart UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/checkbox.tsx` | Reusable checkbox UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/collapsible.tsx` | Reusable collapsible UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/combobox.tsx` | Reusable combobox UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/command.tsx` | Reusable command UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/context-menu.tsx` | Reusable context menu UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/dialog.tsx` | Reusable dialog UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/direction.tsx` | Reusable direction UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/drawer.tsx` | Reusable drawer UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/dropdown-menu.tsx` | Reusable dropdown menu UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/empty.tsx` | Reusable empty UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/field.tsx` | Reusable field UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/form.tsx` | Reusable form UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/hover-card.tsx` | Reusable hover card UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/input-group.tsx` | Reusable input group UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/input-otp.tsx` | Reusable input otp UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/input.tsx` | Reusable input UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/item.tsx` | Reusable item UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/kbd.tsx` | Reusable kbd UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/label.tsx` | Reusable label UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/marker.tsx` | Reusable marker UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/menubar.tsx` | Reusable menubar UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/message-scroller.tsx` | Reusable message scroller UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/message.tsx` | Reusable message UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/native-select.tsx` | Reusable native select UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/navigation-menu.tsx` | Reusable navigation menu UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/pagination.tsx` | Reusable pagination UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/popover.tsx` | Reusable popover UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/progress.tsx` | Reusable progress UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/radio-group.tsx` | Reusable radio group UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/resizable.tsx` | Reusable resizable UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/scroll-area.tsx` | Reusable scroll area UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/select.tsx` | Reusable select UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/separator.tsx` | Reusable separator UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/sheet.tsx` | Reusable sheet UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/sidebar.tsx` | Reusable sidebar UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/skeleton.tsx` | Reusable skeleton UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/slider.tsx` | Reusable slider UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/sonner.tsx` | Reusable sonner UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/spinner.tsx` | Reusable spinner UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/switch.tsx` | Reusable switch UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/table.tsx` | Reusable table UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/tabs.tsx` | Reusable tabs UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/textarea.tsx` | Reusable textarea UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/toggle-group.tsx` | Reusable toggle group UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/toggle.tsx` | Reusable toggle UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/components/ui/tooltip.tsx` | Reusable tooltip UI primitive from the starter; not the main plain-JavaScript dashboard. |
| `site/db/index.ts` | D1/Drizzle database access. |
| `site/db/schema.ts` | Application tables and fields; no live record values. |
| `site/docs/cloud-tower-monitor.md` | Hourly native Snowflake-to-MCP observation submission, cleanup and owner boundary. |
| `site/docs/dashboard-editor-access.md` | Live resurveyor membership, explicit individual field-editor grants and Add editor. |
| `site/docs/dock-position-data.md` | Current bay/dock associations and evidence used for tower position. |
| `site/docs/lowering-eligibility.md` | Current request source validation; status/peer-count restrictions are removed. |
| `site/docs/ntrip-group-access.md` | Server-side group membership and verified identity for NTRIP approval. |
| `site/docs/ntrip-status.md` | Compatibility note for retained hidden NTRIP fields; not an exposed column. |
| `site/docs/rtk-health.md` | Archive calculation, mapping, missing-data handling, verified repairs and inactive live-adapter setup. |
| `site/docs/rtk-status-saving.md` | Revision guards, D1 acknowledgement/readback and rollback for status-save races. |
| `site/docs/slack-lock-code-cleanup.md` | Durable code-message expiry jobs, cleanup heartbeat and code-release safeguards. |
| `site/docs/slack-test-routing.md` | Test versus production channel behavior and safe synthetic testing boundaries. |
| `site/docs/survey-claims.md` | Group-only claim reservation, attribution, MX work-order notification and delivery retry states. |
| `site/docs/survey-completion.md` | 24 hours after first claim; explicit closure, attribution, button removal and parent reaction. |
| `site/docs/tower-cycle-threads.md` | One canonical thread per lowering/resurvey cycle, including cancellation/history handling. |
| `site/docs/workflow-status.md` | Durable state projection; the old visible latest-workflow card is removed. |
| `site/drizzle.config.ts` | Migration generation configuration. |
| `site/drizzle/0000_young_harrier.sql` | Applied migration: initial application store; preserve historical order. |
| `site/drizzle/0001_anna_position_demo.sql` | Applied migration: historical Anna demo seed (already followed by removal; do not rerun as a live fix); preserve historical order. |
| `site/drizzle/0002_remove_anna_position_demo.sql` | Applied migration: historical demo cleanup; preserve historical order. |
| `site/drizzle/0003_tower_alert_monitor.sql` | Applied migration: tower monitor state; preserve historical order. |
| `site/drizzle/0004_editable_rtk_local_ip.sql` | Applied migration: editable RTK local IP; preserve historical order. |
| `site/drizzle/0005_editable_rtk_computer_name.sql` | Applied migration: computer-name history; preserve historical order. |
| `site/drizzle/0006_slack_lock_code_cleanup.sql` | Applied migration: lock-code expiry tracking; preserve historical order. |
| `site/drizzle/0007_tower_lowering_threads.sql` | Applied migration: lowering thread records; preserve historical order. |
| `site/drizzle/0008_tower_survey_followups.sql` | Applied migration: survey follow-up records; preserve historical order. |
| `site/drizzle/0009_ntrip_approvals.sql` | Applied migration: NTRIP approval records; preserve historical order. |
| `site/drizzle/0010_dashboard_editor_grants.sql` | Applied migration: individual editor grants; preserve historical order. |
| `site/drizzle/0011_lowering_request_cancellation.sql` | Applied migration: request cancellation and tombstones; preserve historical order. |
| `site/drizzle/0012_slack_followup_channel.sql` | Applied migration: stored follow-up channel; preserve historical order. |
| `site/drizzle/0013_brainy_silvermane.sql` | Applied migration: survey claim audit/delivery; preserve historical order. |
| `site/drizzle/0014_survey_completion.sql` | Applied migration: survey closure audit/delivery; preserve historical order. |
| `site/drizzle/0015_mature_proteus.sql` | Applied migration: legacy grant policy history; preserve historical order. |
| `site/drizzle/0016_certain_vampiro.sql` | Applied migration: explicit active editor grant flag; preserve historical order. |
| `site/drizzle/0017_breezy_calypso.sql` | Applied migration: retained survey/activation field; preserve historical order. |
| `site/drizzle/meta/0000_snapshot.json` | Immutable generated schema snapshot for migration 0000. |
| `site/drizzle/meta/0001_snapshot.json` | Immutable generated schema snapshot for migration 0001. |
| `site/drizzle/meta/0002_snapshot.json` | Immutable generated schema snapshot for migration 0002. |
| `site/drizzle/meta/0003_snapshot.json` | Immutable generated schema snapshot for migration 0003. |
| `site/drizzle/meta/0004_snapshot.json` | Immutable generated schema snapshot for migration 0004. |
| `site/drizzle/meta/0005_snapshot.json` | Immutable generated schema snapshot for migration 0005. |
| `site/drizzle/meta/0006_snapshot.json` | Immutable generated schema snapshot for migration 0006. |
| `site/drizzle/meta/0007_snapshot.json` | Immutable generated schema snapshot for migration 0007. |
| `site/drizzle/meta/0008_snapshot.json` | Immutable generated schema snapshot for migration 0008. |
| `site/drizzle/meta/0009_snapshot.json` | Immutable generated schema snapshot for migration 0009. |
| `site/drizzle/meta/0010_snapshot.json` | Immutable generated schema snapshot for migration 0010. |
| `site/drizzle/meta/0011_snapshot.json` | Immutable generated schema snapshot for migration 0011. |
| `site/drizzle/meta/0012_snapshot.json` | Immutable generated schema snapshot for migration 0012. |
| `site/drizzle/meta/0013_snapshot.json` | Immutable generated schema snapshot for migration 0013. |
| `site/drizzle/meta/0014_snapshot.json` | Immutable generated schema snapshot for migration 0014. |
| `site/drizzle/meta/0015_snapshot.json` | Immutable generated schema snapshot for migration 0015. |
| `site/drizzle/meta/0016_snapshot.json` | Immutable generated schema snapshot for migration 0016. |
| `site/drizzle/meta/0017_snapshot.json` | Immutable generated schema snapshot for migration 0017. |
| `site/drizzle/meta/_journal.json` | Immutable Drizzle migration journal. |
| `site/eslint.config.mjs` | Lint configuration. |
| `site/examples/d1/app/api/notes/route.ts` | Optional starter D1 example, not a live route; retained as source reference. |
| `site/examples/d1/db/schema.ts` | Optional starter D1 example, not a live route; retained as source reference. |
| `site/hooks/use-mobile.ts` | Shared responsive breakpoint hook. |
| `site/lib/connector-context.ts` | Async request-local connector storage/diagnostics. |
| `site/lib/connector-contract.mts` | Shared connector types/contract. |
| `site/lib/connector-errors.mts` | Classify connector failures. |
| `site/lib/connector-preview.d.ts` | Type declarations for local connector preview. |
| `site/lib/connectors.ts` | Request-bound native app invocation contract. |
| `site/lib/dashboard-access.ts` | Legacy compatibility exports intentionally grant no named-list privileges. |
| `site/lib/dashboard-editors.ts` | Group-or-active-email field editing and group-only editor management. |
| `site/lib/grafana-rtk-health.ts` | Prepared server-only production datasource discovery and fixed PromQL query; not activated. |
| `site/lib/kafka-rtk-health.ts` | Validate/fetch an optional hosted Kafka rate-service response; not activated. |
| `site/lib/lowering-eligibility.ts` | Read and validate current authoritative tower/site membership; not a status gate. |
| `site/lib/ntrip-access.ts` | Verify Slack human identity and current RTK Resurveyors membership; no legacy bypass. |
| `site/lib/rtk-computers.ts` | Fixed site-to-RTK-computer-name map. |
| `site/lib/rtk-health.ts` | Archive RTCM frame rates, registry mapping fallbacks, thresholds and optional live-source selection. |
| `site/lib/rtk-tower-sql.ts` | Current Zerp RTK tower selection and unambiguous current bay assignments. |
| `site/lib/slack-lock-codes.ts` | Slack messages and buttons, code release/cleanup, thread lookup, claim/closure, retries and state projection. |
| `site/lib/slack-requesters.ts` | Match authenticated requester work email to a verified Slack identity for mentions. |
| `site/lib/snowflake-result.ts` | Validate and normalize Snowflake result cells, columns and counts. |
| `site/lib/tower-monitor-sql.ts` | Fixed read-only historical observation query for the background task. |
| `site/lib/tower-monitor.ts` | Monitor orchestration, leases, state persistence, due reminders and cloud submission handling. |
| `site/lib/tower-observations.ts` | Parse and validate observations; apply evidence-based Lowered/Raised cycle rules. |
| `site/lib/utils.ts` | Shared UI/class-name utilities. |
| `site/next.config.ts` | Framework configuration. |
| `site/package-lock.json` | Exact dependency resolution for repeatable installation. |
| `site/package.json` | Dependencies, Node requirement and install/dev/build/start scripts. |
| `site/postcss.config.mjs` | CSS processing configuration. |
| `site/public/app.js` | Main table, filters, roles, field saves, refresh revision guards, health display and linked workflow dialogs. |
| `site/public/dashboard.html` | Main page, column/filter menus, How to use and Add editor dialogs. |
| `site/public/favicon.svg` | Site icon. |
| `site/public/file.svg` | Unused starter file illustration retained in exact source export. |
| `site/public/globe.svg` | Starter illustration retained in exact source export. |
| `site/public/styles.css` | Responsive table/layout, modal styling, state colors and presentation. |
| `site/public/window.svg` | Starter illustration retained in exact source export. |
| `site/scripts/build-verified.sh` | Portable install/build/preview helper: build verified. |
| `site/scripts/connector-preview/connector-preview-session.mjs` | Local connector-preview connector preview session support; preserve protocol compatibility. |
| `site/scripts/connector-preview/host-binding.mjs` | Local connector-preview host binding support; preserve protocol compatibility. |
| `site/scripts/connector-preview/protocol.mjs` | Local connector-preview protocol support; preserve protocol compatibility. |
| `site/scripts/execution-profile.mjs` | Portable install/build/preview helper: execution profile. |
| `site/scripts/install-ci.mjs` | Portable install/build/preview helper: install ci. |
| `site/scripts/install-ci.sh` | Portable install/build/preview helper: install ci. |
| `site/scripts/install-pnpm.sh` | Portable install/build/preview helper: install pnpm. |
| `site/scripts/npm-install.mjs` | Portable install/build/preview helper: npm install. |
| `site/scripts/pnpm-install.mjs` | Portable install/build/preview helper: pnpm install. |
| `site/scripts/run-framework.mjs` | Portable install/build/preview helper: run framework. |
| `site/scripts/sites-env.mjs` | Portable install/build/preview helper: sites env. |
| `site/scripts/sites-env.sh` | Portable install/build/preview helper: sites env. |
| `site/services/rtk-rate-consumer/.dockerignore` | Optional Kafka service dependency/configuration file: .dockerignore. No production credentials. |
| `site/services/rtk-rate-consumer/.gitignore` | Optional Kafka service dependency/configuration file: .gitignore. No production credentials. |
| `site/services/rtk-rate-consumer/Dockerfile` | Non-root optional backend container build; not a live deployment. |
| `site/services/rtk-rate-consumer/README.md` | Separate unactivated service: hosting/access/schema prerequisites, config and acceptance checklist. |
| `site/services/rtk-rate-consumer/package-lock.json` | Optional Kafka service dependency/configuration file: package-lock.json. No production credentials. |
| `site/services/rtk-rate-consumer/package.json` | Optional Kafka service dependency/configuration file: package.json. No production credentials. |
| `site/services/rtk-rate-consumer/src/http.mjs` | Authenticated rate/readiness API and process liveness route. |
| `site/services/rtk-rate-consumer/src/json-adapter.mjs` | Example adapter only; production Kafka wire format remains unverified. |
| `site/services/rtk-rate-consumer/src/rates.mjs` | CRC/frame validation, deduplication, rolling windows and rate aggregation. |
| `site/services/rtk-rate-consumer/src/server.mjs` | Optional KafkaJS consumer startup, configuration, partition/readiness and HTTP service wiring. |
| `site/services/rtk-rate-consumer/test/rates.test.mjs` | Regression tests for rates. Uses fixtures, not operational Slack actions. |
| `site/test/connector-context.test.mjs` | Regression tests for connector context. Uses fixtures, not operational Slack actions. |
| `site/test/dock-associations.test.mjs` | Regression tests for dock associations. Uses fixtures, not operational Slack actions. |
| `site/test/grafana-rtk-health.test.mjs` | Regression tests for grafana rtk health. Uses fixtures, not operational Slack actions. |
| `site/test/kafka-rtk-health.test.mjs` | Regression tests for kafka rtk health. Uses fixtures, not operational Slack actions. |
| `site/test/live-tower-refresh.test.mjs` | Regression tests for live tower refresh. Uses fixtures, not operational Slack actions. |
| `site/test/lowering-request.test.mjs` | Regression tests for lowering request. Uses fixtures, not operational Slack actions. |
| `site/test/rtk-health.test.mjs` | Regression tests for rtk health. Uses fixtures, not operational Slack actions. |
| `site/test/rtk-ip-permissions.test.mjs` | Regression tests for rtk ip permissions. Uses fixtures, not operational Slack actions. |
| `site/test/rtk-status-save.test.mjs` | Regression tests for rtk status save. Uses fixtures, not operational Slack actions. |
| `site/test/snowflake-result.test.mjs` | Regression tests for snowflake result. Uses fixtures, not operational Slack actions. |
| `site/test/survey-activation.test.mjs` | Regression tests for survey activation. Uses fixtures, not operational Slack actions. |
| `site/test/tower-observations.test.mjs` | Regression tests for tower observations. Uses fixtures, not operational Slack actions. |
| `site/tsconfig.json` | TypeScript configuration. |
| `site/vendor/shadcn-tailwind-4.13.0.LICENSE.md` | Vendored UI CSS or required license; retain licensing. |
| `site/vendor/shadcn-tailwind-4.13.0.css` | Vendored UI CSS or required license; retain licensing. |
| `site/vite.config.ts` | Vinext, Sites and local binding/preview configuration. |

`site/test/directory-recovery.test.mjs` tests the read-only directory recovery loop, including cooldowns, permanent access failures, hidden tabs and single pending requests.

## Station MAC column additions (v128)

| File | Purpose |
| --- | --- |
| `site/docs/station-mac-addresses.md` | Source mapping, access, override priority and maintenance limitations. |
| `site/drizzle/0018_station_mac_address.sql` | Adds the nullable MAC override field without seeding data. |
| `site/drizzle/meta/0018_snapshot.json` | Drizzle schema snapshot for migration 0018. |
| `site/test/station-mac.test.mjs` | Initial mapping, rendering and acknowledged in-place save regressions. |

Existing `site/public/app.js`, `dashboard.html`, `styles.css`, overrides API, DB schema, migration journal and related tests implement the column and protected persistence.
