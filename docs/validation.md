# Handoff validation

Validated on November 5, 2026 against published Site version 66, source commit `2ce4a20139a6287a42f73a35e3f2b49de4a4bdea`.

- Exported 175 tracked source files into `site/`; omitted generated `tsconfig.tsbuildinfo`. No Site repository history, credentials, installed packages, live D1 data, or local tool state were copied.
- Application files match the captured published source. The two copied operational guides were corrected to remove obsolete test-label/Jared instructions and describe current approval/cancellation behavior. The snapshot records those documentation exceptions.
- All 57 application tests pass from `site/` in the isolated GitHub checkout.
- TypeScript checking passes with incremental output disabled.
- The exported application builds successfully from `site/`.
- The handoff checker found no recognized credential patterns, populated JSON lock-code fields, or broken local documentation links.
- Checks used the existing validated dependency installation through an ignored local junction. A new clean dependency install was not rerun.
- No live Slack requests, approvals, cancellations, Snowflake writes, database changes, or Site deployments were performed for this handoff.

Run `node scripts/check-handoff.mjs` for credential/path/link checks on future changes. Add `--verify-snapshot` to compare against this captured publication; after an authorized feature changes, update source provenance when reconciling the resulting published version.
