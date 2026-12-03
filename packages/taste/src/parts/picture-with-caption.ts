import { choice, emphasis, emphases, filled, picture, text } from "../block-props.js"
import { definePart } from "./define-part.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

export const pictureWithCaption = definePart({
  name: "picture-with-caption",
  group: "media",
  tier: "compound",
  props: {
    name: text("Picture"),
    title: text(""),
    picture: picture(),
    caption: filled("Night shift at the Rotterdam terminal, where most of the delays start."),
    shape: choice(["rectangle", "rounded"], "rectangle"),
    emphasis,
  },
  variants: emphases,
  settings: { gap: "{part.picture-with-caption.gap}", room: "{part.picture-with-caption.room}" },
  build: ({ name, title, picture, caption, shape, emphasis }, { gap, room }, kit) => ({
    type: "frame",
    name,
    props: {
      sizing: { w: "fill", h: "fill" },
      layout: { mode: "column", gap, padding: flat, align: "top-left" },
    },
    children: [
      ...(title.trim() === "" ? [] : [kit.part("header", { name: `${name} title`, text: title })]),
      kit.part("picture-mask", { name: `${name} picture`, picture, shape, emphasis }),
      {
        type: "frame",
        name: `${name} caption room`,
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: { mode: "row", gap: 0, padding: { ...flat, r: room }, align: "top-left" },
        },
        children: [
          kit.part("caption", {
            name: `${name} caption`,
            text: caption,
            emphasis: emphasis === "muted" ? "muted" : "default",
          }),
        ],
      },
    ],
  }),
})
