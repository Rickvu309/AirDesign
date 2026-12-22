import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { sampleOf } from "../../../testing/samples.js"
import { drawnWith, noted } from "../../../testing/noted.js"

const estimate = doom.measureWith({})
const neutral = styles.find(({ id }) => id === "neutral")!.theme

type Layer = {
  readonly box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
  readonly node: doom.Node
}

function drawn(props: object, { theme = neutral, size = formats[0]!.size } = {}) {
  const tree = block("video", props, { theme, size })
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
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

describe("the video", () => {
  for (const format of formats)
    for (const { id, theme } of styles)
      it(`draws its defaults and its sample in ${id} / ${format.name} with no problems`, () => {
        expect(drawn({}, { theme, size: format.size }).problems).toEqual([])
        expect(drawn(sampleOf("video"), { theme, size: format.size }).problems).toEqual([])
      })

  it.each(formats)(
    "draws one 16:9 frame across most of the $name slide, the play mark at its centre and the caption with the length beneath",
    ({ size }) => {
      const { layers } = drawn(sampleOf("video"), { size })
      const frame = layers.get("Frame")!.box
      const play = layers.get("Frame play")!.box
      expect(frame.w / frame.h).toBeCloseTo(16 / 9, 2)
      expect(frame.w / size.w).toBeGreaterThan(0.72)
      expect(play.x + play.w / 2).toBeCloseTo(frame.x + frame.w / 2, 0)
      expect(play.y + play.h / 2).toBeCloseTo(frame.y + frame.h / 2, 0)
      expect(doom.propOf(layers.get("Frame poster")!.node, "role")).toBe("picture")
      expect(doom.propOf(layers.get("Frame play glyph")!.node, "geometry")).toMatchObject({
        kind: "path",
        d: "M0.385 0.3 L0.731 0.5 L0.385 0.7 Z",
      })
      const caption = layers.get("Caption")!
      expect(caption.box.y).toBeGreaterThanOrEqual(frame.y + frame.h)
      expect(doom.propOf(caption.node, "text")?.chars).toMatch(/\u00a0\(2:06\)$/)
      expect(doom.propOf(layers.get("Frame")!.node, "link")).toMatch(/^https:\/\/images\.nasa\.gov\//)
    },
  )

  it("notes a length that is not minutes and seconds, and prints it as given", () => {
    expect(noted("video", { length: "two minutes" })).toEqual(drawnWith(["length", "block-form", "such as 2:06"]))
    expect(doom.propOf(drawn({ length: "two minutes" }).layers.get("Caption")!.node, "text")?.chars).toMatch(
      /\(two minutes\)$/,
    )
  })

  it("reports an insecure clip address or a poster without an asset hash at its field", () => {
    expect(() => drawn({ video: "http://example.com/clip.mp4" })).toThrow(expect.objectContaining({ field: "video" }))
    expect(() => drawn({ poster: "https://example.com/clip.png" })).toThrow(
      expect.objectContaining({ field: "poster" }),
    )
  })
})
