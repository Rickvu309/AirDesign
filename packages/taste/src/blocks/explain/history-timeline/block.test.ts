import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, style, styles } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const estimate = doom.measureWith({})
const { minimum } = blocks().find(({ name }) => name === "history-timeline")!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object, look = "consulting", format = formats[0]!, room: { w?: number } = {}) {
  const { theme } = style(look)!
  const tree = block("history-timeline", props, { theme, size: format.size, room })
  const box = (tree.props as { box: doom.Box }).box
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, x: 0, y: 0, ...room } } }
  const grown = doom.doomFromTree({ theme, size: format.size, slides: [{ children: [placed] }] })
  const boxes = new Map<string, Box>()
  const nodes = new Map<string, doom.Node>()
  const walk = (resolved: readonly doom.Resolved[], from: { readonly x: number; readonly y: number }) => {
    for (const node of resolved) {
      const own = { x: from.x + node.box.x, y: from.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      const name = doom.propOf(stored, "name") ?? ""
      boxes.set(name, own)
      nodes.set(name, stored)
      walk(node.children, own)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return {
    box: (name: string) => boxes.get(name),
    words: (name: string) => {
      const node = nodes.get(name)
      return node === undefined ? undefined : doom.propOf(node, "text")?.chars
    },
    problems: doom.layoutProblems(grown.doom, grown.slides, estimate, problemRules),
  }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`history timeline drew ${JSON.stringify(props)}`)
}

const events = [
  "First store opens in Oslo",
  "Online orders launch",
  "Swedish stores open",
  "Home delivery starts in 20 cities",
  "Loyalty app launches",
]
const years = [2012, 2015, 2018, 2020, 2023]
const event = (date: string, name: string) => ({ date, event: name, change: `${name} changed things` })
const centre = ({ x, w }: Box) => x + w / 2

describe("the history timeline", () => {
  for (const format of formats)
    for (const { id } of styles)
      it(`draws in ${id} / ${format.name} with no problems at its own size and at its minimum`, () => {
        expect(drawn({}, id, format).problems).toEqual([])
        expect(drawn({}, id, format, minimum).problems).toEqual([])
      })

  it("places the events on one line in date order, in proportion to elapsed time, ending at today", () => {
    const line = drawn({})
    const marks = events.map((name) => centre(line.box(`Marker: ${name}`)!))
    const axis = line.box("Axis")!
    const perYear = axis.w / (2026 - 2012)
    for (const [at, x] of marks.entries())
      if (at > 0) expect(x - axis.x).toBeCloseTo((years[at]! - years[0]!) * perYear, 0)
    expect(axis.x).toBeCloseTo(line.box("Marker: First store opens in Oslo")!.x, 0)
    expect(line.words("Now: Today")).toBe("Today")
    expect(line.words("Date: Today")).toBe("2026")
    const today = line.box("Date: Today")!
    expect(today.x + today.w).toBeCloseTo(axis.x + axis.w, 0)
  })

  it("dates every event at its marker and says what changed there", () => {
    const line = drawn({})
    expect(events.map((name) => line.words(`Date: ${name}`))).toEqual(years.map(String))
    expect(line.words("Change: Online orders launch")).toBe("Online share reaches 6%")
    for (const name of events.slice(1, -1))
      expect(centre(line.box(`Date: ${name}`)!)).toBeCloseTo(centre(line.box(`Marker: ${name}`)!), 0)
  })

  it("reads periods: a quarter, a month and a decade, each written as the period", () => {
    const line = drawn({
      events: [event("1990s", "Founded"), event("2008-Q2", "Listed"), event("2019-03", "Merged")],
      today: "2026-11",
    })
    expect(["Founded", "Listed", "Merged"].map((name) => line.words(`Date: ${name}`))).toEqual([
      "1990s",
      "Q2 2008",
      "Mar 2019",
    ])
    expect(line.words("Date: Today")).toBe("Nov 2026")
  })

  it("refuses an event after today, events out of order and a guessed date, with the card's advice", () => {
    const later = refusal({ events: [event("2019", "A"), event("2022", "B"), event("2027", "C")], today: "2026" })
    expect(later.field).toBe("events")
    expect(later.message).toContain("use a timeline for past and planned events")
    expect(refusal({ events: [event("2019", "A"), event("2018", "B"), event("2020", "C")] }).message).toContain(
      "date order",
    )
    expect(refusal({ events: [event("May 5th", "A"), event("2018", "B"), event("2020", "C")] }).message).toContain(
      "the period it falls in",
    )
    expect(refusal({ today: "" }).field).toBe("today")
    expect(
      refusal({ events: [{ date: "2019", event: "A", change: "" }, event("2020", "B"), event("2021", "C")] }).message,
    ).toContain("what changed")
  })
})

it.each([
  [
    "two events",
    {
      today: "2026",
      events: Array.from({ length: 2 }, (_, at) => ({
        date: String(2024 + at),
        event: `Event ${String(at + 1)}`,
        change: "Up 4%",
      })),
    },
    { field: "events", code: "block-count", note: /two events are thin .* before and after/ },
  ],
  [
    "thirteen events",
    {
      today: "2026",
      events: Array.from({ length: 13 }, (_, at) => ({
        date: String(2013 + at),
        event: `Event ${String(at + 1)}`,
        change: "Up 4%",
      })),
    },
    { field: "events", code: "block-count", note: /13 events are more than the 12 .* eras/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("history-timeline", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("history-timeline", {}).notes).toEqual([])
  expect(
    notedDraw("history-timeline", {
      today: "2026",
      events: Array.from({ length: 40 }, (_, at) => ({
        date: String(1986 + at),
        event: `Event ${String(at + 1)}`,
        change: "Up 4%",
      })),
    }).refused,
  ).toMatch(/^(box|events): /)
})
