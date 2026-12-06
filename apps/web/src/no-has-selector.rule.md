# The app's styles never use `:has()`

Every active `:has()` rule makes the browser recheck it on each DOM change anywhere on the page, so on a full deck a drag frame or a hover paid for 30 of them in style work: removing them cut style recalculation about 3x on drag and 10x on hover. Style the element that changes, use a sibling selector, or mark the holder with a data attribute (`usePageMark` in `lib/page-mark.ts` marks the page root).

`apps/web/src/no-has-selector.test.ts` fails on `:has(` in any stylesheet under `apps/web/src` or `packages/theme/src`, outside `@media print` blocks (those rules are inactive on screen), and on Tailwind `has-` variants or `[...:has(...)]` arbitrary variants in `apps/web/src` source.
