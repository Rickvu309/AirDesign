import * as doom from "@airdesign/doom"
import { embeddedPngArt, testTheme } from "@airdesign/doom/testing"
import { strFromU8, unzipSync } from "fflate"
import { describe, expect, it } from "vitest"
import { pptxFile, type Picture, type PictureSources } from "./index.js"

const pixel = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="),
  (char) => char.charCodeAt(0),
)
const landscape: Picture = { bytes: pixel, type: "png", w: 1200, h: 800 }
const box = (x: number) => ({ x, y: 100, w: 200, h: 200, rotation: 0, flipH: false, flipV: false })
const filled = (name: string, x: number, asset: string): doom.TreeNode => ({
  type: "frame",
  name,
  props: { box: box(x), fills: [{ kind: "image", asset, fit: "fill" }] },
})

const grown = doom.doomFromTree({
  theme: testTheme,
  slides: [
    {
      props: { fills: [{ kind: "image", asset: "landscape", fit: "fill" }] },
      children: [
        filled("left", 100, "landscape"),
        filled("right", 400, "landscape"),
        filled("stamp", 700, embeddedPngArt),
      ],
    },
    {
      children: [
        filled("again", 100, "landscape"),
        filled("lost", 400, "missing"),
        {
          type: "shape",
          name: "rocket",
          props: {
            box: box(700),
            geometry: { kind: "icon", name: "lucide/rocket" },
            strokes: [{ kind: "solid", color: { var: "accent1" } }],
            stroke: { weight: 3, align: "center", dash: "solid" },
          },
        },
      ],
    },
  ],
})

const slides = grown.slides.map((id) => ({
  id,
  nodes: doom.resolveSlide(grown.doom, id, doom.measureWith({})),
  background: doom.slideBackground(grown.doom, id),
}))

describe("pptxFile", async () => {
  const assets: string[] = []
  const icons: string[] = []
  const sources: PictureSources = {
    asset: async (asset) => {
      assets.push(asset)
      return asset === "landscape" ? landscape : null
    },
    icon: async (node) => {
      icons.push(doom.propOf(grown.doom.nodes.get(node.id as doom.NodeId), "name") ?? node.id)
      return { ...landscape, w: 48, h: 48, svg: new TextEncoder().encode("<svg/>") }
    },
  }
  const files = unzipSync(await pptxFile(grown.doom, slides, sources))
  const slideXml = (n: number) => strFromU8(files[`ppt/slides/slide${n}.xml`]!)

  it("asks for each distinct asset once and never for an embedded PNG", () => {
    expect(assets.toSorted()).toEqual(["landscape", "missing"])
  })

  it("asks for each icon through its own source", () => {
    expect(icons).toEqual(["rocket"])
  })

  it("writes one slide part per slide it is given", () => {
    expect(Object.keys(files).filter((path) => /^ppt\/slides\/slide\d+\.xml$/.test(path))).toEqual([
      "ppt/slides/slide1.xml",
      "ppt/slides/slide2.xml",
    ])
  })

  it("places every picture a source answered and leaves out one it did not", () => {
    expect(slideXml(1).match(/<p:pic>/g)).toHaveLength(3)
    expect(slideXml(2).match(/<p:pic>/g)).toHaveLength(2)
    expect(slideXml(2)).toContain("asvg:svgBlip")
  })
})
