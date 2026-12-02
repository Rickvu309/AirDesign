import { items, picture, text, keysOf } from "../block-props.js"
import type { LayoutFrame } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { defineBlock } from "./define-block.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

function fact(
  kit: Kit,
  { figure, label }: { readonly figure: string; readonly label: string },
  key: string,
): LayoutFrame {
  return {
    type: "frame",
    name: `Fact: ${key}`,
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "column", gap: "{space.100}", padding: flat, align: "top-left" },
    },
    children: [
      kit.part("big-number", { name: `Figure: ${key}`, text: figure }),
      kit.part("label", { name: `Label: ${key}`, text: label }),
    ],
  }
}

export const numberWithPicture = defineBlock({
  name: "number-with-picture",
  need: "prove",
  purpose: "Give a figure a human face.",
  guidance:
    "Give picture the https address of a photo of the real subject the figure counts, never a generic stock image; with no such photo, use kpi. Put the unit in the figure or its label. Credit a photo that is not your own. For three or more figures, use stat-strip.",
  layout: "grid",
  minimum: { w: "{sizing.numberWithPicture.minimum.w}" },
  props: {
    picture: picture(),
    figures: items(
      ["figure", "label"],
      [{ figure: "62%", label: "of boxes in our Antwerp yard now move by straddle carrier, up from 35% in 2023" }],
      { min: 1, max: 2 },
      [],
      ". For three or more figures, use stat-strip",
    ),
    credit: text("Photo: Alf van Beem, CC0, via Wikimedia Commons", 'text crediting the photo, or "" for your own'),
  },
  variants: [],
  build: ({ picture, figures, credit }, kit) => ({
    type: "frame",
    name: "Number with picture",
    props: {
      box: { x: 0, y: 0, w: "{layout.region.body.w}", h: 0, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "hug", minH: "{layout.region.figurePicture.h}" },
      layout: { mode: "grid", columns: [{ fr: 1 }, { fr: 1 }], rows: [{ fr: 1 }], gap: "{gap.group}", padding: flat },
    },
    children: [
      kit.part("picture-mask", { name: "Picture", picture }, { cell: { row: 0, col: 0 } }),
      {
        type: "frame",
        name: "Words",
        props: {
          sizing: { w: "fill", h: "fill" },
          cell: { row: 0, col: 1 },
          layout: { mode: "column", gap: "{gap.group}", padding: flat, align: "top-left" },
        },
        children: [
          {
            type: "frame",
            name: "Figures",
            props: {
              sizing: { w: "fill", h: "fill" },
              layout: { mode: "column", gap: "{gap.group}", padding: flat, align: "center-left" },
            },
            children: keysOf(figures.map(({ label }) => label)).map((key, at) => fact(kit, figures[at]!, key)),
          },
          ...(credit === "" ? [] : [kit.part("caption", { name: "Credit", text: credit })]),
        ],
      },
    ],
  }),
})
