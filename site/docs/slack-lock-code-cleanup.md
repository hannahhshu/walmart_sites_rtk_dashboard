# RTK lock-code thread replies

Current operational overview: [manager guide](../../docs/MANAGER_HANDOFF.md). Some dated sections below describe superseded implementation decisions; use the manager guide and current code for roles, timers, lowering eligibility and active integrations.


The lowering button uses the RTK Survery bot token to post in the existing private channel C0C4DH5MTHB. The request and reply retain THIS IS A TEST. A signed-in viewer can request lowering; the code is read server-side from that tower's existing override. The API never returns the code to the browser.

Survey reminders and their 24-hour follow-ups mention @rtk-resurveyors (S0CF5RJNGP5). NTRIP-disable requests still mention @dfw-gsso-oncall (S0BJF5XERRN). Lowering requests resolve the platform-authenticated email through Slack users.lookupByEmail, requiring users:read.email plus Slack's required supporting users:read scope on the installed bot token. The returned email, workspace, active status, and user ID are verified before mentioning anyone. No client-supplied handle is accepted. A verified mapping of 17 channel members plus Nestor Arteaga is retained only as a fallback during Slack directory failures. If no verified account can be found, the request still sends with its signed-in name and an explicit no-ping warning. Lock-code replies remain plain text. get_tower_alert_status includes a read-only requesterMentions diagnostic that checks automatic lookup without posting anything.

On 2026-11-02 Hannah approved both lookup scopes. They were saved in RTK Survery's app configuration, but Slack replaced Reinstall with Request to Workspace Install. Two approval submissions returned "Your request couldn’t be sent. Try again." A Zipline Slack administrator must approve/install the updated app permissions. Do not assume the existing stored bot token has the scopes until requesterMentions.automaticLookup is true. Verified fallback mentions, including Nestor, remain available meanwhile.

An hourly cloud task calls cleanup_expired_tower_lock_codes as the Site owner. This calls Slack directly and does not depend on Snowflake or the tower-position monitor. It deletes only stored code-reply message IDs after their three-hour lifetime; request parents remain. A healthy run must complete within the last 90 minutes before a new code can be posted. A failed cleanup check withholds new codes until a healthy run succeeds.

Hannah accepted the hourly fallback: normal deletion is 3–4 hours after posting, and failed or blocked runs can delay it. There is no claim of an exact three-hour timer.

The D1 queue stores only message references, times, leases and bounded errors. It does not store lock codes. Failed deletions remain pending. Unknown delivery outcomes are not retried automatically; inspect the parent Slack thread and reconcile any queue row missing a code-message ID before re-enabling code release. Do not delete the request parent or change tower monitor state.

Read get_lock_code_cleanup_status for health without sending or deleting messages. Cleanup responses and failure reports must never include lock codes, bot tokens, full Slack responses, or secret message bodies.

Survey reminders now reply to the matching completed lowering request thread. The existing tower monitor also sends one completion follow-up in that thread on its first successful run at least 24 hours after the reminder was posted. It asks Hannah to confirm by replying; it does not read replies or automatically approve a survey. Follow-ups have a separate durable queue and are not deleted with lock codes. A reminder without a matching request remains standalone, with its follow-up underneath it. Existing reminders from before this change are not backfilled. Failed or blocked monitor runs can delay follow-ups.

## November 5 group update

New lowering requests now mention @rtk-resurveyors to disable NTRIP, as do survey reminders. This supersedes earlier references to @dfw-gsso-oncall. This changes the notification recipient only: the explicit NTRIP approval allowlist is unchanged.

The lock-code reply now contains only the requester mention, `Lock code: [value]`, and the requested wording “This message will be deleted in 3 hours.” No site, tower or confirmer details are included in that reply; the parent retains the confirmation audit. Actual cleanup remains the hourly fallback described above and can occur later than three hours.

The code and deletion notice use separate Slack section blocks so Slack cannot collapse their visual separation into a single line. They remain part of one ephemeral reply and are deleted together; plain-text code formatting is preserved.

## November 23 workflow recovery

The separate cleanup task was disabled and its heartbeat had become stale, withholding code release for pending confirmed requests including tower 218. Successful native cleanup restored the heartbeat without releasing any code. The existing enabled hourly tower monitor now also performs queued expired-code cleanup inside submit_tower_observations, after validating the supplied source payload. Cleanup failure is reported in lockCodeCleanup and leaves the safety gate closed, while observation persistence and survey monitoring continue. No new schedule is created and the disabled task is not silently reconfigured. Normal source/submission failures can still delay this fallback; monitor the returned cleanup health.

Pending confirmations now retain a visible confirmation-recorded/code-not-sent warning. An authorized resurveyor must retry the same confirmation once delivery is restored; recovery never auto-releases codes or creates replacement requests. Existing surveys, claims, completion records, threads, access checks and timers are preserved.
