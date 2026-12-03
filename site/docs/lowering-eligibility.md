# Lowering requests and source validation

Current handoff: December 3, 2026.

All current directory towers can request lowering, regardless of RTK status, survey state or peer count. The old all-active and surveyed-inactive restrictions are removed. The API still validates the current authoritative tower/site through `lib/lowering-eligibility.ts`, rather than trusting client location text. Requests do not disable NTRIP or give clearance; an authorized current resurveyor must approve after the physical action. See `app/api/tower-lowering-requests/route.ts` and `public/app.js`.

See [manager guide](../../docs/MANAGER_HANDOFF.md) and [runbook](../../docs/runbook.md) for current operation. Historical behavior is retained in Git history, not as current instructions.
