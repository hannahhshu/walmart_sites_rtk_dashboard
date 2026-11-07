# NTRIP approval through RTK Resurveyors

The NTRIP approver source is the live Slack group @rtk-resurveyors, ID S0CF5RJNGP5 in workspace T1NMQSRKN. It replaces the previous five-email snapshot; there are no owner, editor, or former-approver bypasses.

For each access check, the server resolves the Sites-authenticated email using the strict Slack directory lookup (not the requester display-name fallback), verifies an active human in the expected workspace, verifies the bot workspace, and reads usergroups.users.list for the fixed group. There is no saved positive membership cache. Current membership grants NTRIP confirmation only, not dashboard editing or access management.

The signed-in dashboard GET returns canConfirm plus a sanitized accessError when verification is unavailable. A valid same-origin POST checks membership before accepting confirmation, and the code-release function rechecks it before claiming release. A stale button cannot bypass removal from the group. GET, Slack links and directory lookups never release codes. Code cleanup health, cancellation checks, atomic release and audit remain intact.

Slack must grant the installed RTK Survery bot usergroups:read, plus its existing users:read and users:read.email scopes for strict identity matching. Missing scope, wrong workspace, invalid group data, failed identity lookup or network errors all block code release. The old local allowlist is never used as a fallback. Membership maintenance now happens in Slack; rotating members does not require a source edit.

This does not enable native Slack approval handling. The Slack request button still opens the dashboard for explicit confirmation. The separate native Slack interaction draft remains untouched.

Tests cover noneditor members, immediate removal, former approvers and editors denied outside the group, lookup failures, wrong workspace, invalid responses, and the existing request/lock-code workflow. Verify live group access with the read-only /api/ntrip-confirmations route; never confirm a real request merely to test permissions.

Slack reference: https://docs.slack.dev/reference/methods/usergroups.users.list/
