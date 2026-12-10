import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { markProblems } from "./mark-problems.js"
import { styles } from "./variables/index.js"

const theme = styles.find((style) => style.id === "consulting")!.theme

const deckOf = (...texts: readonly string[]) => {
  const { doom: fold } = doom.doomFromTree({
    theme,
    slides: [
      {
        children: texts.map((chars, at) => ({
          type: "shape" as const,
          name: `Text ${String(at)}`,
          props: {
            box: { x: 100, y: 100 + at * 80, w: 900, h: 60, rotation: 0, flipH: false, flipV: false },
            text: doom.textFromMarkdown(chars, "body"),
          },
        })),
      },
    ],
  })
  const held = doom
    .descendantsOf(fold, doom.slidesOf(fold)[0]!.id)
    .filter(({ id }) => doom.propOf(fold.nodes.get(id), "text"))
  return { fold, ids: held.map(({ id }) => id) }
}

const writesOf = (fold: doom.Doom, ids: readonly doom.NodeId[]) =>
  ids.map((node) => ({ node, prop: "text" as const, value: doom.propOf(fold.nodes.get(node), "text")! }))

const found = (...texts: readonly string[]) => {
  const { fold, ids } = deckOf(...texts)
  return markProblems(fold, writesOf(fold, ids)).map(({ code, words, to }) => ({ code, words, to }))
}

describe("an agent's words with a banned mark", () => {
  it("names a middle dot between two labels and writes them with a comma", () => {
    expect(found("Northwind Retail · Board of directors")).toEqual([
      {
        code: "middle-dot",
        words: "Northwind Retail · Board of directors",
        to: "Northwind Retail, Board of directors",
      },
    ])
  })

  it("names an em dash, a spaced en dash and a spaced double hyphen used as a dash", () => {
    expect(
      found(
        "Margins held — and grew",
        "Margins held—and grew",
        "Margins held – and grew",
        "Margins held -- and grew",
      ).map(({ code, to }) => [code, to]),
    ).toEqual([
      ["em-dash", "Margins held, and grew"],
      ["em-dash", "Margins held, and grew"],
      ["em-dash", "Margins held, and grew"],
      ["em-dash", "Margins held, and grew"],
    ])
  })

  it("writes n/a for a lone dash and to for a dash between two numbers", () => {
    expect(found("—", "4 – 17 May").map(({ to }) => to)).toEqual(["n/a", "4 to 17 May"])
  })

  it("writes to for a spaced en dash between two words that hold a figure, keeping a range a range", () => {
    expect(found("Q1 – Q2 2027", "v1.2 – v1.4", "$4 – $8", "Margins held – and grew").map(({ to }) => to)).toEqual([
      "Q1 to Q2 2027",
      "v1.2 to v1.4",
      "$4 to $8",
      "Margins held, and grew",
    ])
  })

  it("writes bullets between labels as commas with no space before them", () => {
    expect(found("Cost • Speed • Quality").map(({ to }) => to)).toEqual(["Cost, Speed, Quality"])
  })

  it("names the look-alikes of the em dash: the horizontal bar, the two- and three-em dash and the small em dash", () => {
    expect(
      found("Board ― March", "Board ⸺ March", "Board ⸻ March", "Board ﹘ March").map(({ code, to }) => [code, to]),
    ).toEqual([
      ["em-dash", "Board, March"],
      ["em-dash", "Board, March"],
      ["em-dash", "Board, March"],
      ["em-dash", "Board, March"],
    ])
  })

  it("leaves the Japanese middle dot alone", () => {
    expect(found("東京・大阪", "ジョン・スミス")).toEqual([])
  })

  it("names the look-alikes of the middle dot and a bullet between two labels", () => {
    expect(found("Cost ∙ Speed", "Cost ⋅ Speed", "Cost ‧ Speed", "Cost • Speed").map(({ code }) => code)).toEqual([
      "middle-dot",
      "middle-dot",
      "middle-dot",
      "middle-dot",
    ])
  })

  it("leaves ordinary typography alone: a range, a list bullet, a Catalan or unit dot", () => {
    expect(found("Sales 2016–2025", "• First point\n• Second point", "col·lecció and 5 N·m", "co-op - ok")).toEqual([])
  })

  it("quotes only the line around the mark when the text is long", () => {
    const long = `${"word ".repeat(30)}left — right ${"tail ".repeat(30)}`.trim()
    const [problem] = found(long)
    expect(problem!.words.length).toBeLessThan(110)
    expect(problem!.words).toContain("left — right")
  })

  it("names a middle dot between two words after a long run of spaces", () => {
    expect(found(`a${" ".repeat(5_000)}Cost \u00b7 Speed`)).toEqual([
      { code: "middle-dot", words: "Cost \u00b7 Speed", to: "Cost, Speed" },
    ])
  })

  it.each([
    ["a long run of spaces around the mark", `left${" ".repeat(3_000)}—${" ".repeat(3_000)}right`],
    ["a long run of accents after the mark", `left —${"́".repeat(3_000)} right`],
  ])("quotes a short line when the text holds %s", (_, chars) => {
    const [problem] = found(chars)
    expect(problem!.words.length).toBeLessThan(110)
    expect(problem!.words).toContain("—")
    expect(problem!.to.length).toBeLessThan(110)
  })

  it("does not name a mark the text held before the edit, such as a person's dash restyled by an agent", () => {
    const { fold, ids } = deckOf("Revenue grew — a person wrote this")
    expect(markProblems(fold, writesOf(fold, ids), fold)).toEqual([])
    const { fold: after } = deckOf("Revenue grew — a person wrote this, and — the agent added this")
    expect(markProblems(after, writesOf(after, ids), fold).map(({ code, count }) => [code, count])).toEqual([
      ["em-dash", 2],
    ])
  })
})
