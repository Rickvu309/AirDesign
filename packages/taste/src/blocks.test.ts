import { describe, expect, it } from "vitest"

import { block, blocks, formats, styles, variablesOf } from "./index.js"
import { kitFor, parts } from "./parts/index.js"

describe("blocks and parts", () => {
  it("builds every block using only parts and layout frames, with unique sibling names", () => {
    for (const { name, props, variants } of blocks())
      for (const variant of variants.length === 0 ? [undefined] : variants) {
        const input = variant !== undefined && "emphasis" in props ? { emphasis: variant } : {}
        const { theme } = styles[0]!
        expect(block(name, input, variablesOf(theme, formats[0]!.size))).toMatchObject({
          type: "frame",
          props: { origin: { block: name } },
        })
      }
  })

  it("builds every compound part using only simple parts", () => {
    for (const part of parts) if (part.tier === "compound") expect(() => part.build({}, kitFor(part))).not.toThrow()
  })

  it("resolves the rule and spacing in scope while leaving the user's braces in text", () => {
    const { theme } = styles.find(({ id }) => id === "neutral")!
    const vars = variablesOf(theme, formats[0]!.size)
    const tree = block("kpi", { value: "{space.100}", emphasis: "emphasised" }, vars)
    expect(tree.props).toMatchObject({
      box: { w: 480 },
      layout: { gap: 8, padding: { t: 28 } },
      strokes: [{ opacity: 0.2 }],
      stroke: { weight: 2, sides: { t: 2 } },
    })
    expect(tree.children?.[0]?.props).toMatchObject({
      text: { chars: "{space.100}", spans: [{ color: { var: "accent1" }, figures: "tabular" }] },
    })
    expect(block("kpi", {}, variablesOf(theme, formats[1]!.size)).props).toMatchObject({ box: { w: 400 } })
  })
})
