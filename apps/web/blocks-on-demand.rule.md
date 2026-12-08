# The browser loads blocks on demand

The web build swaps Taste's full block list for `packages/taste/src/catalog/block-names-on-demand.ts`, which loads each block's chunk when a deck names it. `apps/web/vite.config.ts` fails the build when any chunk holds the built `packages/taste/src/catalog/block-list.ts`, `packages/taste/src/catalog/block-names.ts` or a list in `packages/taste/src/catalog/by-need`, because each one brings every block back into the editor's first download.
