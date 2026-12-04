# Font layout fixtures

Run the suite with Node 24:

```sh
node tests/browser/font-layout/prepare-shelf.mjs
pnpm test:browser font-layout.spec.ts --workers=1
```

`prepare-shelf.mjs` fills the font shelf that `faces.json` pins; CI's Playwright action does the same. `line-ends.json` pins every shared and Chromium line range the differential probes, with the policy behind each difference; `font-layout.spec.ts` checks the engine versions, the ICU WASM hash and its size budgets.

To compare the served layout with the legacy API, start the API with `NODE_ENV=development AIRDESIGN_COMPARE_FONT_LAYOUT=1` and read `Served font comparison` in its console.

To rebuild the ICU module, activate Emscripten 4.0.23, check out ICU at `release-77-1`, and run `bash packages/fonts/wasm/build-icu.sh <icu-checkout> <empty-build-directory>` from the repo root.
