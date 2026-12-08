import { describe, expect, it } from "vitest"
import { rules } from "../testing/problem-rules.js"
import { block, label, measure, plainTheme, spot } from "../testing/doom-fixtures-art.js"
import { type TreeNode, doomFromTree } from "../history/doom-tree.js"
import type { ImagePaint, Paint } from "../model/paint.js"
import { pictureProblems } from "../findings/picture-problems.js"
import type { NodeId } from "../model/ids.js"
import type { Doom } from "../model/doom.js"
import { resolveSlide } from "../layout/resolve-slide.js"

const laid = (doom: Doom, slides: readonly NodeId[]) =>
  new Map(slides.map((slide) => [slide, resolveSlide(doom, slide, measure)] as const))

const sharp = { ...rules, imageScale: 1.25 }
const grey: Paint = { kind: "solid", color: { var: "background2" } }
const image = (fit: ImagePaint["fit"], crop?: ImagePaint["crop"]): Paint => ({
  kind: "image",
  asset: "photo",
  fit,
  ...(crop === undefined ? {} : { crop }),
})

const slot = (fills: readonly Paint[], type: "shape" | "frame" = "shape"): TreeNode => ({
  type,
  name: "Slot",
  props: { box: spot(100, 100, 600, 400), role: "picture", fills },
})

function found(children: readonly TreeNode[], width = 400, height = 300) {
  const grown = doomFromTree({ theme: plainTheme, slides: [{ children }] })
  const pictures = new Map([["photo", { width, height }]])
  return { ids: grown.ids, problems: pictureProblems(grown.doom, laid(grown.doom, grown.slides), pictures, sharp) }
}

describe("picture problems: what a slide's pictures lack", () => {
  it.each(["shape", "frame"] as const)("names a picture %s that holds no image", (type) => {
    const { ids, problems } = found([slot([grey], type)])
    expect(problems).toEqual([{ code: "missing-image", node: ids.Slot }])
  })

  it("leaves alone a filled picture slot, a grey card that is no slot and words", () => {
    const card = block("Card", 600, 400, { box: spot(800, 100, 600, 400), fills: [grey] })
    const { problems } = found([slot([grey, image("fill")]), card, label("Words", "No picture here")], 1200, 900)
    expect(problems).toEqual([])
  })

  it.each<[ImagePaint["fit"], ImagePaint["crop"], number, number, number]>([
    ["fill", undefined, 400, 300, 1.5],
    ["fit", undefined, 400, 300, 1.33],
    ["crop", { x: 0.25, y: 0.25, w: 0.5, h: 0.5 }, 800, 600, 1.5],
  ])("names an image drawn with %s past its own pixels, by how far", (fit, crop, width, height, scale) => {
    const { ids, problems } = found([slot([image(fit, crop)])], width, height)
    expect(problems).toEqual([{ code: "low-resolution", node: ids.Slot, scale, max: 1.25 }])
  })

  it("leaves alone an image within the scale that stays sharp, and one whose pixels no one measured", () => {
    expect(found([slot([image("fill")])], 500, 340).problems).toEqual([])
    const grown = doomFromTree({ theme: plainTheme, slides: [{ children: [slot([image("fill")])] }] })
    expect(pictureProblems(grown.doom, laid(grown.doom, grown.slides), new Map(), sharp)).toEqual([])
  })

  it("leaves alone an SVG drawn far past its own pixels, since a vector stays sharp", () => {
    const grown = doomFromTree({ theme: plainTheme, slides: [{ children: [slot([image("fit")])] }] })
    const svg = new Map([["photo", { width: 24, height: 15, vector: true }]])
    expect(pictureProblems(grown.doom, laid(grown.doom, grown.slides), svg, sharp)).toEqual([])
  })
})
