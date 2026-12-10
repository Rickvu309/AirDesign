import { describe, expect, it } from "vitest"

import { blockGuide, blockOf, blocks } from "./index.js"
import { formats, newDeckTheme, variablesOf } from "../variables/index.js"

describe("the minimum a block's guide states", () => {
  it(
    "is the box a House deck needs for each variant, not the widest over the retired styles",
    { timeout: 60_000 },
    () => {
      const [wide] = formats
      const variables = variablesOf(newDeckTheme, wide!.size)
      const stated = blocks().flatMap(({ name }) =>
        [...blockGuide(name)!.markdown.matchAll(/^- `([^`]+)` with its defaults needs (\d+) px wide/gmu)].map(
          ([, variant, w]) => ({ name, variant, w: Number(w) }),
        ),
      )
      expect(stated.length).toBeGreaterThan(0)
      const needed = stated.map(({ name, variant }) => ({
        name,
        variant,
        w: blockOf(name, variables, newDeckTheme)!.variantMinimums.find((each) => each.variant === variant)!.minimum.w,
      }))
      expect(stated).toEqual(needed)
    },
  )
})
