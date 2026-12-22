import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { block } from "../../../catalog/index.js"
import { lineProblems } from "../../../line-problems.js"
import { problemRules } from "../../../problem-rules.js"
import { styles } from "../../../variables/index.js"
import { containerPoster } from "../../../testing/container-poster.js"
import type { Layer } from "../../../testing/layers.js"
import { containerView } from "./testing/measure.js"
import { formats } from "../../../variables/index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const measure = doom.measureWith({})
const wide = formats.find(({ name }) => name === "wide")!.size

function drawn(props: Record<string, unknown>, theme: (typeof styles)[number]["theme"]) {
  const tree = block("container-view", props, { theme, size: wide })
  const grown = doom.doomFromTree({ theme, size: wide, slides: [{ children: [tree] }] })
  const slide = grown.slides[0]!
  const layers = doom.resolveSlide(grown.doom, slide, measure)
  const root = doom.readNodeId(layers[0]!.id)!
  const lines = layers[0]!.children.flatMap(({ geometry }) => (geometry?.kind === "line" ? [geometry] : []))
  const crossings = lineProblems(grown.doom, layers, "slide").reduce(
    (count, problem) => count + (problem.code === "line-crossing" ? problem.count : 0),
    0,
  )
  const flat = (nodes: readonly doom.Resolved[], at: doom.Point, parent?: string): Layer[] =>
    nodes.flatMap((node) => {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)
      const geometry = doom.propOf(stored, "geometry")
      const ends =
        geometry?.kind === "line" && "node" in geometry.start && "node" in geometry.end
          ? { ends: [geometry.start.node, geometry.end.node] as const }
          : {}
      const layer = {
        id: node.id,
        name: doom.propOf(stored, "name") ?? "",
        parent,
        box,
        dash: node.stroke?.dash,
        ...ends,
      }
      return [layer as Layer, ...flat(node.children, box, node.id)]
    })
  return {
    layers: flat(layers, { x: 0, y: 0 }),
    form: doom.propOf(grown.doom.nodes.get(root), "origin")?.form,
    problems: [
      ...doom.slideLayoutProblems(grown.doom, slide, layers, measure, problemRules),
      ...lineProblems(grown.doom, layers),
    ],
    lines,
    crossings,
    words: [...grown.doom.nodes.values()].map((node) => doom.propOf(node, "text")?.chars ?? ""),
  }
}

const deck = { theme: styles[0]!.theme, size: wide }

describe("container-view poster", () => {
  it.each(styles.map(({ id, theme }) => [id, theme] as const))(
    "draws nine containers on 16:9 with no problem in %s",
    (_, theme) => {
      const { problems, lines, crossings, form, words } = drawn(containerPoster, theme)
      expect(form).toBe("poster")
      expect(problems).toEqual([])
      expect(crossings).toBe(0)
      for (const line of lines) expect(line.points.length).toBeLessThanOrEqual(4)
      expect(words.filter((text) => /^[A-Z][A-Z ]*(?:, [A-Z. ]+)*\n/u.test(text))).toEqual([])
      expect(words.filter((text) => /[[\]]/u.test(text))).toEqual([])
    },
  )

  it("keeps its part gaps and zone inset in the card's measured range", () => {
    const { layers } = drawn(containerPoster, deck.theme)
    const gaps = containerView["container-view-part-gap"](layers)
    const insets = containerView["container-view-zone-inset"](layers)
    expect(gaps.length).toBeGreaterThan(0)
    expect(insets.length).toBe(1)
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(77)
    expect(Math.max(...gaps)).toBeLessThanOrEqual(271)
    expect(Math.min(...insets)).toBeGreaterThanOrEqual(9)
    expect(Math.max(...insets)).toBeLessThanOrEqual(25)
  })

  it("gives the cards in each row one height and every line at most two bends", () => {
    for (const { theme } of styles) {
      const { layers, lines } = drawn(containerPoster, theme)
      const cards = layers.filter(({ name }) => containerPoster.elements.some((part) => part.name === name))
      expect(cards.length).toBe(12)
      for (const { box } of cards) {
        const row = cards.filter((card) => Math.round(card.box.y) === Math.round(box.y))
        expect(row.every((card) => Math.round(card.box.h) === Math.round(box.h))).toBe(true)
      }
      for (const line of lines) expect(line.points.length).toBeLessThanOrEqual(3)
    }
  })

  it("moves past six containers to the poster under size auto", () => {
    expect(drawn({ ...containerPoster, size: "auto" }, deck.theme).form).toBe("poster")
    const slide = notedDraw("container-view", { ...containerPoster, size: "slide" })
    expect(slide.notes[0]).toMatchObject({ code: "block-count", note: expect.stringContaining("Use size poster") })
    expect(slide.refused).toMatch(/^box: .*px of height/)
  })

  it("keeps the default on the slide", () => {
    expect(drawn({}, deck.theme).form).toBeUndefined()
  })

  it("notes a tenth container and refuses it by its height", () => {
    const elements = [
      ...containerPoster.elements,
      { name: "Audit log", layer: "Harbourline", type: "Database", technology: "S3", does: "Holds events" },
    ]
    const drawn = notedDraw("container-view", { ...containerPoster, elements })
    expect(drawn.notes.at(-1)).toMatchObject({
      field: "elements",
      note: expect.stringContaining("10 containers are more than the 9 a poster"),
    })
    expect(drawn.refused).toMatch(/px and the poster holds/)
  })

  it("notes a system with no person or external system and draws it", () => {
    const part = (name: string) => ({ name, layer: "Shop", type: "Container", technology: "Go", does: "Does work" })
    const drawn = notedDraw("container-view", {
      zones: [{ name: "Shop", icon: "" }],
      elements: [part("Web app"), part("Order store")],
      links: [{ from: "Web app", to: "Order store", says: "Saves orders", over: "SQL" }],
      path: [],
    })
    expect(drawn).toMatchObject({ refused: undefined, problems: [] })
    expect(drawn.notes).toEqual([
      { field: "elements", code: "block-form", note: expect.stringContaining("no person or external system") },
    ])
  })
})
