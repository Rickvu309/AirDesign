import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { startRules, variablesOf } from "./index.js"
import { layersOf, measure, placed, rebuilt } from "./testing/hand-edits.js"

const red = [{ kind: "solid" as const, color: { var: "accent3" as const } }]

function recoloured(fold: doom.Doom, name: string): { readonly fold: doom.Doom; readonly id: doom.NodeId } {
  const layer = layersOf(fold).find((node) => doom.propOf(node, "name") === name)!
  const landing = doom.land(fold, [{ node: layer.id, prop: "fills", value: red }], {
    author: { kind: "person", id: "quan" },
    once: `recolour-${name}`,
    measure,
    starts: startRules,
    variables: variablesOf,
  })
  if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
  return { fold: landing.after, id: layer.id }
}

it.each([
  {
    block: "pie",
    layer: "Slice: Services",
    change: "a slice above it is deleted",
    props: {
      parts: [
        ["Cloud", 75],
        ["Services", 15],
        ["Support", 10],
      ],
    },
  },
  {
    block: "pie",
    layer: "Slice: Services",
    change: "the focus moves to another slice",
    props: { focus: "Support" },
  },
  {
    block: "progress-bars",
    layer: "Share",
    change: "the focus moves to another goal",
    props: { focus: "Packaging reusable or recyclable" },
  },
])("keeps a person's recolour of $block $layer when $change", ({ block, layer, props }) => {
  const { fold, id } = recoloured(placed(block, {}), layer)
  expect(doom.propOf(rebuilt(fold, props).nodes.get(id), "fills")).toEqual(red)
})
