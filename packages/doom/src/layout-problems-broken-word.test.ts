import { describe, expect, it } from "vitest"
import { label, measure, plainTheme, spot, words } from "./testing/doom-fixtures-art.js"
import { doomFromTree, type TreeNode } from "./doom-tree.js"
import { layoutProblems, type ProblemRules } from "./layout-problems.js"

const rules: ProblemRules = { onHeight: 1080, loneWord: [], readable: 1 }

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
})
