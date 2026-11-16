# Handoff validation

Validated on November 6, 2026 against published Site version 81, source commit `2fb7d28b0232229baf364acbcda3da61de5fb128`.

- Exported 185 tracked source files into `site/`; omitted generated `tsconfig.tsbuildinfo`. No Site repository history, credentials, installed packages, live D1 data, or local tool state were copied.
- Application files match the captured published source. The two copied operational guides were corrected to remove obsolete test-label/Jared instructions and describe current approval/cancellation behavior. The snapshot records those documentation exceptions.
- All 63 application tests pass for the captured application source.
- TypeScript checking passes with incremental output disabled.
- The exported application builds successfully from `site/`.
- The handoff checker found no recognized credential patterns, populated JSON lock-code fields, or broken local documentation links.
- Checks used the existing validated dependency installation through an ignored local junction. A new clean dependency install was not rerun.
- No live Slack requests, approvals, cancellations, Snowflake writes, database changes, or Site deployments were performed for this handoff.

Run `node scripts/check-handoff.mjs` for credential/path/link checks on future changes. Add `--verify-snapshot` to compare against this captured publication; after an authorized feature changes, update source provenance when reconciling the resulting published version.

## Version 69 verification

All 63 source tests, TypeScript checking, the supported production build, and whitespace checks passed. Site v69 was published successfully. A complete genuine Snowflake result was submitted through cloud MCP at 2026-11-05T22:28:26.378Z: 19 observed towers, no new notices due, and no monitor error. Two queued survey follow-ups remain saved. No fake Slack test messages were sent. The health read also retains one older stale saved tower; no position was invented for it.

## Version 70 verification

JavaScript syntax, whitespace checks, and the supported production build passed. Browser preview verified the guide in light and dark themes, scrolling content, Escape and Got it dismissal, and restored button focus. The local preview does not have production Snowflake data; no data or workflow actions were exercised. Backend code and permissions are unchanged.

## Version 72 verification

All 38 lowering-request and notification tests passed, including request group mentions, requester mentions, confirmation authorization, cancellation, and code cleanup. TypeScript, JavaScript syntax, whitespace checks, and the supported build passed. Browser preview confirmed expanded content, the Slack-only resource link, red Warning callout, and bold disabled-button label. No live test Slack messages or permission changes were made.

## Version 75 verification (November 6)

The full suite passed before the final stable-identity refinement; all affected 49 request/claim tests passed after that refinement and the explicit migration-preservation test. There are 74 source tests. TypeScript, JavaScript syntax, whitespace checks, and the supported build passed with clean dependencies. A synthetic local browser preview verified link loading, explicit confirmation, saved volunteer display, and claim-button removal. No real Slack test claim, approval, cancellation, or Snowflake change was made. Post-publication monitor health had no error and automatic requester matching remained healthy.

## Version 76 verification

All 52 affected tests passed, including fixed test-channel routing, test/operational queue separation, owner-only fixture creation, duplicate-creation protection, and claim/preview threading. TypeScript, JavaScript syntax, whitespace checks, and the supported production build passed. A live test parent was requested in the user-authorized test channel; inspect its thread for the manual claim result.

The owner browser form passed its focused test: GET is read-only, a same-origin form submit creates one test, repeated submission cannot duplicate it, and other users are denied. TypeScript and production build passed.

The iframe-link regression passed with parent/local precedence and blocked cross-origin access. JavaScript syntax and production build passed. Live test message posting was verified through Slack readback; final claim verification is recorded in the chat.

Version 79: all 54 affected tests, TypeScript, whitespace checks, and the supported production build passed. The claimed-survey regression confirms group-only follow-up mentions while preserving its volunteer and thread. No live test or operational Slack messages were sent for this change.

Version 80: all 82 source tests passed, including dynamic membership gains/removals, former approver/editor denial, strict active-human identity, wrong workspace, missing scopes, and malformed group responses. TypeScript, JavaScript syntax, whitespace checks, and production build passed. Live membership verification is read-only; no real NTRIP approval or code release was used for testing.

At the v80 live permission check, /api/ntrip-confirmations returned canConfirm=false and accessError="Slack membership lookup: missing_scope." The code is published, but usergroups:read must be approved/installed on RTK Survery before group-based confirmation can be used. Code release remains blocked; do not restore the old allowlist as a workaround.

Version 81: all 84 tests passed, including group-derived editing, editor-management denial, revocation, strict identity, group-only claiming, stale-link rejection, and existing code-release/cleanup controls. TypeScript, JavaScript syntax, whitespace checks, and the supported production build passed. No real approvals/code releases were made. Slack group-read approval was submitted and is pending installation.

## Slack group-read activation completed (November 6, 2026)

Zipline approved usergroups:read, and the user authorized the final Allow step accepting the app privacy agreement/terms. RTK Survery was reinstalled with #walmart-rtk-survey-alerts selected. The live read-only NTRIP endpoint returned canConfirm=true and accessError=null. The live saved test-survey endpoint returned isResurveyor=true and accessError=null; its existing claim remained unchanged. These checks confirm that the installed bot, not only the configured scope list, can now verify membership. Earlier missing_scope/pending-install notes are historical and resolved.

The v81 rules are active: current @rtk-resurveyors members receive dashboard editing and are the only people authorized for NTRIP confirmation and survey claiming. Original/individual editor grants and access-manager rights stay separate. Both read-only runtime health checks had no errors; cleanup was healthy and automatic requester matching remained available. No real NTRIP approval, lock-code release, survey claim, or new Slack message was made for activation verification.

## Version 82 verification (November 10, 2026)

All 60 request-workflow tests passed, including confirmed-parent action removal, update-failure recovery without duplicate code or expiry reset, and unchanged pending controls for withheld/uncertain delivery. TypeScript noEmit and the supported production build passed. No live NTRIP approvals, code releases or operational Slack tests were performed.

## Version 83 verification (November 10, 2026)

All 88 source tests passed; the 62 affected request/notification tests passed after final volunteer-link routing. TypeScript, whitespace checks and supported build passed. Read-only Snowflake query 01c8540a-070e-92d7-0296-8301157efb73 returned 40 combined observations and one Kaufman 100 lowering followed by raising. Raw dock check 01c85409-070e-82d8-0296-8301157e9ce7 confirmed opposing staggered readings. No observations were submitted, live approvals made, codes released, monitor state reset or historical messages deleted for verification.

## Version 84 verification (November 10, 2026)

All 92 tests passed, including viewer-safe workflow projection, state transitions, secret exclusion, cancellation/uncertainty, synthetic survey exclusion, escaped rendering and verified confirmer identity retained across retries. TypeScript, JavaScript syntax, whitespace checks and supported build passed. A synthetic read-only UI preview was checked in light/dark themes, including needs-resurvey and volunteer states. No live Slack posts, real approvals, code releases, survey claims or D1 state changes were made for QA.

## Version 85 verification (November 12, 2026)

All 68 affected request-workflow tests passed, including distinct requester/confirmer identities, safe name fallback, plain-text code handling, requested cleanup wording, thread targeting and replay suppression. TypeScript, whitespace checks and supported build passed. No live approvals, code releases, test Slack posts or saved monitor-state changes were used for verification.

## Version 86 verification (November 12, 2026)

All 68 affected request/claim tests passed, including verified Dallas MX leads group mention, named survey assignee, same-thread delivery and unchanged group-only completion follow-up. TypeScript, whitespace checks, supported build and handoff snapshot checks passed. No live survey claims, Slack test posts, code releases or monitor-state mutations were used for verification. Mark Truty was added to the existing Slack group and its seven-member count was confirmed.


## Version 87 verification (November 13, 2026)

All 102 tests, TypeScript, JavaScript syntax, whitespace checks and the supported production build passed. New tests cover the full 24-hour interval after claiming, no countdown before a claim, legacy early-deadline protection, unchanged deadlines on retry, strict group membership and trusted identity, same-thread closure by a different group member, concurrent closure and delivery failures. Synthetic browser checks verified the member confirmation dialog, hidden viewer actions and completed-cycle display. No real survey was claimed or closed, no real RTK status was changed, and no live Slack test post or observation submission was used.


## Version 88 verification (November 16, 2026)

All 102 source tests passed, then all 76 affected request/workflow tests passed with additional assertions for the green-check completion label and absent table workflow cards. TypeScript, JavaScript syntax, whitespace checks and the supported build passed. The header link and Slack logo were verified in a local static browser preview. No real request or survey was changed and no live Slack message was sent during validation.


## Version 89 verification (November 16, 2026)

All 108 source tests, TypeScript, JavaScript syntax, whitespace checks and the supported production build passed. The health SQL executed read-only in Snowflake and returned 22 Walmart metadata groups with station identity, packet counts, explicit legacy health and timestamps. NOC cloud source was inspected at d7a2bbf5ae4fa472d65b588387be07f7953afa15 to confirm its 1 message/second minute-bucket rule and two-minute backoff. Synthetic browser preview verified all four health states. New tests cover stale/future/missing readings, duplicate/missing mapping, legacy identity, invalid results, packet threshold, escaping and unchanged lowering checks. No operational Slack messages, station configuration changes or real approvals were used.


## Version 90 verification (November 16, 2026)

All 108 tests, TypeScript, JavaScript syntax, whitespace checks and the supported build passed. Updated health tests verify that observations older than 30 minutes retain Healthy/Unhealthy while invalid/future/missing evidence remains Unavailable. No source observations, operational workflow state, lowering rules or Slack messages were changed.


## Version 91 verification (November 16, 2026)

All six health tests, TypeScript, JavaScript syntax, whitespace checks and the supported build passed. The rendering regression verifies that the cell’s only text is Healthy or Unhealthy for usable evidence, with Unavailable for missing data. No live requests, station changes or Slack posts were made.
