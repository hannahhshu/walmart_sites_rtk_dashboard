# Cloud tower reminder workflow

See the current [architecture](../../docs/architecture.md) and [runbook](../../docs/runbook.md).

The owner-operated hourly task queries Snowflake through its own connected tool, forwards the complete result to submit_tower_observations, and reads get_tower_alert_status. Do not use nested Snowflake connector calls from cloud MCP or send a second Slack message from the task. Preserve saved state and notification markers.

The reminder requires fresh observations spanning at least 30 minutes raised after lowering. Survey reminders and the 24-hour completion follow-up mention only @rtk-resurveyors. Matching cycles use the request thread; unrequested lowering starts the cycle thread for later survey messages. Later cycles get new threads. NTRIP requests continue to mention @dfw-gsso-oncall. Cancelled requests retain tombstones so later events do not reuse a deleted or older thread.

Healthy unchanged runs remain quiet. Source/submission failures must remain visible. No Snowflake or Fleet Wrangler writes are part of this workflow.

See [cycle threading](tower-cycle-threads.md) for parent selection, retries, and legacy limitations.

## Version 72 recipient update

New NTRIP lowering requests now tag @rtk-resurveyors, superseding the earlier @dfw-gsso-oncall mention. Survey reminders use the same group. Group membership grants no dashboard permissions; the existing NTRIP approval allowlist is unchanged.

## Survey volunteering (v75)

New reminders include a Slack-to-dashboard claim button. One signed-in volunteer is saved per cycle and mentioned in its thread. MX shift leads still create/assign the Zerp work order. The 24-hour follow-up always tags @rtk-resurveyors, even when a volunteer is saved. Existing queues and timing remain intact. See [survey claiming](survey-claims.md).
