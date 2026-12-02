import { choice, emphasis, emphases, filled, text, whole } from "../block-props.js"
import type { Child } from "../block-tree.js"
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
    marker: choice(["none", "bullet", "number"], "none"),
    number: whole(1, 99),
    emphasis,
  },
  variants: emphases,
  settings: {
    gap: "{part.takeaway.gap}",
    beside: "{part.takeaway.beside}",
    bulletInset: "{part.takeaway.bullet.inset}",
  },
  build: ({ name, lead, support, marker, number, emphasis }, { gap, beside, bulletInset }, kit) => {
    const badge = marker === "number" ? [kit.part("marker-number", { name: `${name} number`, number, emphasis })] : []
    const statement = kit.part("list-item", {
      name: `${name} lead`,
      text: lead,
      size: "lead",
      presentation: marker === "bullet" ? "list" : "plain",
      lastWords: "together",
      emphasis,
    })
    const note = support === "" ? [] : [kit.part("note", { name: `${name} support`, text: support, emphasis: "muted" })]
    const supporting: readonly Child[] =
      marker === "bullet" && note.length > 0
        ? [
            {
              type: "frame",
              name: `${name} support inset`,
              props: {
                sizing: { w: "fill", h: "hug" },
                layout: { mode: "column", gap: 0, padding: { ...flat, l: bulletInset }, align: "top-left" },
              },
              children: note,
            },
          ]
        : note
    return {
      type: "frame",
      name,
      props: {
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "row", gap: beside, padding: flat, align: "top-left" },
      },
      children: [
        ...badge,
        {
          type: "frame",
          name: `${name} words`,
          props: { sizing: { w: "fill", h: "hug" }, layout: { mode: "column", gap, padding: flat, align: "top-left" } },
          children: [statement, ...supporting],
        },
      ],
    }
  },
})
