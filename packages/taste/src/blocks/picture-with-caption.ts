import { choice, filled, picture, text } from "../block-props.js"
import { defineBlock } from "./define-block.js"

export const pictureWithCaption = defineBlock({
  name: "picture-with-caption",
  need: "show",
  purpose: "Show one picture as the evidence, with the line that says what it shows.",
  guidance:
    "Give picture the https address of a sharp photo at least as wide as the block. Write the caption as one sentence of up to three lines that says what the picture shows, where and when, and name anyone in it or the credit it needs. Use picture-grid for two or more pictures.",
  layout: "grid",
  minimum: { w: "{sizing.pictureWithCaption.minimum.w}", h: "{sizing.pictureWithCaption.minimum.h}" },
  props: {
    title: text(""),
    picture: picture(),
    caption: filled(
      "A container ship loads under floodlit cranes at dusk in the Port of Rotterdam, seen from across the harbour.",
    ),
    shape: choice(["rectangle", "rounded"], "rectangle"),
  },
  variants: [],
  build: ({ title, picture, caption, shape }, kit) =>
    kit.part(
      "picture-with-caption",
      { name: "Evidence", title, picture, caption, shape },
      {
        box: {
          x: 0,
          y: 0,
          w: "{layout.region.picture.w}",
          h: "{layout.region.picture.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "fixed" },
      },
    ),
})
