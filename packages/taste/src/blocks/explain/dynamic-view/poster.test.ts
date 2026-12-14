import { describe, expect, it } from "vitest"

import { block } from "../../../catalog/index.js"
import { formats, styles } from "../../../index.js"
import { dynamicViewPoster } from "./testing/poster-sample.js"

type Drawn = {
  readonly name?: string
  readonly props?: {
    readonly text?: { readonly chars?: string; readonly style?: string }
    readonly bound?: Readonly<Record<string, string>>
  }
  readonly children?: readonly Drawn[]
}

const all = (node: Drawn): readonly Drawn[] => [node, ...(node.children ?? []).flatMap(all)]

describe("dynamic view poster", () => {
  for (const { id, theme } of styles)
    it(`reads like the slide on the ${id} poster`, () => {
      const drawn = all(block("dynamic-view", dynamicViewPoster, { theme, size: formats[0]!.size }) as Drawn)
      const roles = drawn.filter((each) => each.name?.endsWith(" role") === true)
      expect(roles.length).toBeGreaterThan(0)
      expect(roles.map((each) => each.props?.text?.style)).toEqual(roles.map(() => "body2"))
      const steps = drawn.filter((each) => /^Step \d+$/.test(each.name ?? ""))
      expect(steps.map((each) => each.props?.bound?.["text.spans.0.size"])).toEqual(
        steps.map(() => "part.marker-number.step.digits"),
      )
      expect(drawn.map((each) => each.props?.text?.chars ?? "").join("\n")).not.toContain("Key:")
    })
})
