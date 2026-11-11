# One Slack thread per lowering/resurvey cycle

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

The monitor query carries each assigned dock state forward to each event time using an ASOF join, with a 90-minute per-dock freshness limit. Any known Lowered dock keeps the tower Lowered; Raised requires fresh known states from all assigned docks. This avoids interleaving staggered opposing dock samples as separate tower cycles. Kaufman verification query 01c8540a-070e-92d7-0296-8301157efb73 returned one continuous lowering followed by raising, rather than the false repeated cycles from the old query. No source records or saved monitor state were reset.
