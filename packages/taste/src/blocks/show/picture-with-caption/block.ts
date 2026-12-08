import { choice, filled, picture, text } from "../../../block-props.js"
import { defineBlock } from "../../define-block.js"
import { columnFrame, noPadding, originBox, rowFrame } from "../../../block-tree.js"

export const pictureWithCaption = defineBlock({
  name: "picture-with-caption",
  need: "show",
  evidence: ["Photos or screens of the real thing"],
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
    columnFrame(
      "Evidence",
      {
        sizing: { w: "fixed", h: "fixed" },
        box: originBox("{layout.region.picture.w}", "{layout.region.picture.h}"),
        gap: "{part.picture-with-caption.gap}",
      },
      [
        ...(title.trim() === "" ? [] : [kit.part("header", { name: "Evidence title", text: title })]),
        kit.part("picture-mask", { name: "Evidence picture", picture, shape }),
        rowFrame(
          "Evidence caption room",
          { sizing: { w: "fill", h: "hug" }, padding: { ...noPadding, r: "{part.picture-with-caption.room}" } },
          [kit.part("caption", { name: "Evidence caption", text: caption })],
        ),
      ],
    ),
})
