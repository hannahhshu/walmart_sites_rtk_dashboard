# Site-wide RTK lowering eligibility

New lowering requests require at least two RTK-tagged towers identified at the same full source location, with every RTK tower at that location Active. A third RTK tower also participates. Any Not active, Surveying in progress, unknown unit status, or pending status save disables every new-request button at that site. The buttons remain visible in grey, labeled "Cannot request lowering", with the explanation "All RTK towers at this site must be Active." Table filters do not reduce the group being checked. Distinct Walmart locations remain separate.

The browser uses the full loaded directory. The POST handler independently queries the current RTK tower directory through the request-scoped Snowflake integration, identifies the requested tower's authoritative source site and siblings, and reads their current saved RTK statuses from D1. It does not trust a client-supplied sibling list or site name. The Slack request uses the authoritative site name. Missing, incomplete, conflicting, or unavailable directory results block new requests without sending Slack messages.

As elsewhere in the dashboard, an absent/null RTK status override retains the existing Active default. This does not introduce a physical NTRIP interlock: an authorized approver must still disable NTRIP and confirm it separately before code release.

Existing request confirmation/cancellation controls and autonomous tower notifications are preserved. These do not depend on the new-request button being visible. No source records, RTK statuses, monitor state or Slack destination are changed by an eligibility check.

Implementation: `lib/lowering-eligibility.ts`, `app/api/tower-lowering-requests/route.ts`, and `canRequestTowerLowering` in `public/app.js`. Regression coverage in `test/lowering-request.test.mjs` includes stale browser statuses, spoofed site names, unavailable membership, filtered siblings, multiple stores, and three-tower locations.
