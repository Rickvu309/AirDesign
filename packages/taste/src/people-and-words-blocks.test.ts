import { describe, expect, it } from "vitest"
import { block, blocks, formats, styles } from "./index.js"
import { isText, layersOf } from "./testing/layers.js"

const format = formats[0]!
const theme = styles[0]!.theme
const draw = (name: string, props: unknown = {}) => block(name, props, { theme, size: format.size })
const wordsOf = (name: string) =>
  layersOf(name, theme, format)
    .filter(isText)
    .map(({ chars }) => chars)
const repeat = <T>(length: number, entry: T) => Array.from({ length }, () => entry)

describe("people and words", () => {
  it.each([
    ["persona", "show", 904, 400],
    ["conversation", "show", 856, 400],
    ["summary-box", "state", 920, 380],
    ["glossary", "state", 1216, 380],
  ])("registers %s with its minimum room", (name, need, w, h) => {
    expect(blocks().find((entry) => entry.name === name)).toMatchObject({ need, minimum: { w, h } })
    expect(() => draw(name)).not.toThrow()
  })

  it("keeps the persona's goals and frustrations separate and limits each list", () => {
    expect(wordsOf("persona")).toEqual(expect.arrayContaining(["Goals", "Frustrations", "Illustrative persona"]))
    expect(() => draw("persona", { goals: repeat(4, "See which dock is free") })).toThrow(/findings-and-implications/)
  })

  it("names each speaker in order and sets transcriber notes apart", () => {
    const words = wordsOf("conversation")
    expect(words.filter((line) => line === "Commander" || line === "Houston")).toEqual([
      "Commander",
      "Houston",
      "Commander",
    ])
    expect(words).toContain("((Then reports a main B bus undervolt))")
    const layers = layersOf("conversation", theme, format)
    const transcript = layers.find(({ name }) => name === "Transcript")!
    const bubbles = layers.filter(({ name }) => name.startsWith("Turn: "))
    const [report, again, problem] = bubbles
    expect(report!.box.x).toBe(transcript.box.x)
    expect(again!.box.x + again!.box.w).toBe(transcript.box.x + transcript.box.w)
    expect(report!.box.w / transcript.box.w).toBeCloseTo(0.78, 2)
    expect(problem!.box.x).toBe(report!.box.x)
    expect(() => draw("conversation", { turns: repeat(7, { speaker: "Driver", words: "Is bay 4 free?" }) })).toThrow(
      /transcript/,
    )
  })

  it("accepts six short turns and sends five wrapped turns to a transcript", () => {
    expect(() => draw("conversation", { turns: repeat(6, { speaker: "Driver", words: "Which bay?" }) })).not.toThrow()
    expect(() =>
      draw("conversation", {
        turns: repeat(5, {
          speaker: "Driver",
          words: "Can you tell me where to go when the bay on my booking is still occupied?",
        }),
      }),
    ).toThrow(/transcript/)
  })

  it("draws sixteen short abbreviations in two pairs and eight one-line definitions", () => {
    const entries = repeat(16, { term: "ETA", meaning: "Estimated time of arrival" })
    expect(() => draw("glossary", { entries, format: "abbreviations" })).not.toThrow()
    expect(() => draw("glossary", { entries: entries.slice(0, 8) })).not.toThrow()
  })
})
