# Keep Taste and the editor's code out of the deck view entry

The deck view paints the saved slide tree without the design data used to make edits. The build in `apps/web/vite.config.ts` fails when the entry or a static chunk it imports loads Taste.

`apps/web/vite.config.ts` builds `apps/web/deck-view.html` on its own, after the studio and into the same folder. In one build a module both pages use keeps every export the editor needs, and the deck view downloads all of it. A file that imports nothing gets the same name from both builds, so it ships once. Each Lucide icon loaded by name is cut down to its drawing for that reason: a component imports React, and each build would write its own 2,000 icon files. The gzip budget and the shared chunk cap in `tooling/ci/bundle-budgets/bundle-budgets.mjs` fail when either half is undone.

What only the studio's first file and its editor share would move into that first file, and the editor would import it. A tab whose first file is served under another address then starts the app twice. The studio's build keeps the skeleton in a file of its own for that reason, and `tests/browser/deck-view-bundle.spec.ts` fails when the editor imports the first file.
