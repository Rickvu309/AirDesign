# Start a deck and edit its text

`tests/browser/editor.spec.ts`, `tests/browser/editor-text.spec.ts`, `tests/browser/editor-text-format.spec.ts` and `tests/browser/home-describe-deck.spec.ts` hold new decks, text edits, formats and saves. `tests/browser/stale-tab-reload.spec.ts` holds an old tab after a new build.

## Driving it with verify-airdesign

- In a scratch journey, `newDoomDeck` from `../bin/new-deck.mjs` opens a new deck. Double-click the title, press Ctrl/Cmd+A, type with `pressSequentially`, press Escape, then poll `post(doomRoutes.open, { deck }, cookie)` until the title node's `text.chars` holds the words.

## Gotchas

- Typing uses `pressSequentially` or `keyboard.type`; `fill` skips the editor's input path.
- The editor paints before the network. Poll `doomRoutes.open` after Escape before calling text saved.
- A `/doom/` answer can carry `x-airdesign-reload`. `packages/live/src/doom-remote.ts:66` passes that header to `staleBuild.heard`. While a text editor is focused the tab keeps the words and reloads when focus leaves (`useNewerReload` in `apps/web/src/lib/newer-build.ts:132`). `reloadOnce` (`apps/web/src/lib/newer-build.ts:22`) reloads at most once per build string, stored under `airdesign.reloaded-for`. A second newer answer, or ten minutes (`safeMomentWait`), shows "AirDesign has a new version. Reload so your edits save." Drive steps cannot raise the stamp. A scratch journey adds `reloadStamp + 1` on `/doom/` only after the title editor is focused, and stops adding it when the reload navigation starts. Typed Draft stayed through that wait, the reload dropped the page mark, and the title still read Draft with no notice.
