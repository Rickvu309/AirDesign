import { choice, emphasis, emphases, filled, text, whole } from "../block-props.js"
import { definePart } from "./define-part.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

export const takeaway = definePart({
  name: "takeaway",
  group: "annotation",
  tier: "compound",
  props: {
    name: text("Takeaway"),
    lead: filled("Benelux can carry 40 stores at Nordic store margins"),
    support: text(""),
    marker: choice(["none", "number"], "none"),
    number: whole(1, 99),
    emphasis,
  },
  variants: emphases,
  settings: { gap: "{part.takeaway.gap}", beside: "{part.takeaway.beside}" },
  build: ({ name, lead, support, marker, number, emphasis }, { gap, beside }, kit) => ({
    type: "frame",
    name,
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "row", gap: beside, padding: flat, align: "top-left" },
    },
    children: [
      ...(marker === "number" ? [kit.part("marker-number", { name: `${name} number`, number, emphasis })] : []),
      {
        type: "frame",
        name: `${name} words`,
        props: { sizing: { w: "fill", h: "hug" }, layout: { mode: "column", gap, padding: flat, align: "top-left" } },
        children: [
          kit.part("header", { name: `${name} lead`, text: lead, size: "small", lastWords: "together", emphasis }),
          ...(support === "" ? [] : [kit.part("note", { name: `${name} support`, text: support, emphasis: "muted" })]),
        ],
      },
    ],
  }),
})
