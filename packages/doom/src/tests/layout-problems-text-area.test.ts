import { describe, expect, it } from "vitest"
import { rules } from "../testing/problem-rules.js"
import { label, measure, plainTheme, spot } from "../testing/doom-fixtures-art.js"
import { type TreeNode, doomFromTree } from "../history/doom-tree.js"
import { layoutProblems } from "../findings/layout-problems.js"

function found(children: readonly TreeNode[]) {
  const grown = doomFromTree({ theme: plainTheme, slides: [{ children }] })
  return { ids: grown.ids, problems: layoutProblems(grown.doom, grown.slides, measure, rules) }
}

const pretty = { paras: [{ wrap: "pretty" as const }] }

describe("layout problems: words in a shape's text area", () => {
  it("finds no overflow in a diamond that grows until its words fit its text area", () => {
    const diamond = { geometry: { kind: "preset", name: "diamond" }, box: spot(100, 100, 200, 30) }
    expect(found([label("question", "aaaa bbbb cccc", diamond, pretty)]).problems).toEqual([])
  })

  it("names a growing diamond held too short for its words, by the height its box needs for them", () => {
    const { ids, problems } = found([
      label(
        "question",
        "aaaa bbbb cccc",
        {
          geometry: { kind: "preset", name: "diamond" },
          box: spot(100, 100, 200, 30),
          sizing: { w: "fixed", h: "hug", maxH: 80 },
        },
        pretty,
      ),
    ])
    expect(problems).toEqual([{ code: "overflow", node: ids.question, need: 120, room: 80 }])
  })
})
