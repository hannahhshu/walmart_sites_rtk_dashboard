# Local development and publication

## Prerequisites
Git, Node.js >=22.13, npm, Codex, access to this private repository and the existing Sites project. Connected Snowflake access, Slack app administration, Site administration and runtime secrets are separate permissions. Do not copy `.env`, production lock codes or database dumps from Hannah's computer.

## Clone and preview
```sh
git clone git@github.com:hannahhshu/walmart_sites_rtk_dashboard.git
cd walmart_sites_rtk_dashboard/site
npm run install:ci
npm run dev
```
Portable preview normally starts on http://localhost:5173. For another port use `npm run dev -- --port 5174`. The local mock sign-in route is `/signin-with-chatgpt?return_to=/`; its synthetic identity is not a production editor. Missing production data/auth in a preview is not proof that the live Site is down. Use synthetic fixtures or the supported Sites connector preview; never bypass server checks to simulate a privileged person.

## Checks
From `site/`:
```sh
node --test test/*.test.mjs
npx tsc --noEmit
npm run build
npm start -- --port 8787
```
The last command is optional built-Worker local preview using Wrangler, not deployment. The root handoff check is `node scripts/check-handoff.mjs`; `--verify-snapshot` additionally checks source hashes. Optional Kafka tests: from `site/services/rtk-rate-consumer`, run `node --test test/*.test.mjs`. Its backend needs its own dependencies and approved configuration before actual startup.

## Supported live change
Ask Codex to read the installed Sites skill. Select the existing Site using `site/.openai/hosting.json`, read its current publication/audience and open its current source in a Sites-managed checkout. Apply reviewed changes there, run relevant tests/builds, package and push the exact source, save the version, publish and inspect terminal deployment status. Helper paths depend on the installed Sites plugin; let Codex discover them. Do not hardcode Hannah's Windows paths.

The GitHub repo and Sites source repo are different remotes. Never point the Sites source helper at this handoff clone. After deployment, sync the resulting source back here and update `docs/site-source-snapshot.json`. New tests/docs may be recorded as declared handoff corrections; application-code differences must not be hidden as documentation.

## Backend operation
The production Worker is hosted by Sites; no local process is needed for serving it. The hourly cloud task is managed separately in the product, not by `npm start`. For job failures follow [runbook](runbook.md). Approved external credentials belong in native Site secrets accessed by `env.SECRET_<KEY>.get()`. Keep `.openai/hosting.json` identity and declarations, not token values. A new clone does not recreate the production D1 or enabled schedules.
