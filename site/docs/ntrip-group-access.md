# NTRIP approval through RTK Resurveyors

Current operational overview: [manager guide](../../docs/MANAGER_HANDOFF.md). Some dated sections below describe superseded implementation decisions; use the manager guide and current code for roles, timers, lowering eligibility and active integrations.


The NTRIP approver source is the live Slack group @rtk-resurveyors, ID S0CF5RJNGP5 in workspace T1NMQSRKN. It replaces the previous five-email snapshot; there are no owner, editor, or former-approver bypasses.

For each access check, the server resolves the Sites-authenticated email using the strict Slack directory lookup (not the requester display-name fallback), verifies an active human in the expected workspace, verifies the bot workspace, and reads usergroups.users.list for the fixed group. There is no saved positive membership cache. Current membership grants NTRIP confirmation and dashboard editing access to the people in the group. It does not grant access-management rights. The bot receives only the read permission needed to verify membership.

The signed-in dashboard GET returns canConfirm plus a sanitized accessError when verification is unavailable. A valid same-origin POST checks membership before accepting confirmation, and the code-release function rechecks it before claiming release. A stale button cannot bypass removal from the group. GET, Slack links and directory lookups never release codes. Code cleanup health, cancellation checks, atomic release and audit remain intact.

Slack must grant the installed RTK Survery bot usergroups:read, plus its existing users:read and users:read.email scopes for strict identity matching. Missing scope, wrong workspace, invalid group data, failed identity lookup or network errors all block code release. The old local allowlist is never used as a fallback. Membership maintenance now happens in Slack; rotating members does not require a source edit.

This does not enable native Slack approval handling. The Slack request button still opens the dashboard for explicit confirmation. The separate native Slack interaction draft remains untouched.

Tests cover members without individual editor grants, group-based field editing, immediate removal, former approvers and editors denied outside the group, lookup failures, wrong workspace, invalid responses, and the existing request/lock-code workflow. Verify live group access with the read-only /api/ntrip-confirmations route; never confirm a real request merely to test permissions.

Slack reference: https://docs.slack.dev/reference/methods/usergroups.users.list/

## Dashboard editing

lib/dashboard-editors.ts retains existing baseline/individual grants and additionally accepts current RTK Resurveyors. No permanent individual grant is written for group membership. Removal revokes group-only editing and NTRIP confirmation; independent editor grants remain valid for editing. Only original access managers can add individual editors. Add editor explains the separate group-derived access.

The usergroups:read request was submitted to Zipline Slack admins. Group-based access remains unavailable until approval and reinstall complete; current baseline/individual editors keep their existing editing rights.

Both workflow buttons are group-only: Confirm NTRIP disabled and I’ll do this survey. Both server-side paths verify current membership before accepting the action, regardless of other editor rights or stale/copied links.

## Confirmed Slack request controls

After successful NTRIP confirmation and saved lock-code delivery, the bot updates the exact original request with a confirmed status and removes both Confirm NTRIP disabled and Cancel request. It retains the tower, location and requester mention; thread replies, cleanup expiry and monitor state remain intact. Uncertain/withheld code release does not mark the Slack parent complete. A failed parent update returns a warning while preserving sent state; an authorized repeat confirmation retries only the idempotent parent update, never the code release. Existing sent requests are updated when an authorized confirmation is retried; publication alone does not bulk-edit historical messages.
