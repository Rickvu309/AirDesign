import { emphasis, emphases, filled, text, whole } from "../block-props.js"
import { definePart } from "./define-part.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

export const agendaItem = definePart({
  name: "agenda-item",
  group: "wayfinding",
  tier: "compound",
  props: {
    name: text("Item"),
    number: whole(1, 99),
    topic: filled("Where we stand"),
    detail: text(""),
    emphasis,
  },
  variants: emphases,
  settings: { gap: "{part.agenda-item.gap}" },
  build: ({ name, number, topic, detail, emphasis }, { gap }, kit) => ({
    type: "frame",
    name,
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "row", gap, padding: flat, align: "top-left" },
    },
    children: [
      kit.part("marker-number", { name: "Number", number, emphasis }),
      {
        type: "frame",
        name: "Words",
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
        },
        children: [
          kit.part("label", { name: "Topic", text: topic, emphasis }),
          ...(detail.trim() === ""
            ? []
            : [kit.part("label", { name: "Detail", text: detail, size: "caption", emphasis: "muted" })]),
        ],
      },
    ],
  }),
})
