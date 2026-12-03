# One Slack thread per lowering/resurvey cycle

Current operational overview: [manager guide](../../docs/MANAGER_HANDOFF.md). Some dated sections below describe superseded implementation decisions; use the manager guide and current code for roles, timers, lowering eligibility and active integrations.


NTRIP-disable requests continue to mention `@dfw-gsso-oncall` (`S0BJF5XERRN`) and the verified requester. Approval permissions and the three-hour lock-code cleanup remain unchanged. Survey reminders after the evidence-based 30-minute raised interval and their 24-hour completion follow-ups mention only `@rtk-resurveyors` (`S0CF5RJNGP5`). Joining the survey group does not grant NTRIP approval or dashboard edit access.

For requested lowering, the request parent anchors code release, observed lowering, the survey reminder and completion follow-up. Without a matching request, the bot's lowered notice becomes the parent; the later survey reminder and follow-up reply there. A subsequent lowering cycle receives a different parent rather than reusing an older conversation. Cancelled request tombstones continue to prevent reuse of deleted parents.

The existing `tower_lowering_threads` table now also stores roots created by unrequested lowered alerts, keyed by verified Slack parent timestamp and observed lowering timestamp. Exact cycle matches permit safe retries even when archived telemetry predates message delivery. Request and standalone roots share the existing channel validation; unrelated towers and cycles cannot capture each other's reminders. No monitor or follow-up state is reset.

Standalone lowered alerts use `chat.postMessage` rather than a webhook because the bot must receive and save the parent message ID. Bot delivery failure leaves the alert pending for a later monitor run instead of emitting an untracked fallback. The older lowering-request webhook fallback remains available for definitive bot-auth failures, with its existing visible warning and withheld code.

Previously posted messages are not moved or rewritten. Already queued survey follow-ups preserve their saved parent and use the new survey group when sent. An older cycle with no saved lowering root retains a standalone survey reminder as its follow-up parent. New cycles capture their roots automatically.

Regression checks in `test/lowering-request.test.mjs` cover requested/unrequested cycles, delayed observation delivery, duplicate checks, separate later cycles, cancellation, retries, group separation and 24-hour follow-up routing. Operational checks must use genuine source observations; never fabricate a lowering to test production notifications.

## November 5 group update

New lowering requests now mention @rtk-resurveyors to disable NTRIP, as do survey reminders. This supersedes earlier references to @dfw-gsso-oncall. This changes the notification recipient only: the explicit NTRIP approval allowlist is unchanged.

## November 10: silent lowering and stable survey threads

Automatic lowered-position notices are disabled. Lowering observations still update monitor state and bind the latest valid request to its cycle without posting to Slack. Requested survey reminders, volunteer notices and 24-hour follow-ups stay in the original request/code thread. Unrequested lowering stays silent; its survey reminder starts a thread when due. Existing standalone-alert roots can resolve back to a preceding request only if it has no earlier survey cycle; cancellation tombstones and channel boundaries remain enforced. Already-posted historical messages are not moved or deleted.

At that version the query used all-docks ASOF aggregation. On November 23 the owner requested the monitor match the dashboard's newest-available dock position instead. Both now use the newest non-null reading; equal timestamps choose the ascending dock ID, and conflicting readings for one dock at an identical timestamp prefer Lowered. Observed Lowered followed by observed Raised and 30 minutes of raised evidence are still required. A request alone never starts a timer. See `dock-position-data.md` for the current rule. No source records or saved monitor state were reset.
