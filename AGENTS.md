# AirDesign

A deck design app in a pnpm workspace: `apps/web` is the editor, `apps/api` the server on Postgres, `apps/site` the marketing site, and `packages/` the shared code, with `packages/doom` as the core.

## Land a change

1. For anything a person sees or the API answers, drive the real app with `verify-airdesign` and judge each touched state as a design.
2. `pnpm gate` stamps the commit. Never `--no-verify`.
3. `pnpm land --title "<imperative, at most 72 chars>" --body-file <file>` follows the PR to merged. Write the body with the `pr` skill, which opens a change a person sees or the API answers with the `show-airdesign` tree picture. Fix a body later with `pnpm pr-body <number> <file>`, never `gh api`.
