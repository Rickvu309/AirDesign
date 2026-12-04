# Journey suite

Run the shipped journeys from the repo root.

```sh
pnpm test:journeys
```

The command builds `@airdesign/api` and `apps/web` once. Playwright's global setup launches a stack with `$V launch --no-build` and teardown stops it. Journeys that sign in use their own account. The `landing-pages` journey opens the public site. Evidence lands under `~/tmp/verify-airdesign/<run>/`.

Full-suite runs need Poppler for `path-paint` and `path-seams`. Both use `pdftoppm`, and `path-seams` also uses `pdfimages`. The commands look on `PATH` first and then in `~/.cache/pptx-tools/usr/bin`.

Journeys run in parallel. The stack has one queue of recorded model streams, so the nine journeys that play them (`aira-panel`, `aira-attachments`, `aira-chat-context`, `aira-review`, `aira-resume`, `aira-run-views`, `aira-unplanned-check`, `execute-agent` and `calendar-undo`) run in a serial group in `tests/journeys/journeys.spec.ts`. Tests never retry. A journey that waits by design, such as real retry backoff, gets `test.slow` with its reason in `slowJourneys`. Mark a known failure with `test.fail()` in the spec and remove the mark with the fix.

CI runs the journeys job on a pull request that affects journeys. It selects named journeys when the change map can name them and splits the full suite across two shards otherwise. See [COMMANDS.md](../../../COMMANDS.md) for the checks CI runs.
