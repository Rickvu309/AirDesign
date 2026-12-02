import { itemOrder, choice, filled, list, picture, text } from "../block-props.js"
import { defineBlock } from "./define-block.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

export const pictureAndText = defineBlock({
  name: "picture-and-text",
  need: "show",
  purpose: "Set a picture beside the few points that explain it.",
  guidance:
    "Give picture the https address of a sharp photo. Write three to five points, one sentence each, about what the picture shows, in one grammatical form. Leave the header empty to drop it. Put the picture on the left when the slide before had it on the right.",
  layout: "grid",
  minimum: { w: "{sizing.pictureAndText.minimum.w}" },
  props: {
    picture: picture(),
    header: text("Koper had no queue"),
    points: list(
      filled(""),
      [
        "One ship comes in with a single tug.",
        "Its deck is stacked up to the bridge.",
        "No other ship waits behind it.",
      ],
      5,
    ),
    side: choice(["right", "left"], "right"),
    marker: itemOrder(),
  },
  variants: [],
  build: ({ picture, header, points, side, marker }, kit) => {
    const words = {
      type: "frame",
      name: "Points",
      props: {
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "column", gap: "{space.400}", padding: flat, align: "top-left" },
      },
      children: [
        ...(header === "" ? [] : [kit.part("header", { name: "Header", text: header })]),
        ...(points.length === 0
          ? []
          : [kit.part("list-item", { name: "Point list", text: points.join("\n"), marker })]),
      ],
    } as const
    const shown = kit.part(
      "picture-mask",
      { name: "Picture", picture },
      {
        box: { x: 0, y: 0, w: 0, h: "{layout.region.pictureText.h}", rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fill", h: "fixed" },
      },
    )
    return {
      type: "frame",
      name: "Picture and text",
      props: {
        box: {
          x: 0,
          y: 0,
          w: "{layout.region.body.w}",
          h: 0,
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "row", gap: "{space.1200}", padding: flat, align: "top-left" },
      },
      children: side === "right" ? [words, shown] : [shown, words],
    }
  },
})
