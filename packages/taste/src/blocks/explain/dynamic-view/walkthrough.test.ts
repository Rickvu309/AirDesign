import { describe, expect, it } from "vitest"

import { block } from "../../../catalog/index.js"
import { formats, styles } from "../../../index.js"

type Drawn = {
  readonly name?: string
  readonly props?: { readonly treatment?: string; readonly text?: unknown }
  readonly children?: readonly Drawn[]
}

const all = (node: Drawn): readonly Drawn[] => [node, ...(node.children ?? []).flatMap(all)]
const named = (node: Drawn, name: string) => all(node).find((each) => each.name === name)
const words = (node: Drawn) => JSON.stringify(node)

describe("dynamic view walkthrough", () => {
  for (const format of formats)
    it(`numbers each step with a marker on its line on the ${format.name} slide`, () => {
      for (const { theme } of styles) {
        const drawn = block("dynamic-view", {}, { theme, size: format.size }) as Drawn
        const marks = all(drawn).filter((each) => each.name?.endsWith(" step") === true)
        expect(marks).toHaveLength(4)
        const actions = marks.map((mark) => words(named(drawn, `${mark.name!} action`)!).replace(/\\n/g, " "))
        for (const [number, action] of [
          [1, "Submit credentials"],
          [2, "Verify sign-in"],
          [3, "Request account summary"],
          [4, "Read balances"],
        ] as const) {
          expect(actions.some((each) => each.includes(action))).toBe(true)
          expect(words(drawn)).not.toContain(`${String(number)}  ${action}`)
        }
        expect(named(drawn, "Steps in order")).toBeUndefined()
      }
    })
})
