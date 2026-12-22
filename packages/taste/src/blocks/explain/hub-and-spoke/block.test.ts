import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const estimate = doom.measureWith({})
const { theme } = styles.find(({ id }) => id === "consulting")!
const { size } = formats[0]!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object) {
  const grown = doom.doomFromTree({
    theme,
    size,
    slides: [{ children: [block("hub-and-spoke", props, { theme, size })] }],
  })
  const boxes = new Map<string, Box>()
  const walk = (resolved: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of resolved) {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      boxes.set(doom.propOf(grown.doom.nodes.get(node.id as doom.NodeId)!, "name") ?? "", box)
      walk(node.children, box)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return {
    box: (name: string) => boxes.get(name)!,
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const desk = {
  hub: "Shared service desk",
  detail: "",
  items: [
    { name: "Payroll" },
    { name: "IT support" },
    { name: "Facilities" },
    { name: "Procurement" },
    { name: "Travel" },
  ],
}

describe("hub-and-spoke", () => {
  it("sets a round hub larger than its items between two columns of equal items, one spoke to each", () => {
    const hub = drawn(desk)
    const centre = hub.box("Hub")
    expect(centre.w).toBe(centre.h)
    const items = desk.items.map(({ name }) => hub.box(`Item: ${name}`))
    expect(new Set(items.map(({ w }) => w)).size).toBe(1)
    expect(centre.w).toBeGreaterThan(items[0]!.w)
    expect(items.slice(0, 3).every(({ x }) => x < centre.x)).toBe(true)
    expect(items.slice(3).every(({ x }) => x > centre.x)).toBe(true)
    for (const { name } of desk.items) expect(hub.box(`Spoke: ${name}`)).toBeDefined()
    expect(hub.problems()).toEqual([])
  })

  it("draws its default without a problem", () => {
    const drawing = drawn({})
    const hub = drawing.box("Hub")
    const port = (name: string) => drawing.box(`Hub port: ${name}`)
    for (const [left, right] of [
      ["Marketing", "Finance"],
      ["Sales", "Stores"],
      ["Service", "Logistics"],
    ] as const) {
      expect(port(left).y).toBeCloseTo(port(right).y)
      expect(port(left).x + port(right).x).toBeCloseTo(2 * hub.x + hub.w)
    }
    expect(port("Marketing").y).toBeLessThan(port("Sales").y)
    expect(port("Service").y).toBeGreaterThan(port("Sales").y)
    expect(drawing.problems()).toEqual([])
  })

  const refused = (props: object) => () => block("hub-and-spoke", props, { theme, size })

  it.each([
    ["no hub", { hub: " " }, /name what the items share/],
    ["an item named twice", { items: [{ name: "A" }, { name: "B" }, { name: "A" }] }, /named "A"/],
  ])("refuses %s, naming the fix", (_, props, note) => {
    expect(refused({ ...desk, ...props })).toThrow(note)
  })
})

it.each([
  [
    "two items",
    { items: Array.from({ length: 2 }, (_, at) => ({ name: `Item ${String(at + 1)}`, detail: "Does one thing" })) },
    { field: "items", code: "block-count", note: /side by side/ },
  ],
  [
    "ten items",
    { items: Array.from({ length: 10 }, (_, at) => ({ name: `Item ${String(at + 1)}`, detail: "Does one thing" })) },
    { field: "items", code: "block-count", note: /10 items are more than the 8 .* named groups/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("hub-and-spoke", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("hub-and-spoke", {}).notes).toEqual([])
  expect(
    notedDraw("hub-and-spoke", {
      items: Array.from({ length: 16 }, (_, at) => ({ name: `Item ${String(at + 1)}`, detail: "Does one thing" })),
    }).refused,
  ).toMatch(/^box: .*px/)
})
