import { describe, expect, it } from "vitest"
import { rules } from "../testing/problem-rules.js"
import { block, label, measure, plainTheme, spot } from "../testing/doom-fixtures-art.js"
import { type TreeNode, doomFromTree } from "../history/index.js"
import { layoutProblems } from "../findings/index.js"

function found(children: readonly TreeNode[]) {
  const grown = doomFromTree({ theme: plainTheme, slides: [{ children }] })
  return { ids: grown.ids, problems: layoutProblems(grown.doom, grown.slides, measure, rules) }
}

describe("layout problems: a layer painted by some of its sides", () => {
  it("judges a rule drawn by one side's stroke by that side alone, so words beside it that run past its box stay quiet", () => {
    const rule = {
      strokes: [{ kind: "solid", color: { var: "text" } }],
      stroke: { weight: 4, align: "inside", dash: "solid", sides: { t: 4 } },
    }
    const { problems } = found([
      block("rule", 160, 60, { box: spot(100, 100, 160, 60), ...rule }),
      label("cell", "aaaa bbbb cccc dddd eeee", { box: spot(100, 120, 200, 30) }),
    ])
    expect(problems).toEqual([])
    const crossing = found([
      block("rule", 160, 60, { box: spot(100, 120, 160, 60), ...rule }),
      label("cell", "aaaa bbbb", { box: spot(100, 110, 200, 30) }),
    ])
    expect(crossing.problems).toEqual([
      expect.objectContaining({ code: "overlap", node: crossing.ids.cell, with: crossing.ids.rule }),
    ])
  })

  it("forgives an overlap by the page's scale, so a rule drawn larger with its words stays quiet", () => {
    const rule = block("rule", 160, 4, {
      box: spot(100, 124, 160, 4),
      fills: [{ kind: "solid", color: { var: "text" }, opacity: 1 }],
    })
    const words = label("cell", "aaaa bbbb", { box: spot(100, 110, 200, 30) })
    const codes = (crossingScale?: number) => {
      const grown = doomFromTree({ theme: plainTheme, slides: [{ children: [rule, words] }] })
      const given = { ...rules, ...(crossingScale === undefined ? {} : { crossingScale }) }
      return layoutProblems(grown.doom, grown.slides, measure, given).flatMap(({ code }) =>
        code === "overlap" ? [code] : [],
      )
    }
    expect([codes(), codes(1), codes(2)]).toEqual([["overlap"], ["overlap"], []])
  })
})
