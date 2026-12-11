import { itemOrder, choice, filled, list, picture, text } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { columnFrame, originBox, rowFrame } from "../../../tree/index.js"

export const pictureAndText = defineBlock({
  name: "picture-and-text",
  evidence: ["Photos or screens of the real thing"],
  purpose: "Set a picture beside the few points that explain it.",
  guidance:
    "Give picture the https address of a sharp photo. Write three to five points, one sentence each, about what the picture shows, in one grammatical form. Leave the header empty to drop it. Put the picture on the left when the slide before had it on the right.",
  layout: "grid",
  minimum: { w: "{sizing.pictureAndText.minimum.w}" },
  props: {
    picture: picture(),
    header: text("The light still marks the breakwater"),
    points: list(
      filled(""),
      [
        "It stands on the last rocks of the breakwater.",
        "Its lamp is already lit at dusk.",
        "Open water lies all around it.",
      ],
      5,
    ),
    side: choice(["right", "left"], "right"),
    marker: itemOrder(),
  },
  variants: [],
  build: ({ picture, header, points, side, marker }, kit) => {
    const words = columnFrame("Points", { sizing: { w: "fill", h: "hug" }, gap: "{space.400}" }, [
      ...(header === "" ? [] : [kit.part("header", { name: "Header", text: header })]),
      ...(points.length === 0 ? [] : [kit.part("list-item", { name: "Point list", text: points.join("\n"), marker })]),
    ])
    const shown = kit.part(
      "picture-mask",
      { name: "Picture", picture },
      {
        box: originBox(0, "{layout.region.pictureText.h}"),
        sizing: { w: "fill", h: "fixed" },
      },
    )
    return rowFrame(
      "Picture and text",
      { box: originBox("{layout.region.body.w}", 0), sizing: { w: "fixed", h: "hug" }, gap: "{space.1200}" },
      side === "right" ? [words, shown] : [shown, words],
    )
  },
})
