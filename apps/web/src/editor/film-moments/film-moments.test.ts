import { describe, expect, it } from "vitest"
import { type Moment, namesIn, rowsOf } from "./happenings"
import { snapsOf } from "./moment-pull"

const moment = (kind: Moment["kind"], [start, end]: readonly [number, number], name: string, weight = 1): Moment => ({
  ...{ parts: [], at: start, seen: end, kind, name, weight, line: { start, end } },
})
const at = (beat: number) => beat * 50
const namedIn = (all: readonly Moment[], width: number) => {
  const rows = rowsOf(all, 50)
  const names = namesIn(rows, width, at)
  return rows.flatMap(({ index, words }) => (names.has(index) ? [words] : []))
}

describe("the words under a shot", () => {
  it("shows the ones that matter most where there is room, in the order they happen", () => {
    const all = [
      moment("moves", [0, 0.4], "Tree"),
      moment("pressed", [0.5, 1], "Save", 9),
      moment("comes", [4, 5], "List", 3),
      moment("moves", [5, 6], "Row"),
    ]
    expect(namedIn(all, 400)).toEqual(["Tree moves", "Save pressed", "List comes in", "Row moves"])
    expect(namedIn(all, 240)).toEqual(["Tree moves", "Save pressed", "List comes in"])
    expect(namedIn(all, 40)).toEqual([])
  })

  it("quotes short words, takes Aira's letter off a name, and says nothing about a thing without either", () => {
    const quoted = { ...moment("counts", [0, 1], "Hours"), said: "8  hours" }
    const long = { ...moment("comes", [3, 4], "Headline B"), said: "Know where the shade falls before you plant" }
    const { name: _, ...nameless } = moment("moves", [7, 8], "")
    expect(namedIn([quoted, long, nameless], 900)).toEqual(["“8 hours” counts", "Headline comes in"])
    expect(namedIn([moment("moves", [0, 1], "g1")], 900)).toEqual(["Moves"])
  })

  it("says what many things do and what one thing does", () => {
    const said = ["Tomato hours", "Total", "List of cards", "Status", "Canvas"].map((name) =>
      rowsOf([moment("changes", [0, 1], name)], 50).map(({ words }) => words),
    )
    expect(said.flat()).toEqual([
      "Tomato hours change",
      "Total changes",
      "List of cards changes",
      "Status changes",
      "Canvas changes",
    ])
  })

  it("gives letters that are twice as wide twice the room", () => {
    const wide = [moment("moves", [0, 1], "新しいカード")]
    expect(namedIn(wide, 120)).toHaveLength(1)
    expect(namedIn(wide, 90)).toEqual([])
  })
})

it("puts what runs at the same time into a second row, and never needs a third", () => {
  const all = [
    moment("moves", [0.5, 4.5], "Tree", 3),
    moment("counts", [1.4, 3.2], "Tomato hours", 2),
    moment("counts", [2.8, 4.6], "Lettuce hours", 2),
    moment("changes", [1.5, 3], "Bean hours", 0.5),
    moment("closer", [5.2, 6.8], "Tomato bed", 0),
  ]
  expect(rowsOf(all, 50).map(({ words, row }) => [words, row])).toEqual([
    ["Tree moves", 0],
    ["Tomato hours count", 1],
    ["Lettuce hours count", 1],
    ["Closer on Tomato bed", 0],
  ])
  expect(namedIn(all, 600)).toEqual(["Tree moves", "Tomato hours count", "Closer on Tomato bed"])
})

it("catches a pulled moment on the beat of the whole video, on the end of another, and where it was", () => {
  const [list, own] = [moment("comes", [1, 2.1], "List"), moment("comes", [4.3, 5], "Card")]
  const [rows, limit] = [rowsOf([list], 50), { least: -4, most: 4, stops: ["start", "end"] as const }]
  const snapped = snapsOf(own, "by", { rows, from: 0.5, pixels: 40 })
  expect(4.3 + snapped(1.15, limit)).toBeCloseTo(5.5)
  expect(4.3 + snapped(-2.3, limit)).toBeCloseTo(2.1)
  expect(snapped(0.06, limit)).toBe(0)
  expect(snapped(0.8, limit)).toBe(0.8)
  expect(snapped(1.15, { ...limit, most: 1.17 })).toBe(1.15)
})
