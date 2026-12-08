import { describe, expect, it } from "vitest"
import { label, measure, plainTheme, spot, words } from "../testing/doom-fixtures-art.js"
import { doomFromTree, type TreeNode } from "../history/doom-tree.js"
import { layoutProblems, type ProblemRules } from "../findings/layout-problems.js"
import { strictMeasure } from "../testing/strict-layout.js"

const rules: ProblemRules = { onHeight: 1080, readable: 1 }

function found(text: TreeNode) {
  const grown = doomFromTree({ theme: plainTheme, slides: [{ children: [text] }] })
  return { ids: grown.ids, problems: layoutProblems(grown.doom, grown.slides, measure, rules) }
}

const narrow = (chars: string, w: number) => label("words", chars, { box: spot(100, 100, w, 400) }, { style: "body" })
const wordWidth = (chars: string) => measure(words(chars, { style: "body" }), plainTheme, null).w

describe("words broken across lines", () => {
  it("names the first word a box too narrow for it breaks across two lines", () => {
    const { ids, problems } = found(narrow("Why did operating profit fall 12% in Q3?", wordWidth("operating") - 4))
    expect(problems).toEqual([{ code: "broken-word", node: ids.words, word: "operating" }])
  })

  it("names a figure broken from its sign", () => {
    const { problems } = found(narrow("up 12%", wordWidth("12%") - 2))
    expect(problems).toEqual([expect.objectContaining({ code: "broken-word", word: "12%" })])
  })

  it.each([
    ["words that wrap at their spaces", "Why did operating profit fall", "operating"],
    ["a hyphenated word that wraps at its hyphen", "cost-of-goods", "cost-"],
    ["text in a script that breaks between its characters", "利益が減った理由を調べる", "利益"],
  ])("leaves %s alone", (_, chars, widest) => {
    expect(found(narrow(chars, wordWidth(widest) + 2)).problems).toEqual([])
  })

  describe("laid out by the engine that paints them", () => {
    const painted = (text: TreeNode) => {
      const grown = doomFromTree({ theme: plainTheme, slides: [{ children: [text] }] })
      return { ids: grown.ids, problems: layoutProblems(grown.doom, grown.slides, strictMeasure, rules) }
    }
    const tag = (props: object, resize: "height" | "widthAndHeight") =>
      label("tag", "Low", props, { style: "body", padding: { t: 0, r: 12, b: 0, l: 12 }, resize })

    it("names a word the engine breaks across two lines", () => {
      const { ids, problems } = painted(tag({ box: spot(100, 100, 50, 100) }, "height"))
      expect(problems).toContainEqual({ code: "broken-word", node: ids.tag, word: "Low" })
    })

    it("draws a padded word that hugs its width whole, so there is nothing to name", () => {
      expect(painted(tag({ box: spot(100, 100, 0, 0) }, "widthAndHeight")).problems).toEqual([])
    })
  })
})
