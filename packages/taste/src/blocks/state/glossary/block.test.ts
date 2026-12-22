import { describe, expect, it } from "vitest"

import { block, formats, styles } from "../../../index.js"
import { drawnNotes, noted, saysOf } from "../../../testing/drawn-notes.js"

const { theme } = styles[0]!
const { size } = formats[0]!
const draw = (props: object) => () => block("glossary", props, { theme, size })

describe("glossary", () => {
  it("adds no note to its own sample", () => {
    expect(drawnNotes("glossary", {}).notes).toEqual([])
  })

  it.each([
    [
      "one term",
      {
        entries: Array.from({ length: 1 }, (_, at) => ({
          term: `Term ${String(at)}`,
          meaning: "Estimated time of arrival",
        })),
      },
      [noted("entries", "block-count", "definition")],
    ],
    [
      "ten terms",
      {
        entries: Array.from({ length: 10 }, (_, at) => ({
          term: `Term ${String(at)}`,
          meaning: "A gate scan that records the arrival.",
        })),
      },
      [noted("entries", "block-count", "10 terms")],
    ],
    [
      "twenty abbreviations",
      {
        format: "abbreviations",
        entries: Array.from({ length: 20 }, (_, at) => ({
          term: `Term ${String(at)}`,
          meaning: "Estimated time of arrival",
        })),
      },
      [noted("entries", "block-count", "20 abbreviations")],
    ],
    [
      "a meaning past twenty words",
      {
        entries: [
          { term: "ETA", meaning: "word ".repeat(30).trim() },
          { term: "ETD", meaning: "Departure" },
        ],
      },
      [noted("entries.0.meaning", "block-words", "30 words")],
    ],
    [
      "an expansion past six words",
      {
        format: "abbreviations",
        entries: [
          { term: "ETA", meaning: "The time a truck should reach its gate" },
          { term: "ETD", meaning: "Departure" },
        ],
      },
      [noted("entries.0.meaning", "block-words", "8 words")],
    ],
  ])("notes %s and draws it", (_, props, expected) => {
    const { notes, problems } = drawnNotes("glossary", props)
    expect(saysOf(notes, expected)).toEqual(expected)
    expect(problems).toEqual([])
  })

  it.each([
    ["no terms", { entries: [] }, /at least one term/],
    ["an entry with no term", { entries: [{ term: " ", meaning: "Arrival" }] }, /every entry a term/],
    [
      "thirty terms, only for their height",
      {
        entries: Array.from({ length: 30 }, (_, at) => ({
          term: `Term ${String(at)}`,
          meaning: "A gate scan that records the arrival.",
        })),
      },
      /needs \d+ px of height/,
    ],
  ])("refuses %s", (_, props, message) => {
    expect(draw(props)).toThrow(message)
  })

  it("sets more than eight terms in two columns, in alphabetical order down then across", () => {
    const entries = ["Dock", "Bay", "Arrival", "Cutoff", "Gate", "Slot", "Hub", "Load", "Route"]
    const { chart } = drawnNotes("glossary", {
      entries: entries.map((term) => ({ term, meaning: "A word used here." })),
    })
    expect(chart.at("Later terms").x).toBeGreaterThan(chart.at("First terms").x + chart.at("First terms").w)
    expect(chart.at("Entry: Gate").y).toBeGreaterThan(chart.at("Entry: Arrival").y)
    expect(chart.at("Entry: Hub").y).toBe(chart.at("Entry: Arrival").y)
  })
})
