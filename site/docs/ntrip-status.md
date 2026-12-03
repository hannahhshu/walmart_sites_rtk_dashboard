# Retained NTRIP field, hidden UI

Current handoff: December 3, 2026.

The old NTRIP-status column is not shown in the current directory. Its data/migration and validation helpers remain for compatibility. Do not remove schema history merely because a control is hidden. RTK Status is a manual workflow field and not a physical NTRIP switch; current surveyed-but-inactive state belongs in RTK Status.

See [manager guide](../../docs/MANAGER_HANDOFF.md) and [runbook](../../docs/runbook.md) for current operation. Historical behavior is retained in Git history, not as current instructions.
