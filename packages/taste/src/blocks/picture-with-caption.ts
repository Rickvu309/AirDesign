import { choice, filled, picture, text } from "../block-props.js"
import { defineBlock } from "./define-block.js"

const flat = { t: 0, r: 0, b: 0, l: 0 }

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
  build: ({ title, picture, caption, shape }, kit) => ({
    type: "frame",
    name: "Evidence",
    props: {
      sizing: { w: "fixed", h: "fixed" },
      layout: { mode: "column", gap: "{part.picture-with-caption.gap}", padding: flat, align: "top-left" },
      box: {
        x: 0,
        y: 0,
        w: "{layout.region.picture.w}",
        h: "{layout.region.picture.h}",
        rotation: 0,
        flipH: false,
        flipV: false,
      },
    },
    children: [
      ...(title.trim() === "" ? [] : [kit.part("header", { name: "Evidence title", text: title })]),
      kit.part("picture-mask", { name: "Evidence picture", picture, shape }),
      {
        type: "frame",
        name: "Evidence caption room",
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: {
            mode: "row",
            gap: 0,
            padding: { ...flat, r: "{part.picture-with-caption.room}" },
            align: "top-left",
          },
        },
        children: [kit.part("caption", { name: "Evidence caption", text: caption })],
      },
    ],
  }),
})
