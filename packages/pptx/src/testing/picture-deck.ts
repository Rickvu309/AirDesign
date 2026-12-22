import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"

type Node = doom.TreeNode

export const pictureAsset = "landscape"

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const solid = (name: doom.ColorVar): doom.Paint => ({ kind: "solid", color: { var: name } })

const copy = (name: string, chars: string, style: doom.TextStyleName, y: number): Node => ({
  type: "shape",
  name,
  props: {
    box: box(120, y, 1680, 80),
    text: { chars, spans: [], paras: [{}], style, resize: "height", alignV: "top" },
  },
})

const picture = (name: string, x: number, fill: doom.Paint): Node => ({
  type: "frame",
  name,
  props: { box: box(x, 300, 520, 420), fills: [fill], radius: 24, clip: true },
})

const icon = (name: string, x: number): Node => ({
  type: "shape",
  name,
  props: {
    box: box(x, 400, 96, 96),
    geometry: { kind: "icon", name: `lucide/${name}` },
    strokes: [solid("accent1")],
    stroke: { weight: 3, align: "center", dash: "solid" },
  },
})

const slide = (name: string, children: readonly Node[]): doom.TreeSlide => ({ name, children })

export const pictureDeck = doom.doomFromTree({
  theme: testTheme,
  name: "Annual strategy review",
  slides: [
    slide("Title", [copy("title", "Scaling profitable growth", "display", 400)]),
    slide("Pictures", [
      copy("title", "A picture is a fill", "title", 104),
      picture("filled", 120, { kind: "image", asset: pictureAsset, fit: "fill" }),
      picture("cropped", 700, {
        kind: "image",
        asset: pictureAsset,
        fit: "crop",
        crop: { x: 0.36, y: 0.14, w: 0.44, h: 0.5 },
      }),
    ]),
    slide("Revenue", [copy("title", "Revenue grew in every market", "title", 104)]),
    slide("Shapes", [
      {
        type: "shape",
        name: "disc",
        props: { box: box(200, 300, 300, 300), geometry: { kind: "ellipse" }, fills: [solid("accent2")] },
      },
    ]),
    slide("Card", [
      {
        type: "frame",
        name: "card",
        props: {
          box: box(120, 300, 600, 300),
          fills: [solid("background")],
          strokes: [solid("text2")],
          stroke: { weight: 1.5, align: "inside", dash: "solid" },
          radius: 20,
        },
        children: [copy("card body", "Margin held at thirty percent", "body", 340)],
      },
    ]),
    slide("Closing", [copy("title", "What we stop", "title", 104)]),
    slide("Icons", [copy("title", "Icons are strokes", "title", 104), icon("rocket", 120), icon("globe", 320)]),
  ],
})
