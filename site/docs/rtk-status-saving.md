# RTK status saving

Current operational overview: [manager guide](../../docs/MANAGER_HANDOFF.md). Some dated sections below describe superseded implementation decisions; use the manager guide and current code for roles, timers, lowering eligibility and active integrations.


The page refreshes every minute. Previously a refresh could capture old override data, wait for Snowflake, then replace a newly saved RTK status with its older snapshot. The write could succeed while the display appeared to revert. A deterministic regression test reproduces that ordering.

Refreshes now pause during RTK saves and discard any snapshot spanning an edit. The API reads back the written RTK status before acknowledging success, and the client checks that acknowledgement. The dropdown shows Saving while pending; failures restore the prior value and retain a visible inline error. Access checks remain enforced.

Also removed an out-of-scope cache reference from the NTRIP save handler that could report failure after its write had succeeded. No operational statuses or telemetry were changed by testing.
