import path from "node:path"
import { fileURLToPath } from "node:url"
import { ciAlsoRuns } from "../gate/gate.mjs"
import { same } from "../shared/same.mjs"
import { blockProofCommand, blockProofLine, blockProofReads } from "./block-proof.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")

for (const file of [
  "packages/taste/src/blocks/state/takeaways/block.ts",
  "packages/doom/src/layout/measure.ts",
  "apps/api/src/testing/prove-block/sizes.ts",
  ".agents/skills/verify-airdesign/bin/prove-block.mjs",
  "pnpm-lock.yaml",
  "apps/api/fonts/Geist[wght].ttf",
  "apps/api/fonts/7af0d90b4d532ffa4b041937b560c6df4e7b1e95/ofl/ibmplexsans/IBMPlexSans[wdth,wght].ttf",
  "packages/taste/files/fonts/served-widths.json",
  "packages/fonts/src/layout.ts",
  "packages/render/src/icon-packs/aws.json",
  "tooling/test-selection/block-proof.mjs",
  "tooling/shared/package-build.mjs",
  "tooling/vitest/no-network.mjs",
  "apps/api/package.json",
])
  same(`a push that changes ${file} runs the block proof`, blockProofReads([file]), file)

for (const file of [
  "docs/glossary.md",
  "apps/site/src/pages/index.astro",
  "apps/web/src/editor/canvas.tsx",
  "packages/doom/src/layout/measure.test.ts",
  "packages/taste/README.md",
  "tests/browser/font-layout.spec.ts",
])
  same(`a push that changes only ${file} skips the block proof`, blockProofReads([file]), undefined)
same("a push the bot cannot read runs the block proof", blockProofReads(null), "the change could not be read")

same(
  "a change to two blocks names both, by the name prove takes",
  blockProofCommand(root, [
    "packages/taste/src/blocks/plan/thirty-sixty-ninety/block.ts",
    "packages/taste/src/blocks/show/hero-picture/block.json",
    "packages/taste/src/blocks/state/takeaways/block.ts",
    "packages/taste/src/blocks/state/takeaways/block.test.ts",
  ]),
  "pnpm prove --block 30-60-90,hero-picture,takeaways",
)
same(
  "a shared part or Doom's layout names the proof of every block the diff reaches",
  [
    blockProofCommand(root, ["packages/taste/src/parts/region.ts"]),
    blockProofCommand(root, [
      "packages/doom/src/layout/measure.ts",
      "packages/taste/src/blocks/state/takeaways/block.ts",
    ]),
  ],
  [
    "pnpm prove --set BLOCK, since packages/taste/src/parts/region.ts reaches many blocks",
    "pnpm prove --set BLOCK, since packages/doom/src/layout/measure.ts reaches many blocks",
  ],
)
same(
  "a change that reaches no block's drawing names no proof",
  [
    blockProofLine(root, ["apps/web/src/editor/canvas.tsx"]),
    blockProofLine(root, ["packages/taste/src/blocks/state/takeaways/block.test.ts"]),
    blockProofLine(root, ["packages/taste/src/blocks/state/gone-block/block.ts"]),
  ],
  [undefined, undefined, undefined],
)
same(
  "the gate's closing line tells an agent the proof main runs and its fast local form",
  blockProofLine(root, ["packages/taste/src/blocks/state/takeaways/block.ts"]),
  "the block proof on main after merge (run it here first: pnpm prove --block takeaways)",
)
same(
  "the gate's closing line ends with the block proof a change reaches",
  ciAlsoRuns(
    { everything: false, parts: { source: true } },
    0,
    0,
    [],
    blockProofLine(root, ["packages/taste/src/blocks/state/takeaways/block.ts"]),
  ),
  ["the block proof on main after merge (run it here first: pnpm prove --block takeaways)"],
)
