import { describe, expect, it } from "vitest"

import { propOf, doomFromTree } from "@airdesign/doom"
import { block, formats, styles } from "./index.js"
import { sampleOf } from "./testing/samples.js"
import { layersOf } from "./testing/layers.js"

const { theme } = styles[0]!
const format = formats[0]!
const context = { theme, size: format.size }

describe("picture evidence blocks", () => {
  it("links the document's highlighted passage to its enlargement", () => {
    const layers = layersOf("document-excerpt", theme, format)
    const page = layers.find(({ name }) => name === "Source page")
    expect(page?.box && page.box.w / page.box.h).toBeCloseTo(1020 / 1722)
    expect(layers.map(({ name }) => name)).toEqual(
      expect.arrayContaining([
        "Source page",
        expect.stringMatching(/^Passage: .+ outline$/),
        expect.stringMatching(/^Passage: .+ leader$/),
        expect.stringMatching(/^Passage: .+ enlargement$/),
        "Source locator",
      ]),
    )
    expect(() =>
      block(
        "document-excerpt",
        { passages: Array(3).fill({ text: "Words", left: 0, top: 0, right: 1, bottom: 1 }) },
        context,
      ),
    ).toThrow(/table/)
  })

  it("draws a marker for the feature and repeats its number by the note", () => {
    const layers = layersOf("annotated-picture", theme, format)
    expect(layers.filter(({ chars }) => chars === "1").map(({ name }) => name)).toEqual([
      "Feature: Mast camera marker",
      "Note: Mast camera marker",
    ])
    const { aspect } = sampleOf("annotated-picture")
    const photoLayer = layers.find(({ name }) => name === "Photo")
    expect(photoLayer?.box && photoLayer.box.w / photoLayer.box.h).toBeCloseTo(Number(aspect))
    const target = layers.find(({ name }) => name === "Feature: Mast camera target")
    expect(target?.box.x).toBeCloseTo(photoLayer!.box.x + photoLayer!.box.w * (592 / 1440))
    expect(target?.box.y).toBeCloseTo(photoLayer!.box.y + photoLayer!.box.h * (138.5 / 1354))
    const plate = block("annotated-picture", {}, context)
    const { doom } = doomFromTree({ theme, size: format.size, slides: [{ children: [plate] }] })
    const photo = [...doom.nodes.values()].find((node) => propOf(node, "name") === "Photo")
    expect(propOf(photo, "fills")).toEqual([{ kind: "solid", color: { var: "background2" } }])
    expect(() =>
      block("annotated-picture", { notes: Array(7).fill({ text: "Wheel", x: 0.5, y: 0.5 }) }, context),
    ).toThrow(/annotated-picture blocks/)
  })

  it("keeps the round caps outside the annotated features", () => {
    const tree = block("annotated-picture", sampleOf("annotated-picture"), context)
    const { doom } = doomFromTree({ theme, size: format.size, slides: [{ children: [tree] }] })
    const strokes = [...doom.nodes.values()].filter((node) => / leader(?: halo)?$/.test(propOf(node, "name") ?? ""))
    expect(strokes).toHaveLength(6)
    for (const node of strokes) {
      const stroke = propOf(node, "stroke")
      expect(stroke).toBeDefined()
      expect(propOf(node, "geometry")).toMatchObject({
        kind: "line",
        arrows: ["none", "none"],
        gap: stroke!.weight / 2,
      })
    }
  })

  it.each(styles)("makes the sample leaders at least one marker wide with a wider halo in $id", ({ theme }) => {
    const layers = layersOf("annotated-picture", theme, format)
    for (const { name, box, stroke } of layers.filter(({ name }) => name.endsWith(" leader"))) {
      const halo = layers.find((layer) => layer.name === `${name} halo`)
      const marker = layers.find((layer) => layer.name === name.replace(/ leader$/, " marker"))
      expect(halo?.stroke).toBeGreaterThan(stroke ?? 0)
      expect(Math.hypot(box.w, box.h)).toBeGreaterThanOrEqual(marker!.box.w)
    }
    expect(layers.filter(({ name }) => name.endsWith(" leader"))).toHaveLength(3)
  })

  it("keeps scene order across two storyboard rows", () => {
    const scenes = Array.from({ length: 6 }, (_, at) => ({ caption: `Scene ${String(at + 1)}` }))
    const tree = block("storyboard", { scenes }, context)
    const rows = tree.children
      ?.filter(({ name }) => name?.startsWith("Scene row "))
      .map(({ children }) => children?.filter(({ name }) => /^Scene: Scene [0-9]+$/.test(name ?? "")))
    expect(rows?.map((tiles) => tiles?.length)).toEqual([3, 3])
    expect(rows?.flatMap((tiles) => tiles?.map(({ name }) => name))).toEqual(
      scenes.map(({ caption }) => `Scene: ${caption}`),
    )
    expect(() => block("storyboard", { scenes: [...scenes, { caption: "Another scene" }] }, context)).toThrow(
      /storyboard blocks/,
    )
  })
})
