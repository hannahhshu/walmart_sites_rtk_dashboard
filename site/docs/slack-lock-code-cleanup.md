# RTK lock code replies and cleanup

See the current [architecture](../../docs/architecture.md) and [runbook](../../docs/runbook.md).

Production requests no longer carry a test label. A request posts the GSSO/requester mentions and holds its code. Slack URL buttons open a signed-in dashboard page. An authorized NTRIP approver must explicitly confirm before code release. The requester or a dashboard editor may cancel before release starts; cancellation deletes the stored parent and blocks stale approval.

After approval, the code is read server-side from the tower override and posted as plain text in the original thread. The browser request response and durable cleanup queue contain no code value. Duplicate approvals do not repost it.

The separate hourly cleanup task deletes only saved code-reply IDs after three hours, normally within 3–4 hours. Failures can delay deletion. A healthy check within 90 minutes is required before release. Unknown deliveries are not automatically reposted. Read get_lock_code_cleanup_status for health without deleting messages.

Requester matching verifies the authenticated email and returned Slack identity. Automatic lookup was verified healthy after approval and reinstall on November 4, 2026; the verified fallback map remains available. Do not assume saved app-scope configuration is installed.

@rtk-resurveyors receives survey reminders and one completion follow-up due 24 hours later, in the same lowering/resurvey cycle thread. NTRIP requests retain @dfw-gsso-oncall. Replies are not read, surveys are not automatically assigned or closed, and no incident.io integration is enabled.

## Version 72 recipient update

New NTRIP lowering requests now tag @rtk-resurveyors, superseding the earlier @dfw-gsso-oncall mention. Survey reminders use the same group. Group membership grants no dashboard permissions; the existing NTRIP approval allowlist is unchanged.

## Survey volunteering (v75)

New reminders include a Slack-to-dashboard claim button. One signed-in volunteer is saved per cycle and mentioned in its thread. MX shift leads still create/assign the Zerp work order. The 24-hour follow-up always tags @rtk-resurveyors, even when a volunteer is saved. Existing queues and timing remain intact. See [survey claiming](survey-claims.md).
