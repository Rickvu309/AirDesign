import { items, picture, text, keysOf } from "../../../block-props.js"
import { type LayoutFrame, columnFrame, gridFrame, originBox } from "../../../block-tree.js"
import type { Kit } from "../../../parts/define-part.js"
import { defineBlock } from "../../define-block.js"

function fact(
  kit: Kit,
  { figure, label }: { readonly figure: string; readonly label: string },
  key: string,
): LayoutFrame {
  return columnFrame(`Fact: ${key}`, { sizing: { w: "fill", h: "hug" }, gap: "{space.100}" }, [
    kit.part("big-number", { name: `Figure: ${key}`, text: figure }),
    kit.part("label", { name: `Label: ${key}`, text: label }),
  ])
}

export const numberWithPicture = defineBlock({
  name: "number-with-picture",
  need: "prove",
  evidence: ["A figure and a photo of its subject"],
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
  build: ({ picture, figures, credit }, kit) =>
    gridFrame(
      "Number with picture",
      {
        box: originBox("{layout.region.body.w}", 0),
        sizing: { w: "fixed", h: "hug", minH: "{layout.region.figurePicture.h}" },
        columns: [{ fr: 1 }, { fr: 1 }],
        rows: [{ fr: 1 }],
        gap: "{gap.group}",
      },
      [
        kit.part("picture-mask", { name: "Picture", picture }, { cell: { row: 0, col: 0 } }),
        columnFrame("Words", { sizing: { w: "fill", h: "fill" }, cell: { row: 0, col: 1 }, gap: "{gap.group}" }, [
          columnFrame(
            "Figures",
            { sizing: { w: "fill", h: "fill" }, gap: "{gap.group}", align: "center-left" },
            keysOf(figures.map(({ label }) => label)).map((key, at) => fact(kit, figures[at]!, key)),
          ),
          ...(credit === "" ? [] : [kit.part("caption", { name: "Credit", text: credit })]),
        ]),
      ],
    ),
})
