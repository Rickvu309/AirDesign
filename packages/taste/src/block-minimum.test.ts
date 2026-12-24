import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { block, blocks, formats, guide, newDeckTheme, placementRules, variablesOf } from "./index.js"

import { switchVariables } from "./testing/switch-style.js"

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
  expect(guide(`kit/${name}`, "deck")?.markdown).toContain("Minimum box. Width 960 px, height 320 px.")

  const { doom: view, slides } = doom.doomFromTree({ theme, size, slides: [{ children: [placed] }] })
  const root = doom.childrenOf(view, slides[0]!)[0]!
  const nextSize = standard!.size
  const nextVariables = { ...variablesOf(theme, nextSize), [width]: 880, [height]: 300 }
  expect(blocks(nextVariables).find((block) => block.name === name)?.minimum).toEqual({ w: 880, h: 300 })

  const landing = switchVariables(
    view,
    { op: "variables", size: nextSize },
    {
      ...placementRules,
      variables: () => nextVariables,
    },
  )
  expect(doom.propOf(landing.after.nodes.get(root.id), "sizing")).toMatchObject({ minW: 880, minH: 300 })
})
