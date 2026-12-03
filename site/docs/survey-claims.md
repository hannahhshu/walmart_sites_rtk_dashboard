# Survey volunteering

Current operational overview: [manager guide](../../docs/MANAGER_HANDOFF.md). Some dated sections below describe superseded implementation decisions; use the manager guide and current code for roles, timers, lowering eligibility and active integrations.


New raised-survey reminders include an “I’ll do this survey” Slack URL button. It opens the signed-in dashboard at an exact survey-cycle ID. Opening the link and GET requests are read-only. The visitor explicitly confirms with a same-origin POST before anything is saved or posted.

The server derives the actor’s stable Sites user ID from getChatGPTUser and resolves the authenticated work email to a verified Slack user through the existing directory lookup/fallback. No client-supplied person, Slack ID, tower, or channel is accepted. Only signed-in current @rtk-resurveyors members with a strictly verified Slack identity can volunteer. Group membership also grants dashboard editing and NTRIP confirmation; the claim itself grants no extra permissions.

Migration 0013 adds nullable claim fields to tower_survey_followups. A conditional UPDATE reserves each cycle for exactly one user. Claims belong to a cycle, not permanently to a tower. A later cycle can have another volunteer. The first successful reservation sets claimed_at and due_at = claimed_at + 24 hours atomically. Retrying a saved claim does not restart the timer.

After reservation the bot replies in the same stored thread with the volunteer’s @mention and asks MX shift leads to create and assign the Zerp work order and share its link. It reminds the volunteer to set RTK Status to “Surveying in progress” when starting work. The bot updates its survey reminder to show the volunteer and removes its claim action. The completion follow-up mentions only @rtk-resurveyors and is due 24 hours after the claim, posted by the next successful hourly monitor check. Unclaimed cycles do not start this countdown. A due-time guard protects existing pending claimed cycles from the old reminder-based due_at; already-sent messages are not replayed.

This records a volunteer, not a Zerp assignment. It does not create work orders, change RTK status, certify a survey, or close work automatically. There is no self-service release/reassignment. Plain Slack replies are not parsed. The explicit completion action is described in [survey-completion.md](survey-completion.md).

## Delivery and retries

The durable reservation is saved before contacting Slack. Repeated confirmations cannot claim twice. A definitive Slack access rejection allows only that same user to retry the notification. An uncertain post remains reserved and is not automatically reposted: inspect the thread before any authorized recovery. A failed chat.update leaves the claim and successful thread notice intact; retrying the same user’s confirmation retries only the idempotent reminder update. Other claimants are always blocked.

Only the active Slack channel’s surveys can be claimed. This prevents old channel links from posting a new-channel reply to an unrelated timestamp. Normal delivery remains #walmart-rtk-survey-alerts (C0C4DH5MTHB). Historical channels remain available to the existing cleanup and cancellation behavior.

## Existing reminders

Buttons appear on newly posted survey reminders. Old Slack reminders are not rewritten or reposted at deployment. Their saved cycles can still be opened using the exact surveyClaim query value if required, and their existing queues stay intact. Do not create a fake lowered/raised observation to obtain a new button.

## Files and verification

- lib/slack-lock-codes.ts: Slack button, claim reservation, notification/update, and follow-up recipient.
- app/api/survey-claims/route.ts: authenticated read/confirm routes.
- public/app.js: linked cycle panel and explicit confirmation dialog.
- db/schema.ts and drizzle/0013_brainy_silvermane.sql: additive persisted claim fields.
- test/lowering-request.test.mjs: concurrency, identity, read-only GET, notification failure, thread and cycle behavior.

The prior source checkout contains unrelated unpublished native Slack interaction work. This feature was implemented from published v74 in a separate checkout and does not enable that work. Claim buttons intentionally open the dashboard.

## Isolated channel test

The owner-only POST /api/survey-claims/test can create a synthetic survey in #rtk-bot-test (C0CF79RJJCD), using a UUID requestId and action create. The fixed test prefix test-survey distinguishes fixtures from genuine cycles. A caller cannot supply a tower or channel. Placeholder IDs are persisted before posting; uncertain creation must be inspected and is never blindly repeated. Test messages say THIS IS A TEST and do not mention the resurveyor group or request real work.

Test claim links use the normal authenticated claim confirmation. A test row may target only the fixed test channel; real rows continue to require the active production channel. Production monitor queues/counts explicitly exclude test IDs. The owner can use action followup to post one immediate labeled 24-hour-message preview in that same test thread after a claim. This does not change the real timer or create observations, NTRIP approvals, lock-code jobs, or work orders.

The claim GET hides its button for nonmembers or unverifiable membership; POST and the claim function recheck current membership and the exact verified Slack identity. Separate baseline/individual editing rights do not bypass the membership requirement for either NTRIP confirmation or survey claiming.

## Dallas MX leads work-order request

Production volunteer notices and the updated survey reminder mention @dallas-mx-leads (S0CH9607S1L) and explicitly ask them to create a Zerp work order, assign it to the verified survey volunteer, and share its link in the same thread. This does not create work orders or grant workflow permissions to the MX group. Synthetic survey notices do not ping the MX group or request real work. The 24-hour follow-up remains RTK Resurveyors only.
