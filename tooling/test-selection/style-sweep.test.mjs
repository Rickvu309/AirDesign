import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { localStyles, pullRequestStyles, styleSweepFile } from "./style-sweep.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
const same = (name, actual, expected) => assert.deepEqual(actual, expected, name)

for (const file of [
  "packages/taste/src/parts/region.ts",
  "packages/taste/src/parts/label/part.ts",
  "packages/doom/src/layout/measure.ts",
  "packages/doom/src/model/color.ts",
  "packages/fonts/src/layout-flow.ts",
])
  same(`${file} draws every old style too, so its pull request sweeps every style`, styleSweepFile([file]), file)

for (const file of [
  "packages/taste/src/parts/region-part.test.ts",
  "packages/doom/src/layout/measure.test.ts",
  "packages/taste/src/blocks/state/takeaways/block.ts",
  "packages/theme/src/tokens.ts",
  "apps/web/src/editor/canvas.tsx",
])
  same(`${file} keeps House and Midnight`, styleSweepFile([file]), undefined)

const swept = fs.readFileSync(path.join(root, "packages/taste/src/testing/swept-styles.ts"), "utf8")
same(
  "the suites sweep the pair the red-main bot counts as run on a pull request",
  JSON.parse(/pullRequestStyles[^=]*=\s*(\[[^\]]*\])/.exec(swept)?.[1] ?? "null"),
  pullRequestStyles,
)

const changedTo = (files) => () => files
same(
  "pnpm test:unit sweeps every style when the local change touches a style file, as ci will",
  localStyles({ env: {}, changed: changedTo(["packages/taste/files/procedures/choose-style/styles/technical.json"]) }),
  {
    env: { AIRDESIGN_STYLES: "all" },
    said: "style-matrix suites sweep every style, as ci will: this change touches packages/taste/files/procedures/choose-style/styles/technical.json",
  },
)
same(
  "and keeps House and Midnight for any other change",
  localStyles({ env: {}, changed: changedTo(["packages/taste/src/blocks/state/takeaways/block.ts"]) }),
  { env: {} },
)
same(
  "a style chosen by hand wins",
  localStyles({ env: { AIRDESIGN_STYLES: "" }, changed: changedTo(["packages/doom/src/model/theme.ts"]) }),
  { env: {} },
)
same(
  "on GitHub the change map has already chosen",
  localStyles({ env: { GITHUB_ACTIONS: "true" }, changed: changedTo(["packages/doom/src/model/theme.ts"]) }),
  { env: {} },
)
