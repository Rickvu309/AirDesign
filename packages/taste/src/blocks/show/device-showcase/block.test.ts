import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { sampleOf } from "../../../testing/samples.js"
import { drawnWith, noted } from "../../../testing/noted.js"

const estimate = doom.measureWith({})
const neutral = styles.find(({ id }) => id === "neutral")!.theme

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object, { theme = neutral, size = formats[0]!.size } = {}) {
  const tree = block("device-showcase", props, { theme, size })
  const box = (tree.props as { box: doom.Box }).box
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, x: 0, y: 0 } } }
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [placed] }] })
  const layers = new Map<string, Box>()
  const walk = (nodes: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of nodes) {
      const own = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      layers.set(doom.propOf(grown.doom.nodes.get(node.id as doom.NodeId), "name") ?? "", own)
      walk(node.children, own)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return { layers, problems: doom.layoutProblems(grown.doom, grown.slides, estimate, problemRules) }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return (error as Error).message
  }
  throw new Error(`device-showcase drew ${JSON.stringify(props)}`)
}

describe("the device showcase", () => {
  for (const format of formats)
    for (const { id, theme } of styles)
      it(`draws its defaults and its sample in ${id} / ${format.name} with no problems`, () => {
        expect(drawn({}, { theme, size: format.size }).problems).toEqual([])
        expect(drawn(sampleOf("device-showcase"), { theme, size: format.size }).problems).toEqual([])
      })

  it("shares the width between two screens as it does between three, at one scale", () => {
    const { layers } = drawn({ screens: [{ label: "Find the deck" }, { label: "Edit the slides" }] })
    const [one, two] = ["Find the deck", "Edit the slides"].map((label) => layers.get(`Screen: ${label}`)!)
    expect(one!.w).toBe(two!.w)
    expect(one!.h).toBe(two!.h)
    expect(two!.x + two!.w).toBeCloseTo(layers.get("Device showcase")!.x + layers.get("Device showcase")!.w, 0)
  })

  it.each(styles)(
    "draws every screen in one outline at one size, its label under it, in flow order, in $id",
    ({ theme }) => {
      const { layers } = drawn({ ...sampleOf("device-showcase"), device: "laptop" }, { theme })
      const screens = ["Find the deck", "Edit the slides", "Present the deck"].map((label) =>
        layers.get(`Screen: ${label}`)!,
      )
      expect(new Set(screens.map(({ w, h }) => `${String(w)}x${String(h)}`)).size).toBe(1)
      expect(new Set(screens.map(({ y }) => y)).size).toBe(1)
      expect(screens.map(({ x }) => x)).toEqual(screens.map(({ x }) => x).toSorted((a, b) => a - b))
      const label = layers.get("Screen: Find the deck label")!
      expect(label.y).toBeGreaterThanOrEqual(screens[0]!.y + screens[0]!.h)
      expect(label.x).toBe(screens[0]!.x)
    },
  )

  it("notes one screen and more than three, and draws them in two rows of one size until a label breaks", () => {
    const screens = (count: number) => Array.from({ length: count }, (_, at) => ({ label: `Step ${String(at + 1)}` }))
    expect(noted("device-showcase", { screens: screens(1) })).toEqual(
      drawnWith(["screens", "block-count", "use screenshot"]),
    )
    for (const count of [4, 5, 8])
      expect(noted("device-showcase", { screens: screens(count) })).toEqual(
        drawnWith(["screens", "block-count", `${String(count)} screens`]),
      )
    const { layers } = drawn({ screens: screens(5) })
    const boxes = screens(5).map(({ label }) => layers.get(`Screen: ${label}`)!)
    expect(new Set(boxes.map(({ w, h }) => `${w.toFixed(1)}x${h.toFixed(1)}`)).size).toBe(1)
    expect(new Set(boxes.map(({ y }) => y)).size).toBe(2)
    expect(refusal({ screens: screens(8).map(() => ({ label: "x".repeat(40) })) })).toMatch(/two lines/)
  })
})
