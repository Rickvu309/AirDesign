import * as doom from "@airdesign/doom"
import { loadFontLayout } from "@airdesign/fonts"
import { beforeAll, expect, it } from "vitest"

import { drawnAt } from "./catalog/index.js"
import { redrawBlocks } from "./refit-blocks.js"
import { style } from "./index.js"
import { drawingUpTo } from "./tree/index.js"
import { stepsOf } from "./tree/testing.js"

const { theme } = style("consulting")!
const size = { w: 1_920, h: 1_080, product: "deck" } as const
const steps = (count: number) => Array.from({ length: count }, (_, at) => [`s${String(at)}`, at % 2 === 0 ? 3 : -2])

beforeAll(async () => {
  await loadFontLayout()
})

it("redraws for an undo a stored block past the drawing count from its own data, as a data change may", () => {
  const stored = { block: "waterfall", props: { steps: steps(600) } }
  let tree: doom.TreeNode | undefined
  stepsOf("waterfall", () => {
    tree = drawingUpTo(doom.limits.elements, () =>
      drawnAt(stored as never, { theme, size } as never, { w: 1_720, h: 760 }),
    ).tree
  })
  const fold = doom.readFold(doom.foldToJson(doom.doomFromTree({ theme, size, slides: [{ children: [tree!] }] }).doom))!
  const root = doom.childrenOf(fold, doom.slidesOf(fold)[0]!.id)[0]!.id
  const [moved, other] = doom
    .descendantsOf(fold, root)
    .filter((node) => doom.propOf(node, "plot") !== undefined)
    .filter(
      (node, _, all) => !doom.sameValue(doom.propOf(node, "plot"), doom.propOf(all[0], "plot")) || node === all[0],
    )
  const json = doom.foldToJson(fold) as { readonly nodes: Record<string, object> }
  json.nodes[moved!.id] = { ...json.nodes[moved!.id]!, plot: doom.propOf(other, "plot") }
  const stale = doom.readFold(json)!
  let writes: readonly doom.Write[] | doom.Refusal = []
  const { refused } = stepsOf("waterfall", () => {
    writes = redrawBlocks(stale, [root])
  })
  expect(refused).toBeUndefined()
  expect(
    doom.isRefusal(writes) ? [] : writes.filter((write) => write.node === moved!.id && write.prop === "plot"),
  ).toHaveLength(1)
})
