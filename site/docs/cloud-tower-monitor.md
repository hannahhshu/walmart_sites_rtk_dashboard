# Cloud tower reminder workflow

See the current [architecture](../../docs/architecture.md) and [runbook](../../docs/runbook.md).

The owner-operated hourly task queries Snowflake through its own connected tool, forwards the complete result to submit_tower_observations, and reads get_tower_alert_status. Do not use nested Snowflake connector calls from cloud MCP or send a second Slack message from the task. Preserve saved state and notification markers.

The reminder requires fresh observations spanning at least 30 minutes raised after lowering. Survey reminders and the 24-hour completion follow-up mention only @dfw-gsso-oncall. Matching cycles use the request thread; unrequested events remain standalone. Cancelled requests retain tombstones so later events do not reuse a deleted or older thread.

Healthy unchanged runs remain quiet. Source/submission failures must remain visible. No Snowflake or Fleet Wrangler writes are part of this workflow.
