import { aspect, emphasis, emphases, filled, picture, text } from "../block-props.js"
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
    emphasis,
  },
  variants: emphases,
  settings: { x: "{part.logo-tile.inset.x}", y: "{part.logo-tile.inset.y}" },
  build: ({ name, company, picture, ratio, emphasis }, { x, y }, kit) => ({
    type: "frame",
    name,
    props: {
      sizing: { w: "hug", h: "hug" },
      layout: { mode: "row", gap: 0, padding: { t: y, r: x, b: y, l: x }, align: "center-center" },
    },
    children: [kit.part("logo", { name: `${name} logo`, company, picture, ratio, emphasis })],
  }),
})
