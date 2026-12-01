import { aspect, choice, emphasis, emphases, filled, picture, text } from "../block-props.js"
import { definePart } from "./define-part.js"

export const logoTile = definePart({
  name: "logo-tile",
  group: "media",
  tier: "compound",
  props: {
    name: text("Logo"),
    company: filled("Northwind", "the company's name"),
    picture: picture(),
    ratio: aspect(1),
    inset: choice(["regular", "tight"], "regular"),
    size: choice(["regular", "large"], "regular"),
    emphasis,
  },
  variants: emphases,
  settings: {
    x: "{part.logo-tile.inset.x}",
    ys: { regular: "{part.logo-tile.inset.y}", tight: "{part.logo-tile.inset.tight}" },
  },
  build: ({ name, company, picture, ratio, inset, size, emphasis }, { x, ys }, kit) => ({
    type: "frame",
    name,
    props: {
      sizing: { w: "hug", h: "hug" },
      layout: { mode: "row", gap: 0, padding: { t: ys[inset], r: x, b: ys[inset], l: x }, align: "center-center" },
    },
    children: [kit.part("logo", { name: `${name} logo`, company, picture, ratio, on: "plate", size, emphasis })],
  }),
})
