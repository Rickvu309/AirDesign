# Ask Aira in the Agent panel

After: connected-agents

Journeys `aira-panel`, `aira-attachments`, `aira-chat-context`, `aira-repair-check`, `aira-resume`, `aira-run-views` and `aira-unplanned-check` drive every step, with `tests/browser/editor-agent*.spec.ts` for Undo and Stop. The words live in `apps/web/src/copy/aira-copy.ts`.

## Gotchas

- The journeys that call `kit.aira()` share one queue of recorded streams per stack (`../bin/scripted-aira.mjs`), so two of them must not run at the same time.
