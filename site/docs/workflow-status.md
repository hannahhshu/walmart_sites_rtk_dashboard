# Visible workflow status and action attribution

The request area shows a read-only Latest workflow summary for each tower: pending NTRIP confirmation, code release, observed maintenance, raised/awaiting resurvey, needs resurvey, or survey claimed. It shows confirmation attribution and the recorded volunteer, Dallas-time update labels, and a link to the original workflow thread. Current RTK Resurveyors can follow the survey claim link; the server still rechecks membership and requires explicit confirmation.

The summary is derived from explicit non-secret columns in approvals/follow-ups and saved monitor observations, through the signed-in NTRIP GET response. It never selects or returns lock codes. Synthetic test surveys are excluded. A newer request supersedes the prior survey summary. Uncertain/cancelling/withheld states are labeled explicitly; stale position evidence is not presented as current maintenance. Reading status performs no Slack writes or approvals. Polling remains 30 seconds while the page is visible, with immediate refresh after actions.

Successful NTRIP code-release replies now include a separate mrkdwn section mentioning the strictly verified confirmer; the code remains in its plain-text section. This uses the existing tracked code reply rather than posting a second message that could duplicate on retry. The entire code reply follows the existing three-hour/hourly cleanup policy. The persistent original request also identifies its saved confirmer, removes completed actions, and retains the requester mention. A later actor retry cannot replace the saved original confirmer or resend the code. Existing historical code replies are not edited.

Survey claiming sends the verified volunteer mention into the same thread. The dashboard makes that recorded ownership visible. Claiming is volunteering, not proof that survey work has started or completed; MX shift leads still create/assign Zerp work orders. Current resurveyor members can explicitly complete a cycle using its Complete survey link. Completed cycles show “Survey completed / closed,” the closer and completion time, plus the reminder to set RTK Status to Active manually. Lowered-position Slack notices stay disabled. Requests, saved monitor state, code cleanup and existing permissions are preserved. See [survey-completion.md](survey-completion.md) for completion and the claim-based 24-hour timer.

## Code-reply wording update

New code replies begin with a verified requester mention (escaped saved name if no match), then the plain-text tower/site code, the sentence “This lock-code message will be removed in 3–4 hours”, and the verified confirmer mention. This is a wording change; expiry remains due after three hours and handled by the next successful hourly cleanup. Failures can still delay actual deletion. No extra message is posted or replayed.

## Simplified dashboard

The table no longer renders Latest workflow cards. Pending lowering requests retain their confirmation, cancellation and Slack links. Linked Slack approval and survey pages remain available, and backend workflow tracking is preserved. The header includes a Slack logo and Join Slack channel link beside How to use.
