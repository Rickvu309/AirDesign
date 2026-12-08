import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"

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
    ["two items", { items: [{ name: "A" }, { name: "B" }] }, /compare them side by side/],
    ["nine items", { items: Array.from({ length: 9 }, (_, at) => ({ name: `Team ${String(at)}` })) }, /named groups/],
    ["an item named twice", { items: [{ name: "A" }, { name: "B" }, { name: "A" }] }, /named "A"/],
  ])("refuses %s, naming the fix", (_, props, note) => {
    expect(refused({ ...desk, ...props })).toThrow(note)
  })
})
