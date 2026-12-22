import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, problemRules, styles } from "../../../index.js"
import { sampleOf } from "../../../testing/samples.js"
import { drawnWith, noted } from "../../../testing/noted.js"

const estimate = doom.measureWith({})
const neutral = styles.find(({ id }) => id === "neutral")!.theme
const least = blocks().find(({ name }) => name === "team-grid")!.minimum.w

type Layer = {
  readonly box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
  readonly node: doom.Node
}

function drawn(props: object, { theme = neutral, size = formats[0]!.size, w = undefined as number | undefined } = {}) {
  const tree = block("team-grid", props, { theme, size, room: w === undefined ? {} : { w } })
  const box = (tree.props as { box: doom.Box }).box
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, x: 0, y: 0, w: w ?? box.w } } }
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [placed] }] })
  const layers = new Map<string, Layer>()
  const walk = (nodes: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of nodes) {
      const own = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      layers.set(doom.propOf(stored, "name") ?? "", { box: own, node: stored })
      walk(node.children, own)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return { layers, problems: doom.layoutProblems(grown.doom, grown.slides, estimate, problemRules) }
}

const crew = (count: number) =>
  Array.from({ length: count }, (_, at) => ({ name: `Person ${String(at + 1)}`, role: "Engineer" }))

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return (error as Error).message
  }
  throw new Error(`team-grid drew ${JSON.stringify(props)}`)
}

describe("the team grid", () => {
  for (const format of formats)
    for (const { id, theme } of styles)
      it(`draws its defaults and its sample in ${id} / ${format.name} with no problems, also at its minimum`, () => {
        expect(drawn({}, { theme, size: format.size }).problems).toEqual([])
        expect(drawn(sampleOf("team-grid"), { theme, size: format.size }).problems).toEqual([])
        expect(drawn(sampleOf("team-grid"), { theme, size: format.size, w: least }).problems).toEqual([])
      })

  it("shows every person as one circle of one size with the name, then the role, beneath", () => {
    const { layers } = drawn(sampleOf("team-grid"))
    const photos = ["Reid Wiseman", "Victor Glover", "Christina Koch", "Jeremy Hansen"].map((name) => {
      const photo = layers.get(`Person: ${name} photo`)!
      expect(doom.propOf(photo.node, "geometry")).toEqual({ kind: "ellipse" })
      expect(photo.box.y + photo.box.h).toBeLessThan(layers.get(`Person: ${name} name`)!.box.y)
      expect(layers.get(`Person: ${name} name`)!.box.y).toBeLessThan(layers.get(`Person: ${name} role`)!.box.y)
      return photo.box
    })
    expect(new Set(photos.map(({ w, h }) => `${String(w)}x${String(h)}`)).size).toBe(1)
    expect(new Set(photos.map(({ y }) => y)).size).toBe(1)
  })

  it("puts up to five people in one row and six to ten in two rows of smaller photos", () => {
    const five = drawn({ people: crew(5) }).layers
    expect(new Set([1, 5].map((n) => five.get(`Person: Person ${String(n)}`)!.box.y)).size).toBe(1)
    const eight = drawn({ people: crew(8) }).layers
    const tops = Array.from({ length: 8 }, (_, at) => eight.get(`Person: Person ${String(at + 1)}`)!.box.y)
    expect(new Set(tops).size).toBe(2)
    expect(eight.get("Person: Person 1 photo")!.box.h).toBeLessThan(five.get("Person: Person 1 photo")!.box.h)
  })

  it("refuses a person with no name", () => {
    expect(refusal({ people: [...crew(2), { role: "Pilot" }] })).toMatch(/give person 3 a name/)
  })

  it("notes one person, more than ten and a person with no role, and draws them", () => {
    expect(noted("team-grid", { people: crew(1) })).toEqual(drawnWith(["people", "block-count", "Use a profile"]))
    for (const count of [11, 16])
      expect(noted("team-grid", { people: crew(count) })).toEqual(
        drawnWith(["people", "block-count", `${String(count)} people`]),
      )
    expect(noted("team-grid", { people: [...crew(2), { name: "Sam Okafor" }] })).toEqual(
      drawnWith(["people.2.role", "block-form", "Sam Okafor has no role"]),
    )
  })
})
