import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const estimate = doom.measureWith({})
const { theme } = styles.find(({ id }) => id === "consulting")!
const { size } = formats[0]!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object) {
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [block("cycle", props, { theme, size })] }] })
  const boxes = new Map<string, Box>()
  const nodes = new Map<string, doom.Node>()
  const walk = (resolved: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of resolved) {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      boxes.set(doom.propOf(stored, "name") ?? "", box)
      nodes.set(doom.propOf(stored, "name") ?? "", stored)
      walk(node.children, box)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  const middle = (name: string) => ({
    x: boxes.get(name)!.x + boxes.get(name)!.w / 2,
    y: boxes.get(name)!.y + boxes.get(name)!.h / 2,
  })
  return {
    middle,
    box: (name: string) => boxes.get(name)!,
    line: (name: string) => doom.propOf(nodes.get(name), "geometry"),
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const pdsa = ["Plan a change", "Do the test", "Study the results", "Act on the lessons"]

describe("cycle", () => {
  it("runs four steps clockwise around a hub, top, right, bottom, left", () => {
    const loop = drawn({ steps: pdsa, hub: "Improvement cycle" })
    const hub = loop.middle("Hub")
    const [top, right, bottom, left] = pdsa.map((step) => loop.middle(step))
    expect(top!.y).toBeLessThan(hub.y)
    expect(right!.x).toBeGreaterThan(hub.x)
    expect(bottom!.y).toBeGreaterThan(hub.y)
    expect(left!.x).toBeLessThan(hub.x)
    expect(loop.problems()).toEqual([])
  })

  it("closes the loop with one curved arrow from each step to the next, the last back to the first", () => {
    const loop = drawn({ steps: pdsa, hub: "" })
    const sites = pdsa.map((step, at) => {
      const geometry = loop.line(`${step} to ${pdsa[(at + 1) % pdsa.length]!}`)
      expect(geometry?.kind === "line" && geometry.route).toBe("curve")
      expect(geometry?.kind === "line" && geometry.arrows).toEqual(["none", "triangle"])
      return geometry?.kind === "line" && "site" in geometry.start && "site" in geometry.end
        ? `${geometry.start.site}${geometry.end.site}`
        : ""
    })
    expect(sites).toEqual(["rt", "br", "lb", "tl"])
  })

  it("gives every step the same size", () => {
    const loop = drawn({ steps: [...pdsa, "Share what changed"], hub: "Improvement cycle" })
    const sizes = new Set([...pdsa, "Share what changed"].map((step) => `${loop.box(step).w}x${loop.box(step).h}`))
    expect(sizes.size).toBe(1)
  })

  it.each([3, 5, 6, 7, 8, 9, 10])("lays %i steps around the loop without a problem", (count) => {
    const steps = Array.from({ length: count }, (_, at) => `Step ${String(at + 1)}`)
    expect(drawn({ steps, hub: "Loop" }).problems()).toEqual([])
  })

  const refused = (props: object) => () => block("cycle", props, { theme, size })

  it.each([
    ["two steps", { steps: pdsa.slice(0, 2) }, /a pair, not a cycle/],
    ["a hub that repeats a step", { steps: pdsa, hub: "Do the test" }, /hub names the loop/],
  ])("refuses %s", (_, props, message) => {
    expect(refused(props)).toThrow(message)
  })
})

it.each([
  [
    "eleven steps",
    { steps: Array.from({ length: 11 }, (_, at) => `Step ${String(at + 1)}`) },
    { field: "steps", code: "block-count", note: /11 steps are more than the 10 .* phases/ },
  ],
  [
    "fourteen steps",
    { steps: Array.from({ length: 14 }, (_, at) => `Step ${String(at + 1)}`) },
    { field: "steps", code: "block-count", note: /14 steps/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("cycle", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("cycle", {}).notes).toEqual([])
  expect(
    notedDraw("cycle", { steps: Array.from({ length: 40 }, (_, at) => `Step ${String(at + 1)}`) }).refused,
  ).toMatch(/^box: .*px/)
})
