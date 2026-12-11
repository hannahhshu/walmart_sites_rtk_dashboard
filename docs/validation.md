# Handoff validation — December 3, 2026

## Source and access
- Verified published Site version 120 deployed successfully: source commit `340b42577802c69afb812a9561d1c3580e10eb4b`.
- Exported 221 tracked source files from that exact commit. Generated `tsconfig.tsbuildinfo` was excluded. No production database, credentials, lock-code export, build output or local tool state was copied.
- The source snapshot lists byte hashes and explicit documentation corrections. One test-only correction adds missing applied migration 0017 to the RTK/IP permission test fixture. Application code and applied migrations match the published source.
- Authenticated Git SSH access works. The same GitHub repository returns HTTP 404 to an unauthenticated metadata request, consistent with its existing private visibility. Repository ownership and collaborator access were not changed.
- The main hourly schedule was enabled; the one-shot verifier and old separate cleanup schedule were disabled. Read-only monitor status reported no error and healthy integrated cleanup. This is an inspection result, not a guarantee about future runs.
- Site runtime configuration exposed only the names of the two configured Slack secrets. No Grafana/Kafka access was configured. No token values were read into this guide.

## Checks in the exported GitHub checkout
- `npm run install:ci`: fresh installation completed from the application lockfile.
- `node --test test/*.test.mjs`: 130 passed, 0 failed.
- `node node_modules/typescript/bin/tsc --noEmit`: passed.
- `npm run build`: completed successfully.
- Optional service `node --test test/*.test.mjs`: 5 passed, 0 failed.
- Root handoff and snapshot checks run before push to verify recognized secret patterns, prohibited paths, source parity and documentation links.

The initial full source test run exposed seven failures in an outdated permission-test fixture that omitted `survey_activation`; adding migration 0017 to that fixture restored all tests without modifying production code or database schema. This difference is explicitly declared in the snapshot.

## Document and limits
The native Google Doc was read back: full text matched the prepared guide, with 12 title/heading paragraphs and 46 native list items. It is in the user's ChatGPT folder and has not been shared with unnamed recipients. The repository contains the corresponding Markdown guide plus exhaustive file/document map.

This handoff did not redeploy the live Site, change its audience, transfer ownership, edit operational statuses, approve NTRIP, submit synthetic observations or send Slack test messages. No live Grafana/Kafka measurement or production Kafka host was verified. A fresh clone on the successor's device still needs her own accounts, tools and approved connections. The exact scheduling model and future successful execution were not verified by inspecting the schedule toggle.

Cleanup removed 12 tracked legacy-prototype files and 49 verified local generated deployment archives. Unique source checkouts, user documents, and unreviewed ZIP files were retained outside the clean handoff. No recursive source-directory deletion was performed.

# Snowflake API fix — December 10, 2026

- Root cause: the Snowflake query returned SQL `NULL` values for nullable ZIP/status fields. The API decoder treated those values as malformed, so the dashboard displayed “Snowflake data unavailable.”
- Updated the result parser to accept nullable `NULL` values and added privacy-safe parser-failure diagnostics (request ID and static reason only; no row contents).
- `npm run build` passed in the Sites-managed checkout. Automated tests were not run.
- Published to the existing Walmart DDS Towers Site as version 121 (deployment succeeded). The post-publish check showed zero Site errors in the previous 30 minutes. The Snowflake query itself was checked against the connector response; the dashboard route was not separately exercised end to end.
- Synced the two changed source files and updated snapshot provenance to Site version 121, commit `6ba3909f14602b75412e0d276c4996e6e09b70b5`.

# RTK health NULL handling — December 10, 2026

- Updated the health result decoder to treat a SQL `NULL` or empty station aggregate as no available station payload, so that site reports `Unavailable` rather than failing the full health response.
- `npm run build` passed in the Sites-managed checkout; automated tests were not run.
- Published to the existing Walmart DDS Towers Site as version 122; deployment succeeded.
- Updated the GitHub snapshot provenance to version 122, source commit `09c806118b9e3f473f50c61515aaeaa147e6de84`.

# Latest ZIP lookup disabled — December 10, 2026

- Removed the all-history `FCT_P2_SITE_CAPACITY` latest-ZIP lookup from the dashboard query. ZIP ID and ZIP last-seen fields remain in the response shape but are returned as `NULL`; current dock status and tower data remain queried.
- `npm run build` passed in the Sites-managed checkout; automated tests were not run.
- Published to the existing Walmart DDS Towers Site as version 123; deployment succeeded.
- Updated GitHub snapshot provenance to version 123, source commit `a1660a31017695afa172cf2b8e9f8207d3d39d32`.

# Dashboard load ordering — December 10, 2026

- The initial tower table refresh now waits only for the tower directory, saved overrides and live dock/tower Snowflake query. NTRIP requests and editor access refresh in the background; RTK health refresh starts after the table returns.
- `npm run build` passed in the Sites-managed checkout; automated tests were not run.
- Published to the existing Walmart DDS Towers Site as version 124; deployment succeeded.
- Updated GitHub snapshot provenance to version 124, source commit `d1566618441ec33294faf84f3ab6c4a50226be02`.

# Snowflake directory waiting and recovery — December 10, 2026

- Site v125 preserves loaded rows and keeps waiting after transient read timeouts. Read-only directory attempts cool down for two minutes; rate limits honor retry timing. Hidden tabs do not start recovery attempts, and the Refresh button cannot launch overlapping directory loads.
- Permission, consent, schema and binding failures remain actionable errors. No workflow writes or Slack actions are replayed. This does not extend the hosted connector timeout or retrieve the result of the original timed-out query: it retries the read after the cooldown.
- All 134 application tests, TypeScript and the production build passed. New recovery tests cover timeout-to-success, access failures, rate limits, hidden tabs and one pending read. The pre-existing permissions test fixture now applies existing migration 0017; production migrations were unchanged.
- Published source commit: `ee265fdc322920bae1b7c6305291985ce0667dd1`.

# Five-minute dashboard refresh — December 10, 2026

- Regular visible-tab directory refresh changed from one minute to five minutes. Snowflake health reads respect their next-refresh timestamp, and failed health reads wait five minutes. The hourly cloud monitor and two-minute directory timeout recovery were unchanged.
- JavaScript syntax validation, 18 relevant recovery/health/status tests, and the production build passed. Published as Site v126, source `7568138e09e331c031f8ec882d69ca953fb6de35`.

# RTK status acknowledgement — December 10, 2026

- Fixed the mismatch between PATCH returning only saved/towerId and the client requiring rtkStatus. The API now returns the actual persisted RTK status. A legacy acknowledgement triggers one read-only verification of overrides, without reloading the page or repeating the PATCH.
- All 137 application tests, TypeScript and the production build passed. Regression coverage checks all persisted status values, legacy read-back success and mismatches. No live tower statuses were changed for testing.
- Published Site v127, source `ca1e29ca00894cae7906794814427aed617eabae`.

# Station MAC addresses — December 11, 2026

- Added a tower-level Station MAC address column beside RTK local IP, initially populated from 36 exact tower IDs in the supplied RTK Computer Info sheet. No lock-code data was imported. Tower 222 is not assumed to be tower 224.
- Existing dashboard editors may edit/clear a validated MAC; viewers may read it. D1 overrides take priority over initial defaults. This is not an automatic Sheets or Peplink integration.
- All 141 application tests, TypeScript and production build passed. Fixture coverage verifies authorization, normalization, persisted acknowledgement, refresh protection and preservation of other tower fields. No live operational fields were changed for tests.
- Published Site v128, source `9b8fc235c08ee989941726c2a3e642e0f9e275e2`.
