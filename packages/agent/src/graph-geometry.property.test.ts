import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import fc from "fast-check"
import { expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
type Named = Readonly<Record<string, Rect>>

type Planned = {
  readonly boxes: readonly unknown[]
  readonly lines: readonly { readonly from: string; readonly to: string; readonly text: string }[]
  readonly groups: readonly { readonly id: string; readonly holds: readonly string[] }[]
}

const estimate = doom.measureWith({})
const area = { x: 80, y: 200, w: 1760, h: 820 }
const words = ["", "", "ok", "place order", "3 passages", "reminder,\ndays 2 and 5", "có chỗ trống"]

const plan = fc
  .record({
    sizes: fc.array(fc.record({ w: fc.integer({ min: 90, max: 340 }), h: fc.integer({ min: 50, max: 260 }) }), {
      minLength: 2,
      maxLength: 8,
    }),
    links: fc.array(fc.tuple(fc.nat(7), fc.nat(7), fc.constantFrom(...words)), { minLength: 1, maxLength: 10 }),
    nested: fc.constantFrom(0, 1, 2),
    fixed: fc.boolean(),
  })
  .map(({ sizes, links, nested, fixed }) => {
    const boxes = sizes.map((size, at) => ({
      id: `b${String(at)}`,
      ...size,
      ...(fixed && at % 2 === 0 ? { x: 100 + (at / 2) * 420, y: 260 + (at % 4) * 90 } : {}),
    }))
    const seen = new Set<string>()
    const lines = links.flatMap(([a, b, text]) => {
      const [from, to] = [`b${String(a % sizes.length)}`, `b${String(b % sizes.length)}`]
      if (from === to || seen.has(`${from} ${to}`)) return []
      seen.add(`${from} ${to}`)
      return [{ from, to, text }]
    })
    const inner = { id: "inner", holds: ["b1", "b2"], title: { w: 120, h: 30 } }
    const groups =
      nested === 0 || sizes.length < 4 ? [] : nested === 1 ? [inner] : [inner, { id: "outer", holds: ["inner", "b3"] }]
    return { boxes, lines, groups }
  })

const script = ({ boxes, lines, groups }: Planned) => `
  const slide = insert({ kind: "slide" })
  const said = ${JSON.stringify(lines.map(({ text }) => text))}
  const measured = said.map((text) => {
    if (text === "") return {}
    const id = insert({ parent: slide, kind: "text", textStyle: "caption", text, resize: "widthAndHeight", box: { x: 0, y: 0, w: 10, h: 10 } })
    const { w, h } = get({ target: id }).box
    remove({ target: id })
    return { label: { w, h } }
  })
  const plan = graphGeometry({
    box: ${JSON.stringify(area)},
    boxes: ${JSON.stringify(boxes)},
    groups: ${JSON.stringify(groups)},
    lines: ${JSON.stringify(lines.map(({ from, to }) => ({ from, to })))}.map((line, at) => ({ ...line, ...measured[at] })),
  })
  const layers = {}
  for (const [name, box] of [...Object.entries(plan.groups), ...Object.entries(plan.boxes)])
    layers[name] = insert({ parent: slide, kind: "shape", shape: "rect", box })
  const drawn = plan.lines.map(({ from, to, ...line }, at) => insert({
    parent: slide, kind: "line", ...line,
    from: { ...from, layer: layers[from.layer] }, to: { ...to, layer: layers[to.layer] },
    ...(said[at] === "" ? {} : { text: said[at], textStyle: "caption" }),
  }))
  ;({ slide, drawn, boxes: plan.boxes, groups: plan.groups, titles: plan.titles })
`

const meet = (a: Rect, b: Rect) =>
  a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01
const within = (a: Rect, b: Rect) =>
  a.x >= b.x - 0.01 && a.y >= b.y - 0.01 && a.x + a.w <= b.x + b.w + 0.01 && a.y + a.h <= b.y + b.h + 0.01
const thick = (points: readonly { readonly x: number; readonly y: number }[]): readonly Rect[] =>
  points.slice(1).map((to, at) => {
    const from = points[at]!
    return {
      x: Math.min(from.x, to.x) - 1,
      y: Math.min(from.y, to.y) - 1,
      w: Math.abs(from.x - to.x) + 2,
      h: Math.abs(from.y - to.y) + 2,
    }
  })
const alike = (a: Rect, b: Rect) => a.w > a.h === b.w > b.h

it("draws every random graph with nothing crossed, covered or outside its box, or says what to change", async () => {
  let landed = 0
  await fc.assert(
    fc.asyncProperty(plan, async (graph) => {
      const decks = memoryDecks(
        () => doom.doomFromTree({ theme: testTheme, slides: [{ name: "One", children: [] }] }).doom,
      )
      const host: DeckHost = { ...decks, measure: async () => ({ measure: estimate, missing: new Map() }) }
      const session: Session = { agent: "graph", mint: () => "minted", once: "make" }
      const deck = (
        (await callTool("airdesign_execute", { script: "createDeck()" }, session, host)).fields as { deck: string }
      ).deck
      session.once = "draw"
      const { ok, fields } = await callTool("airdesign_execute", { deck, script: script(graph) }, session, host)
      if (!ok) {
        expect(fields["note"]).toMatch(/Take|Move|Leave|Line up|Shorten/)
        return
      }
      landed += 1
      const { slide, drawn, boxes, groups, titles } = fields["result"] as {
        slide: doom.NodeId
        drawn: readonly doom.NodeId[]
        boxes: Named
        groups: Named
        titles: Named
      }
      const solid = [
        ...Object.entries(boxes),
        ...Object.entries(titles).map(([id, rect]) => [`title ${id}`, rect] as const),
      ]
      for (const [, rect] of [...solid, ...Object.entries(groups)]) expect(within(rect, area)).toBe(true)
      solid.forEach(([, one], at) => solid.slice(at + 1).forEach(([, two]) => expect(meet(one, two)).toBe(false)))
      const holds = (group: string, id: string): boolean =>
        graph.groups.find((each) => each.id === group)?.holds.some((held) => held === id || holds(held, id)) ?? false
      for (const [group, around] of Object.entries(groups))
        for (const [id, rect] of Object.entries(boxes))
          expect(holds(group, id) ? within(rect, around) : !meet(rect, around)).toBe(true)
      const layers = doom.resolveSlide(decks.decks.get(deck as never)!, slide, estimate)
      const routes = drawn.map((id) => {
        const line = layers.find((layer) => layer.id === id)!
        const geometry = line.geometry
        if (geometry?.kind !== "line") throw new Error("a line resolves to a line")
        const { x, y } = line.box
        const plate = geometry.label && { ...geometry.label, x: geometry.label.x + x, y: geometry.label.y + y }
        const points = geometry.points.map((point) => ({ x: point.x + x, y: point.y + y }))
        return { legs: thick(points), plate, points }
      })
      routes.forEach(({ legs, plate, points }, at) => {
        const { from, to } = graph.lines[at]!
        expect(points.length).toBeLessThanOrEqual(4)
        for (const [id, end] of [
          [from, points[0]!],
          [to, points.at(-1)!],
        ] as const) {
          const { x, y, w, h } = { ...boxes, ...groups }[id]!
          const corner = (one: number, two: number) => Math.abs(end.x - one) < 11 && Math.abs(end.y - two) < 11
          expect([corner(x, y), corner(x + w, y), corner(x, y + h), corner(x + w, y + h)]).not.toContain(true)
        }
        for (const leg of legs) expect(within(leg, area)).toBe(true)
        for (const [id, rect] of solid) {
          const own = id === from || id === to
          const inner = { x: rect.x + 2, y: rect.y + 2, w: rect.w - 4, h: rect.h - 4 }
          for (const leg of legs) expect(meet(leg, own ? inner : rect), `${from} ${to} through ${id}`).toBe(false)
          if (plate !== undefined) expect(meet(plate, rect), `label of ${from} ${to} on ${id}`).toBe(false)
        }
        routes.forEach((other, index) => {
          if (index === at) return
          if (plate !== undefined) for (const leg of other.legs) expect(meet(plate, leg)).toBe(false)
          if (plate !== undefined && other.plate !== undefined) expect(meet(plate, other.plate)).toBe(false)
          for (const leg of legs) for (const far of other.legs) if (alike(leg, far)) expect(meet(leg, far)).toBe(false)
        })
      })
    }),
    { numRuns: 40 },
  )
  expect(landed).toBeGreaterThan(25)
}, 60_000)
