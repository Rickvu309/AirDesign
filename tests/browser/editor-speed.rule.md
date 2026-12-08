# An open Doom deck that nobody touches works at most 8 ms in 3 s on CI and 150 ms locally and runs no task over 50 ms of thread time, read over a quiet span the test does not drive

`tests/browser/editor-speed.spec.ts` reads each top-level task on the page's own renderer main thread by its thread time, never wall time, over a kept 3 s wait in which the test sends no frame of its own (`tests/browser/renderer-thread.ts`). It also checks that an agent's edit paints in the open tab within a median of five edits under the CI or local limit, that typed letters stay under their mean and beyond-typical limits (`tests/browser/typed-letter.ts`, `tests/typed-letter.test.ts`), that the filmstrip thumbnail redraw after typing stays within its render and paint budgets, and that no task runs over 50 ms while typing. The limits and their margins are in [the editor speed budget](editor-speed-budget.rule.md).

Run it alone with `pnpm test:browser --workers=1 editor-speed.spec.ts`. It and `verify-airdesign bench` share `~/.cache/airdesign/speed.lock` (`tooling/check/machine-lock.mjs`).

Thread time cannot tell a burst of kernel preemption from a slowdown planted on a share of letters, because both raise those letters' own thread time. So the checks do not divide by work beside the letter, which would also cancel a real slowdown. They drop only the slowest 2 of 45 letters from the mean, and the beyond-typical check still reads all 45.

Thread time sees main-thread work only. A slowdown that lives only in the compositor or on the GPU is a thing these checks cannot catch.
