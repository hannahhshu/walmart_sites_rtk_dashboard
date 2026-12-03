# Temporary Slack test routing

Current operational overview: [manager guide](../../docs/MANAGER_HANDOFF.md). Some dated sections below describe superseded implementation decisions; use the manager guide and current code for roles, timers, lowering eligibility and active integrations.


## Normal delivery restored

On November 5, at Hannah's request, the active CHANNEL was restored to the original private #walmart-rtk-survey-alerts (`C0C4DH5MTHB`) while Cloudflare access is pending. The test channel `C0CF79RJJCD` remains available with Hannah, Pavani and RTK Survery. The native interaction draft is preserved in the separate local `.sites-auto-refresh` checkout; it has not been enabled or included in this restoration. Resume from the current published source and reconcile that draft once Workers/Queues access is approved. Switch back to test routing before native-interaction testing.

Both channel IDs remain allowed for historical cancellation and expired-code cleanup. Queued follow-ups and new alerts use the active original channel; old test-channel requests must be recreated in the active channel before code release. Migration 0012 remains applied. The earlier notes below describe test routing before this restoration.

All new Slack posts are routed to private #rtk-bot-test (C0CF79RJJCD), with Hannah, Pavani and RTK Survery. The original channel is C0C4DH5MTHB. This routes real operational notifications into the test channel; it does not turn live requests into fixtures or enable native Slack approvals.

The active destination is CHANNEL in lib/slack-lock-codes.ts. To restore normal delivery, change that value to C0C4DH5MTHB and publish the existing Site. Keep both channels in KNOWN_CHANNELS so old code replies can still be deleted and old requests can be cancelled in their stored channel. The original-channel webhook fallback is disabled while the active destination differs from the original.

Old-channel requests cannot release a code during a channel switch; create a request in the current channel instead. Lowering and survey notifications start a new conversation in the active channel when the saved parent belongs to the other channel. Due follow-ups likewise become standalone posts in the active channel. Existing message IDs and cancellation records remain intact; already-sent notifications are not replayed when switching back.

Migration 0012 adds the original channel as the default channel for historical survey follow-ups. Newly queued follow-ups record their actual channel. Cleanup continues to delete expired replies from their stored channel, including the original channel, without posting there.

Messages retain the existing RTK Resurveyors/requester mentions. Normal hourly monitoring and cleanup remain enabled. No live requests or confirmations were sent to test the change. This routing change does not implement the interactive Slack receiver; current confirmation buttons still open the dashboard.
