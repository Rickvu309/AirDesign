import { advise, counts, items, picture, text, keysOf } from "../../../tree/index.js"
import { type LayoutFrame, columnFrame, gridFrame, originBox } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ most: 2, listed: 6 })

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
      [{ figure: "38%", label: "of our shoreline is now held by restored salt marsh, up from 21% in 2019" }],
      { min: 1, max: rules.listed },
      [],
      `One or ${String(rules.most)} read best; for three or more figures, use stat-strip`,
    ),
    credit: text("", 'text crediting the photo, or "" for your own'),
  },
  variants: [],
  build: ({ picture, figures, credit }, kit) => {
    if (figures.length > rules.most)
      advise(
        "figures",
        "block-count",
        `${String(figures.length)} figures are more than the ${String(rules.most)} that read well beside a picture. Keep the one or two the picture shows, or put them all in a stat-strip.`,
      )
    return gridFrame(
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
    )
  },
})
