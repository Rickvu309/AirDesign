import { describe, expect, it } from "vitest"
import { type TreeNode, doomFromTree } from "../history/index.js"
import { kindOf } from "../model/index.js"
import type { Text } from "../model/index.js"
import { testTheme } from "../testing/index.js"

const box = { x: 0, y: 0, w: 300, h: 200, rotation: 0, flipH: false, flipV: false }
const words: Text = { chars: "Quiet", spans: [], paras: [{}], style: "body", resize: "fixed", alignV: "top" }
const blue = { kind: "solid", color: { var: "accent1" } } as const

const layers: readonly TreeNode[] = [
  { type: "shape", name: "hiddenFill", props: { box, text: words, fills: [{ ...blue, visible: false }] } },
  { type: "shape", name: "hiddenBorder", props: { box, text: words, strokes: [{ ...blue, visible: false }] } },
  { type: "shape", name: "shownFill", props: { box, text: words, fills: [blue] } },
]

describe("a layer's kind", () => {
  it("counts only paint a person can see, so text behind a hidden fill or border is text", () => {
    const { doom, ids } = doomFromTree({ theme: testTheme, slides: [{ children: layers }] })
    const kinds = ["hiddenFill", "hiddenBorder", "shownFill"].map((name) => kindOf(doom.nodes.get(ids[name]!)!))
    expect(kinds).toEqual(["text", "text", "shape"])
  })
})
