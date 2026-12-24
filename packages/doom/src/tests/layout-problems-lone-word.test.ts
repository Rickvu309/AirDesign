import { describe, expect, it } from "vitest"
import { label, measure, plainTheme, spot } from "../testing/doom-fixtures-art.js"
import { doomFromTree, type TreeNode } from "../history/index.js"
import { layoutProblems, type ProblemRules } from "../findings/index.js"
import { textStyleNames, type TextStyleName } from "../model/index.js"

const rules: ProblemRules = { onHeight: 1080, readable: 1 }

function found(title: TreeNode, scaled: Partial<ProblemRules> = {}) {
  const grown = doomFromTree({ theme: plainTheme, slides: [{ children: [title] }] })
  return { ids: grown.ids, problems: layoutProblems(grown.doom, grown.slides, measure, { ...rules, ...scaled }) }
}

const wide = (style: TextStyleName, words: number) => ({
  box: spot(100, 100, plainTheme.textStyles[style].size * words, 400),
})

describe("lone words on a paragraph's last line", () => {
  it.each(textStyleNames)("names a lone word on the last line of %s text", (style) => {
    const { ids, problems } = found(label("headline", "aaaa bbbb cccc", wide(style, 6), { style }))
    expect(problems).toEqual([{ code: "lone-word", node: ids.headline, extra: expect.any(Number) }])
    expect(problems[0]).toHaveProperty(
      "extra",
      expect.toSatisfy((extra: number) => extra > 0),
    )
  })

  it("names a lone word that ends an earlier paragraph", () => {
    const { ids, problems } = found(label("points", "aaaa bbbb cccc\ndddd", wide("body", 6), { style: "body" }))
    expect(problems).toEqual([{ code: "lone-word", node: ids.points, extra: expect.any(Number) }])
  })

  it.each([
    ["aaaa bbbb cccc", 600, "title"],
    ["aaaa", 380, "title"],
    ["aaaa bbbb\ncccc", 380, "title"],
  ] as const)("leaves %j alone at %i px in %s text", (chars, w, style) => {
    expect(found(label("headline", chars, { box: spot(100, 100, w, 200) }, { style })).problems).toEqual([])
  })

  it.each(["aaaa bbbb", "aaaa bbbb cccc"])(
    "leaves alone %j stacked a word to a line, which no wrap can keep together",
    (chars) => {
      expect(found(label("node", chars, wide("body", 3), { style: "body" })).problems).toEqual([])
    },
  )

  it("leaves alone a paragraph that already wraps its last word with company", () => {
    const pretty = { style: "body" as const, paras: [{ wrap: "pretty" as const }] }
    expect(found(label("headline", "aaaa bbbb cccc", wide("body", 6), pretty)).problems).toEqual([])
  })

  it.each([
    ["the room past the whole line", "aaaa bbbb cccc", 58, 82],
    ["the step that first gives the word company", "aaaa bbbb cccc ddddd eeee", 64, 96],
  ])("doubles %s at a lone word scale of 2, and takes 1 when none is given", (_, chars, once, twice) => {
    const headline = label("headline", chars, { box: spot(100, 100, 120, 400) })
    const extra = (scaled?: Partial<ProblemRules>) => {
      const { ids, problems } = found(headline, scaled)
      return problems.map((problem) => ({ ...problem, node: problem.node === ids.headline }))
    }
    const named = (px: number) => [{ code: "lone-word", node: true, extra: px }]
    expect(extra()).toEqual(named(once))
    expect(extra({ loneWordScale: 1 })).toEqual(extra())
    expect(extra({ loneWordScale: 2 })).toEqual(named(twice))
  })
})
