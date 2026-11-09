# Walmart DDS Towers cloud monitor diagnosis

Verified October 21, 2026 against https://walmart-dds-towers.zipline.chatgpt.site.

## Outcome

The monitor is blocked by a Sites platform limitation. The cloud MCP connection reaches the published Worker and retains its CONNECTORS binding, but that binding refuses nested connected-plugin calls from a Site MCP invocation. Reconnecting Snowflake cannot enable this unsupported request mode.

Exact provider response from `check_tower_alerts`:

> Snowflake access: binding_unavailable. This tool requires connected plugins, which aren't supported when using a Site as an MCP plugin yet.

Runtime presence flags returned through the actual cloud MCP connection:

```json
{
  "entrypointReached": true,
  "executionContextPropsPresent": true,
  "connectorBindingPresent": true
}
```

The same cloud request's connector `getContext()` reports `{"status":"binding_unavailable"}`.

## Source and request trace

The existing Site project is `appgprj_6ac827215f108191baf66db2fb884610`. The starting published version was 21, commit `f5089c33caebd53df5c85ede8d946abe76ff4155`. The current source was opened from that Site's source repository using the supported Sites workflow.

Both paths use `build/sites-worker.ts`, selected by `vite.config.ts`. The Worker captures trusted `ctx.props.CONNECTORS` before calling the Vinext handler. `runWithConnectorBinding()` stores it in AsyncLocalStorage; `connectorsForRequest()` reads that same request-scoped store. The compiled build contains one shared connector-context module, and async isolation tests pass.

Browser path: `public/app.js` sends a same-origin POST to `/api/rtk-dock-zips`; the route invokes Snowflake's `sql_exec_tool` using `connectorsForRequest()`. The signed-in hosted dashboard loaded current Snowflake data for 18 sites after the diagnostic deployment.

Cloud path: the existing Walmart DDS Towers plugin invokes `/mcp`, which authorizes the owner and calls `checkTowerAlerts()`. This uses the same connector helper and Snowflake connector/action. The captured binding is present in this route; its invocation returns the explicit unsupported-Site-MCP message above. The failure occurs before Snowflake SQL execution, not in row parsing, Slack delivery, or the 30-minute transition logic.

The existing canonical Snowflake plugin declaration is allowed by Sites eligibility and remains declared read-only. A service-access token does not supply connected-app consent and is not a supported replacement for the nested capability.

## Published changes and verification

Version 23, source commit `43c2c5cbcb19c1a447ab16724e00bf8636aa2697`, deployment `appgdep_6ad905e61d288191a531deb591b6b79a`, successfully published to the existing URL and audience. It preserves the platform's actual failure message instead of recommending reconnection and adds presence-only request diagnostics. No credentials or capability objects are exposed.

The production build, TypeScript check, Snowflake result tests and concurrent connector-context isolation test passed. Both `get_tower_alert_status` and `check_tower_alerts` were exercised through the existing cloud MCP connection after deployment. The latter still fails with the exact platform response above, so successful unattended checks and Slack delivery are not verified or operational.

Saved monitor state was read before and after: `checkedAt` is null and `towers` is empty in both. Diagnostic failures update `lastError` but do not reset tower state. The 30-minute delay, replay rules, freshness check, lease, existing Slack secret/destination, and Jared mention `<@U09J4ACDD0T>` remain unchanged. No Fleet Wrangler or Snowflake records were modified.

## Required platform change

Sites Dispatch must support invoking declared connected apps from authenticated Site MCP requests, including cloud-scheduled invocations. It must supply a functional request-scoped CONNECTORS capability using the authenticated caller's connection, workspace policy and consent, rather than the current stub that returns binding_unavailable. Site service access alone cannot grant this authority.

After that support is available, call the unchanged `check_tower_alerts` cloud action and read back `get_tower_alert_status`. Verify a non-null successful check time and populated observations before enabling a linked recurring schedule. The Site currently reports no linked cloud schedules. Do not claim reminders run while the website is closed until both the supported source path and schedule are verified.
