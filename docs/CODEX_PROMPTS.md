# Prompts for maintaining the dashboard

Open this repo in Codex first. The assistant can implement most code, tests and docs; it still needs your authorized access and cannot make physical operations or permission decisions for the team. Replace bracketed details; never paste credentials.

## First session
Read AGENTS.md, docs/MANAGER_HANDOFF.md and docs/FILE_MAP.md. Explain the architecture and required access in plain language. Compare this source snapshot with the current published Site before changing anything. Do not send Slack messages or change operational data.

## UI change
Change [specific UI behavior] for [desktop/mobile]. Preserve saved fields, server authorization, operational workflow and Site audience. Use the current published source, test relevant behavior, publish to the existing Site, then sync code/docs/provenance to GitHub. Show me what changed and what was verified.

## Debug a failure
At [time], [person] clicked [action] for [tower/site], expecting [result], but saw [exact error/result]. Inspect read-only logs, current source and saved workflow markers. Explain the verified cause, fix it with a focused regression test, and preserve existing threads and state. Do not invent observations or repost uncertain Slack messages.

## Missing dock or health
Verify current source mappings for [tower]. Compare current Zerp tags, site metadata, current bay assignments and the verified station registry. Keep missing data distinct from zero and delayed Snowflake distinct from live Grafana. Do not edit Snowflake, Fleet Wrangler or source assets.

## Change notification wording
Update [request/claim/completion] wording to [exact copy]. Keep the existing destination, group IDs, original cycle thread, attribution, code secrecy, permission checks and once-only markers. Test payloads with mocks; do not send a real Slack message unless I authorize a named test channel.

## Add editor
Explain whether this person needs field editing, current RTK-resurveyor group membership, or Sites publishing access. Preserve those separate roles. Help use the existing supported Add editor flow for [approved email]. Do not grant workflow approval rights through a name mapping or old allowlist.

## Transfer ownership
Prepare a concrete transfer from Hannah to [approved successor]. Inspect Site permissions, schedule owner and connections, the owner-only MCP email check, Slack app administration, secrets and GitHub access. Preserve the Site ID, audience and D1 state. Explain any admin action I must perform; do not remove authorization as a workaround.

## Publish and back up
Use the Sites skill to publish the reviewed changes to the existing Site and verify a succeeded deployment. Then synchronize the exact published source and current docs to this private GitHub repo, update the snapshot, run handoff checks and push. Report both the Site version and GitHub commit; do not treat a GitHub push as deployment.

## Grafana activation
Read the prepared adapter and docs. Use only the Core-Infra-approved read-only server access. Configure secrets through Sites, never browser code or chat. Verify the actual production datasource/query and station mapping. Set the agreed 30–60-second visible-page refresh at activation and check errors clear readings rather than passing archive data off as live.
