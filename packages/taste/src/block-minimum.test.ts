import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { block, blocks, formats, guide, newDeckTheme, startRules, variablesOf } from "./index.js"

it("uses the deck's minimum box variables to describe, place and rebind a block", () => {
  const name = "disclaimer"
  const width = "sizing.disclaimer.minimum.w"
  const height = "sizing.disclaimer.minimum.h"
  const theme = newDeckTheme
  const [wide, standard] = formats
  const size = wide!.size
  const placed = block(name, {}, { theme, size })
  expect(placed.props).toMatchObject({
    sizing: { minW: 960, minH: 320 },
    bound: { "sizing.minW": width, "sizing.minH": height },
  })
  expect(guide(`kit/${name}`)?.markdown).toContain("Minimum box. Width 960 px, height 320 px.")

  const { doom: view, slides, ids } = doom.doomFromTree({ theme, size, slides: [{ children: [placed] }] })
  const owner = ids.deck!
  const root = doom.childrenOf(view, slides[0]!)[0]!
  const nextSize = standard!.size
  const nextVariables = { ...variablesOf(theme, nextSize), [width]: 880, [height]: 300 }
  expect(blocks(nextVariables).find((block) => block.name === name)?.minimum).toEqual({ w: 880, h: 300 })

  const landing = doom.land(view, [{ node: owner, prop: "size", value: nextSize }], {
    author: { kind: "person", id: "designer" },
    once: "switch-format",
    measure: doom.measureWith({}),
    starts: startRules,
    variables: () => nextVariables,
  })
  expect(doom.isRefusal(landing)).toBe(false)
  if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
  expect(doom.propOf(landing.after.nodes.get(root.id), "sizing")).toMatchObject({ minW: 880, minH: 300 })
})
