# Walmart RTK Site application

The application snapshot is from published Site v120 on December 3, 2026. Start at [the manager handoff](../docs/MANAGER_HANDOFF.md) and [development setup](../docs/DEV_SETUP.md). Files and technical notes are explained in [the file map](../docs/FILE_MAP.md).

From this directory: `npm run install:ci`, `npm run dev`, `node --test test/*.test.mjs`, `npx tsc --noEmit`, `npm run build`. Local production-style preview is `npm start`; it is not a deploy command. Node >=22.13 is required. The portable dev server normally uses port 5173 with a local synthetic sign-in route; production app consent, group membership, D1 state and secrets do not come with a clone.

The Worker entrypoint and Sites Vite integration under build/ are required source. Keep all applied migrations and their metadata. Do not add .env files, actual Slack tokens/webhooks, lock-code exports, node_modules, runtime state or build output to Git.

For a live change, Codex must use the installed Sites skill against the current source of the existing project in .openai/hosting.json. This GitHub checkout is not the Sites source remote. Copy the published result back to GitHub after verification.
