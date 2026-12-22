import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { block } from "./catalog/index.js"
import { lineProblems } from "./line-problems.js"
import { problemRules } from "./problem-rules.js"
import { style } from "./variables/index.js"
import { architectureCorpus } from "./testing/architecture-corpus.js"
import { formats } from "./variables/index.js"
import { notedDraw } from "./testing/noted-draw.js"

const deck = { theme: style("consulting")!.theme, size: formats[0]!.size }
const measure = doom.measureWith({})
const full = architectureCorpus[3].props

describe("architecture poster gate", () => {
  for (const [index, { title, props }] of architectureCorpus.entries()) {
    it(`draws ${title} without a layout or line problem`, () => {
      const tree = block("architecture", props, deck)
      const grown = doom.doomFromTree({ ...deck, slides: [{ children: [tree] }] })
      const slide = grown.slides[0]!
      const layers = doom.resolveSlide(grown.doom, slide, measure)
      const root = doom.readNodeId(layers[0]!.id)!
      expect(doom.propOf(grown.doom.nodes.get(root), "origin")?.form).toBe(index === 3 ? "poster" : undefined)
      expect(doom.slideLayoutProblems(grown.doom, slide, layers, measure, problemRules)).toEqual([])
      expect(lineProblems(grown.doom, layers)).toEqual([])
      const crossings = lineProblems(grown.doom, layers, "slide").reduce(
        (count, p) => count + (p.code === "line-crossing" ? p.count : 0),
        0,
      )
      expect(crossings).toBe(index === 3 ? 9 : 0)
    })
  }

  it("can request slide or poster explicitly", () => {
    const small = notedDraw("architecture", { ...full, size: "slide" }, deck)
    expect(small.notes).toContainEqual({
      field: "elements",
      code: "block-count",
      note: expect.stringContaining("Use size auto or poster"),
    })
    expect(small.refused).toBeDefined()
    const poster = block("architecture", { ...full, size: "poster" }, deck)
    const grown = doom.doomFromTree({ ...deck, slides: [{ children: [poster] }] })
    const root = doom.childrenOf(grown.doom, grown.slides[0]!)[0]!
    expect(doom.propOf(root, "origin")?.form).toBe("poster")
  })

  it("fits the default architecture's longer descriptions at poster size", () => {
    expect(() => block("architecture", { size: "poster" }, deck)).not.toThrow()
  })

  it("notes a cut when the poster's part count is exceeded", () => {
    const elements = [
      ...full.elements,
      ...full.elements.slice(0, 3).map((part, i) => ({ ...part, name: `Extra ${i + 1}` })),
    ]
    const { notes, refused } = notedDraw("architecture", { ...full, elements }, deck)
    expect(notes).toContainEqual({
      field: "elements",
      code: "block-count",
      note: expect.stringMatching(/more than the 20 a poster reads well with\. Split the system into two diagrams/),
    })
    expect(refused).toMatch(/px of height and the poster has \d+\. To fit it, split it into two diagrams between/)
  })
})
