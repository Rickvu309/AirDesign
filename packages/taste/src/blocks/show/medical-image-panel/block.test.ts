import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, styles } from "../../../index.js"
import { medicalImagePanel } from "./testing/measure.js"
import type { Layer } from "../../../testing/layers.js"
import { sampleOf } from "../../../testing/samples.js"
import { refusal } from "../../../testing/refusal.js"
import { drawnWith, noted } from "../../../testing/noted.js"

const { theme } = styles[0]!
const [wide, standard] = formats
const view = {
  modality: "Computed tomography angiography",
  plane: "Coronal",
  sequence: "Pulmonary arterial phase",
  side: "R",
  detail: "Focused on the lung apex.",
  arrow: "0.25, 0.35, 0.35, 0.45",
  mark: "the apical nodule",
}
const views = (count: number) => Array.from({ length: count }, () => view)

function draw(props: object, size = wide!.size) {
  const grown = doom.doomFromTree({
    theme,
    size,
    slides: [{ children: [block("medical-image-panel", props, { theme, size })] }],
  })
  function flatten(nodes: readonly doom.Resolved[], parent?: string, x = 0, y = 0): Layer[] {
    return nodes.flatMap((node) => {
      const box = { ...node.box, x: x + node.box.x, y: y + node.box.y }
      const id = doom.readNodeId(node.id)
      const stored = id === undefined ? undefined : grown.doom.nodes.get(id)
      const name = doom.propOf(stored, "name") ?? ""
      const chars = doom.propOf(stored, "text")?.chars ?? ""
      const hasArrowhead = node.geometry?.kind === "line" && node.geometry.arrows.some((mark) => mark !== "none")
      return [{ id: node.id, name, parent, box, chars, hasArrowhead }, ...flatten(node.children, node.id, box.x, box.y)]
    })
  }
  return flatten(doom.resolveSlide(grown.doom, grown.slides[0]!, doom.measureWith({})))
}

describe("medical image panel", () => {
  it.each([
    { count: 2, size: wide!.size },
    { count: 4, size: wide!.size },
    { count: 3, size: standard!.size },
  ])("shows $count matched views in one row, with letters, side markers and the arrow explained", ({ count, size }) => {
    const laid = draw({ views: views(count) }, size)
    const images = laid.filter(({ name }) => /^View: .+ picture$/.test(name))
    expect(images).toHaveLength(count)
    expect(new Set(images.map(({ box }) => box.y)).size).toBe(1)
    expect(medicalImagePanel["medical-image-panel-matched-widths"](laid)).toEqual([100])
    expect(laid.filter(({ name }) => name.endsWith(" letter")).map(({ chars }) => chars)).toEqual(
      [..."abcd"].slice(0, count),
    )
    expect(laid.find(({ name }) => name.endsWith(" side"))?.chars).toBe("R")
    expect(laid.find(({ name }) => name === "Shared view details")?.chars).toContain("Coronal")
    expect(laid.find(({ name }) => name === "Finding")?.chars).toContain("the apical nodule")
  })

  it("draws an arrow and its halo only when the image is present", () => {
    const asset = "a".repeat(64)
    const laid = draw({ views: [{ ...view, picture: asset, clearance: "cleared" }, view] })
    expect(laid.filter(({ hasArrowhead }) => hasArrowhead).map(({ name }) => name)).toEqual([
      expect.stringMatching(/ arrow halo$/),
      expect.stringMatching(/ arrow$/),
    ])
  })

  it("sets a view's scale from the horizontal pixel spacing and cropped source width", () => {
    const asset = "a".repeat(64)
    const calibrated = {
      ...view,
      picture: asset,
      clearance: "cleared",
      pixelSpacing: "0.25",
      sourceWidth: "400",
      barLength: "10",
    }
    const laid = draw({ views: [calibrated, calibrated], sizeMatters: "yes" })
    const pictures = laid.filter(({ name }) => name.endsWith(" picture"))
    const scales = laid.filter(({ name }) => name.endsWith(" scale"))
    expect(scales).toHaveLength(pictures.length)
    for (const [at, scale] of scales.entries()) {
      const bar = laid.find(({ name, parent }) => name === "Bar" && parent === scale.id)
      expect(bar?.box.w).toBeCloseTo(pictures[at]!.box.w / 10)
      expect(laid.find(({ name, parent }) => name === "Length" && parent === scale.id)?.chars).toBe("10 mm")
    }
    expect(laid.find(({ name }) => name === "Credit")?.chars).not.toContain("Physical scale unavailable")
  })

  it("draws the published landmarks with matching editable arrows and keeps the scale clear", () => {
    const laid = draw(sampleOf("medical-image-panel"))
    const ends = laid.filter(({ name }) => name.endsWith(" arrow tip"))
    expect(ends).toHaveLength(5)
    expect(laid.filter(({ hasArrowhead, name }) => hasArrowhead && name.endsWith(" arrow"))).toHaveLength(5)
    const scale = laid.find(({ name }) => name.endsWith(" scale"))!
    const axial = laid.find(({ name, parent }) => parent === scale.parent && name.endsWith(" picture"))!
    expect(scale.box.x + scale.box.w).toBeLessThan(axial.box.x + axial.box.w / 2)
    expect(scale.box.y + scale.box.h).toBeLessThan(axial.box.y + axial.box.h / 2)
    expect(laid.find(({ name, parent }) => name === "Length" && parent === scale.id)?.chars).toBe("30 mm")
  })

  it("refuses partial calibration and draws a caption size for an uncalibrated view", () => {
    expect(refusal("medical-image-panel", { views: [{ ...view, pixelSpacing: "0.25" }, view] })).toMatchObject({
      field: "views",
      message: expect.stringContaining("cropped source width"),
    })
    const laid = draw({ size: "Nodule diameter 5 mm." })
    expect(laid.find(({ name }) => name === "Credit")?.chars).toContain("Nodule diameter 5\u00a0mm.")
    expect(laid.some(({ name }) => name.endsWith(" scale"))).toBe(false)
  })

  it("refuses a scale whose bar and length label cannot both fit inside its view", () => {
    const calibrated = {
      ...view,
      picture: "a".repeat(64),
      clearance: "cleared",
      pixelSpacing: "0.25",
      sourceWidth: "400",
      barLength: "100",
    }
    expect(refusal("medical-image-panel", { views: [calibrated, view] })).toMatchObject({
      field: "views",
      message: expect.stringContaining("shorter scale bar"),
    })
  })

  it("refuses no views, more than its letters and more than the slide holds", () => {
    expect(refusal("medical-image-panel", { views: [] })).toMatchObject({ field: "views" })
    expect(refusal("medical-image-panel", { views: views(5) })).toMatchObject({
      field: "views",
      message: expect.stringContaining("Split"),
    })
    expect(() => draw({ views: views(4) }, standard!.size)).toThrow(/three views.*Split/)
  })

  it("notes one view and a view with more than four arrows, and draws them", () => {
    expect(noted("medical-image-panel", { views: views(1) })).toEqual(
      drawnWith(["views", "block-count", "annotated-picture"]),
    )
    const arrow = [0.15, 0.3, 0.45, 0.6, 0.75].map((x) => `${String(x)}, 0.2, ${String(x)}, 0.4`).join("\n")
    const pointed = { ...view, picture: "a".repeat(64), clearance: "cleared", arrow }
    expect(noted("medical-image-panel", { views: [pointed, view] })).toEqual(
      drawnWith(["views.0.arrow", "block-count", "5 arrows"]),
    )
  })

  it("refuses missing metadata, image clearance and calibration when size is the finding", () => {
    expect(refusal("medical-image-panel", { views: [{ ...view, plane: "" }, view] })).toMatchObject({
      field: "views",
      message: expect.stringContaining("plane"),
    })
    expect(refusal("medical-image-panel", { views: [{ ...view, picture: "a".repeat(64) }, view] })).toMatchObject({
      field: "views",
      message: expect.stringContaining("identifiers"),
    })
    expect(refusal("medical-image-panel", { sizeMatters: "yes" })).toMatchObject({
      field: "views",
      message: expect.stringContaining("pixel spacing"),
    })
  })
})
