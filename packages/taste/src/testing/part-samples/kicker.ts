import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

const headline = "Open 40 stores"

const titleHeadline = () => ({
  type: "shape",
  name: "Headline",
  props: {
    geometry: { kind: "rect" },
    sizing: { w: "fill", h: "hug" },
    text: {
      chars: headline,
      spans: [],
      paras: [{ wrap: "pretty" }],
      style: "title",
      resize: "height",
      alignV: "top",
    },
  },
})

export function kickerSpecimens(kit: Kit): readonly PartSample[] {
  const cases: readonly (Case & { readonly text: string })[] = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ text: "Expansion plan", emphasis })),
    { hard: "Long text", text: "Commercial operations and capacity review" },
    { hard: "Empty text", text: "" },
    { hard: "Number text", text: "02" },
  ]
  return cases.flatMap(({ hard, text, emphasis = "default" }) =>
    ["small", "regular", "title"].map((size, column) => {
      const props = { text, emphasis }
      const empty = text === ""
      const node = {
        type: "frame",
        name: "Heading group",
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: {
            mode: "column",
            gap: "{space.100}",
            align: "top-left",
            padding: { t: 0, r: 0, b: 0, l: 0 },
          },
        },
        children: [
          ...(empty ? [] : [kit.part("kicker", props)]),
          size === "title" ? titleHeadline() : kit.part("header", { name: "Headline", text: headline, size }),
        ],
      }
      return { hard, props, node, column, empty }
    }),
  )
}
