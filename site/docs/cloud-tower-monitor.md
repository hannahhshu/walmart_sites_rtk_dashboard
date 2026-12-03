# Hourly tower monitor

Current handoff: December 3, 2026.

The enabled main cloud task runs native Snowflake SQL from `get_tower_monitor_query`, submits the complete unchanged JSON via `submit_tower_observations`, then reads status. Submission also performs expired-code cleanup. Do not use nested `check_tower_alerts` as a reconnect workaround. Lowered announcements are off. Preserve observed Lowered -> Raised, >=30 minutes raised evidence, freshness checks and saved leases/markers. See the root runbook for ownership and recovery; the owner gate currently names Hannah.

See [manager guide](../../docs/MANAGER_HANDOFF.md) and [runbook](../../docs/runbook.md) for current operation. Historical behavior is retained in Git history, not as current instructions.
