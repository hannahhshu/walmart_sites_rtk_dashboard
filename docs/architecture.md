# Architecture and feature map

The application runs as a Sites-hosted Vinext/Cloudflare Worker. Plain browser UI files under `site/public/` call server routes under `site/app/api/`. D1 persists overrides and workflow state. The RTK Survery Slack app posts through its bot token; lowered notices require the bot response timestamp to retain their thread.

## Data paths

| Path | Behavior |
| --- | --- |
| Dashboard → `/api/rtk-dock-zips` → Snowflake | Reads current tower identity, location, RTK tags, dock association, most recent ZIP seen, and position observations. Keep the current SQL filters and restored-tower behavior. |
| Dashboard → `/api/live-tower-overrides` → D1 | Reads operator overrides. Lock codes are returned only to dashboard editors. Positions and fixed site computer names remain read-only. |
| Cloud task → native Snowflake tool → Site MCP | Runs the monitor SQL outside the Site MCP request, then forwards the complete result unchanged to `submit_tower_observations`. |
| Site → Slack HTTP API | Posts requests, approval code replies, threaded reminders, and deletes exact stored message IDs. Runtime secret values never enter browser JavaScript. |

The Worker reads `ctx.props.CONNECTORS` and installs it using request-scoped async context before dispatch. `connectorsForRequest()` consumes that context. Do not replace it with a shared mutable global. A direct nested connector call inside cloud MCP has previously returned `binding_unavailable`; reconnecting Snowflake cannot create a missing runtime binding. The supported cloud path is to query Snowflake in the cloud task and submit the observations.

## Lowering and survey lifecycle

```mermaid
flowchart TD
    A[Signed-in visitor requests lowering] --> B[Slack request tags RTK Resurveyors and requester]
    B --> C[Code held; pending approval saved]
    C --> D[Authorized person confirms NTRIP disabled on dashboard]
    C --> E[Requester or editor cancels before release]
    E --> F[Delete Slack parent; block approval; retain tombstone]
    D --> G[Post code in original thread; queue cleanup]
    G --> H[Observe tower lowered then raised]
    H --> I[At least 30 minutes raised in fresh observations]
    I --> J[Threaded survey reminder mentions RTK Resurveyors]
    J --> V[Volunteer confirms via dashboard]
    V --> M[MX lead assigns Zerp work order]
    V --> K[24 hours after claim: follow-up tags RTK Resurveyors]
    J --> U[Unclaimed: awaiting volunteer, no completion countdown]
    K --> L[Resurveyor explicitly closes via dashboard]
    L --> N[Thread mentions closer; manually set RTK Active]
```

Slack confirmation and cancellation buttons are URL buttons into the authenticated dashboard. The person must explicitly confirm in a dialog. Incoming Slack replies and reactions are not consumed. NTRIP disabling and physical tower movement are human actions.

Approval is claimed atomically. Duplicate clicks do not release duplicate codes. A stale or failed cleanup heartbeat withholds code release. Uncertain Slack delivery blocks automatic retries. Code expiry starts when the code reply is posted, rather than when the request was created.

Cancellation is allowed for pending requests before code release starts and before lowering has been recorded. A failed deletion keeps approval blocked and permits retry against the same stored parent. A cancellation tombstone prevents later monitor events from reusing the deleted thread or falling back to an older request. Cancellation does not re-enable NTRIP or change tower position.

Requests created before cancellation ownership was added have no trusted requester email. Dashboard editors can cancel those; display names are not used to infer ownership.

## Roles

| Capability | Authorization source |
| --- | --- |
| View dashboard and request lowering | Signed-in Site visitor, subject to Site sharing |
| Edit local IP, switch, status, or lock code | Baseline emails in `lib/dashboard-access.ts`, D1 `dashboard_editor_grants`, or verified current @rtk-resurveyors membership |
| Add dashboard editors | Original 17 editors in `lib/dashboard-access.ts`; additions do not inherit this right |
| Confirm NTRIP disabled | Verified live @rtk-resurveyors membership in `lib/ntrip-access.ts`; no owner/editor/old-list bypass |
| Claim or complete survey | Verified current @rtk-resurveyors membership; no editor bypass |
| Cancel pending request | Trusted requester email or any current dashboard editor |
| Use monitor/cleanup MCP tools | Owner email check in `app/mcp/route.ts`, currently Hannah |

Paths in this table are relative to `site/`. Authorization uses Sites-authenticated identity, not client-provided names or Slack handles. Do not expose the Worker directly on an untrusted origin that lets callers forge identity headers.

## Timing and notifications

- Two enabled owner-operated cloud jobs run hourly: tower monitoring and expired-code cleanup. An old one-shot verification job remains disabled; it is not the recurring monitor.
- A request is immediately posted when its button is used. Lowering/raising detection depends on hourly checks and archived source freshness.
- The raised interval must be supported by observations spanning 30 minutes; wall-clock waiting alone is insufficient. Observations older than 90 minutes block reminders. The query replays approximately six hours of events.
- The 24-hour completion follow-up starts at the first saved survey claim. Unclaimed surveys do not start this countdown. Retries preserve the deadline; existing pending claims receive the full 24 hours. It runs on the first successful hourly monitor check after it becomes due.
- Code cleanup runs on the first successful hourly check after three hours, normally 3–4 hours after posting. Failures can extend this.
- Operational Slack timestamps use `America/Chicago`. The cloud schedules are configured with `America/Los_Angeles`; scheduling timezone and event-display timezone are different concerns.
- A lowering/resurvey cycle uses its matching request thread. Without a request, lowering stays silent and the survey reminder starts a new thread for that cycle. A later cycle gets a new thread. Legacy cycles without a saved lowering parent use the raised reminder as the follow-up parent. NTRIP requests and survey messages mention @rtk-resurveyors. The explicit NTRIP confirmation allowlist remains unchanged.

There is no incident.io integration, automated Zerp assignment or Slack reply parser. Survey-cycle completion requires an explicit authenticated dashboard confirmation; it does not close a Zerp work order or change RTK status. Survey volunteering is separate from actual work-order assignment; see [survey claims](../site/docs/survey-claims.md).

## Persistent state

| D1 table | Purpose |
| --- | --- |
| `tower_overrides` | Sensitive lock codes plus editable tower overrides |
| `dashboard_editor_grants` | Added editor email, granting actor, and time |
| `tower_alert_monitor` | Saved observations, timers, notification markers, and monitor lease |
| `tower_lowering_threads` | Slack parent, tower, observed lowering, cancellation tombstone |
| `tower_ntrip_approvals` | Request identity, trusted requester email, approval/cancellation status and audit |
| `slack_lock_code_messages` | Code-reply IDs, expiry, cleanup lease and errors; no actual code values |
| `slack_lock_code_cleanup` | Last cleanup health check |
| `tower_survey_followups` | Cycle parent, claim/deadline, follow-up delivery, closure actor and notification state |

Database exports are not source artifacts. Preserve production state during deploys and migrations.

## Where to change things

| Change | Files under `site/` |
| --- | --- |
| Slack request wording, group mention, code reply, thread selection, cancellation | `lib/slack-lock-codes.ts` |
| Request creation and trusted requester identity | `app/api/tower-lowering-requests/route.ts`, `lib/slack-requesters.ts` |
| NTRIP approvers and confirmation endpoint | `lib/ntrip-access.ts`, `app/api/ntrip-confirmations/route.ts` |
| Cancellation API | `app/api/tower-lowering-requests/cancel/route.ts` |
| Editing and access management | `lib/dashboard-access.ts`, `lib/dashboard-editors.ts`, `app/api/dashboard-editors/route.ts` |
| Dashboard data SQL / monitor SQL | `lib/rtk-tower-sql.ts` / `lib/tower-monitor-sql.ts` |
| Raised/lowered state machine and Dallas formatting | `lib/tower-observations.ts` |
| Monitor execution, leases, follow-ups | `lib/tower-monitor.ts` |
| Cloud tools and owner gate | `app/mcp/route.ts` |
| Worker binding propagation | `build/sites-worker.ts`, `lib/connector-context.ts`, `lib/connectors.ts` |
| Table layout, dialogs, browser actions | `public/dashboard.html`, `public/app.js`, `public/styles.css` |
| Fixed site computer names | `lib/rtk-computers.ts` |
| Schema changes | `db/schema.ts`, new migration under `drizzle/` |

## Version 83: silent lowering and dock-state reconciliation

Automatic lowered-position Slack messages are disabled; requests, NTRIP code release, resurvey reminders, volunteering and 24-hour follow-ups remain active. Lowering is tracked internally and binds the request/code thread. Unrequested lowering stays silent until a survey reminder is due. Each dock state is carried forward at tower event times; any fresh Lowered dock keeps the tower Lowered and Raised requires all assigned docks to be fresh/known. This fixes the Kaufman staggered-dock false-cycle split. Pending legacy standalone follow-ups and new volunteer notices resolve to their preceding request when it has no earlier survey cycle, preserving cancellation/channel boundaries. Already-posted historical messages are not moved or deleted.

## Version 84: visible workflow and action attribution

The request area now displays the latest workflow phase, trusted NTRIP confirmer, recorded survey volunteer, Dallas-time timestamp and original Slack thread link. A signed-in read-only projection excludes lock codes and synthetic test surveys. New requests supersede old summaries; stale positions, withheld codes and uncertain releases remain explicit. Claim links remain group-restricted and require confirmation. Successful code replies include a verified-confirmer mention in a separate section while the code stays plain text; no extra reply is created and existing cleanup applies to that reply. Persistent request status retains the original confirmer on retries. Survey-claim notices already mention the verified volunteer. This does not add survey completion/closure. See site/docs/workflow-status.md.


## Version 88 display changes

The table no longer renders Latest workflow cards, while backend workflow tracking and the linked approval/survey panels remain available. The header provides a Slack-logo channel link beside How to use. Completion replies and idempotent completed-message updates include ✅ Survey completed in the existing cycle thread. No database, timer, scope or authorization changes are required.


## Informational health source

POST /api/rtk-health separately reads station metadata and archived RTCM3/status-event telemetry through the existing request-scoped Snowflake connector. Exact Walmart store suffixes connect sites; the UI shows site stations without inferring a physical tower-to-station assignment. Complete-minute Zipline packet health uses the NOC >=60 messages/minute rule, a two-minute backoff and archive watermark. Legacy events use explicit health plus UUID matching. The column has no effect on lowering authorization. Missing or invalid evidence cannot become Healthy. Version 90 removes the age-only Stale classification; older usable archive readings retain their recorded health and visible observation time. See [health definitions and provenance](../site/docs/rtk-health.md).


Version 91 simplifies the health cell to an aggregate badge only. The backend still retains station identities and observation times; health calculation, refresh, permissions and lowering rules are unchanged.
