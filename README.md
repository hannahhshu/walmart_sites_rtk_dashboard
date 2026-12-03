# Walmart RTK DDS Dashboard

Private source and maintenance handoff for the [published dashboard](https://walmart-dds-towers.zipline.chatgpt.site/).

[Open the manager Google Doc](https://docs.google.com/document/d/1L2kf74J39KCRqJ1lTt77tvLIGVKSKgZVAK0REky4v_E/edit). A matching Markdown guide is kept in this repository.

Start with [the manager guide](docs/MANAGER_HANDOFF.md), [local setup](docs/DEV_SETUP.md), and [Codex prompts](docs/CODEX_PROMPTS.md). The application is in **site/**. The old root-level prototype has been removed; applied migrations and current tests are retained.

## Quick start

```sh
cd site
npm run install:ci
npm run dev
```

Requires Node >=22.13 and Git. Local preview does not inherit production secrets, database data or connected-app consent. See the setup guide before using real integrations.

## Maintenance references

- [Architecture](docs/architecture.md): what runs where.
- [Runbook](docs/runbook.md): diagnose and recover without resetting state.
- [File and document map](docs/FILE_MAP.md): every source file and technical document.
- [Source snapshot](docs/site-source-snapshot.json): published v120 provenance and file hashes.
- [Validation](docs/validation.md) and [cleanup record](docs/cleanup-manifest.json).

**Before Hannah leaves:** hand over Sites administration, the hourly cloud schedule and its identity, Slack app administration and secure secret management. GitHub access does not transfer them. See the manager guide's ownership checklist.

GitHub is the handoff repository, not an automatic deployment pipeline. For live edits, Codex must use the Sites skill against the latest source of the existing Site, then sync the published result back here. Do not create a replacement Site. This handoff updates GitHub/documentation only; it does not redeploy production.
