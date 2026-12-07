import type { Kit } from "../../parts/define-part.js"
import type { PartSample } from "./sample.js"

const swatch = (words: string, color: string) => ({
  part: "swatch",
  words,
  props: { mark: "square", color },
})

const cases = [
  {
    heading: "Revenue, $M",
    entries: [swatch("Cloud", "accent1"), swatch("Enterprise", "accent6"), swatch("Partner", "accent2")],
  },
  {
    emphasis: "muted",
    heading: "Cost, $M",
    labelEmphasis: "muted",
    entries: [swatch("People", "accent1"), swatch("Vendors", "accent6"), swatch("Facilities", "accent2")],
  },
  {
    hard: "Long text",
    heading: "Order status",
    sampleSize: "proportional",
    entries: [
      swatch("Enterprise renewals awaiting pricing approval", "accent1"),
      swatch("Warehouse orders awaiting address verification", "accent6"),
    ],
  },
  {
    hard: "Empty text",
    heading: "",
    flow: "row",
    entries: [swatch("Cloud", "accent1"), swatch("Enterprise", "accent6")],
  },
  {
    hard: "Number text",
    heading: "Parcels, millions",
    sampleSize: "proportional",
    entries: [
      { part: "bubble", words: "80", diameter: 64, props: { look: "chart", size: "known" } },
      { part: "bubble", words: "20", diameter: 40, props: { look: "chart", size: "known" } },
      { part: "bubble", words: "5", diameter: 22, props: { look: "chart", size: "known" } },
    ],
  },
]

export function legendSpecimens(kit: Kit): readonly PartSample[] {
  return cases.map(
    ({ emphasis = "default", hard, heading, flow = "column", labelEmphasis, sampleSize = "square", entries }) => {
      const long = hard === "Long text"
      const node = kit.part(
        "legend",
        {
          name: "Key",
          heading,
          flow,
          sampleSize,
          emphasis,
          entries: entries.map((entry) => ({ ...entry, ...(labelEmphasis ? { labelEmphasis } : {}) })),
        },
        { sizing: { w: "fill", h: "hug", ...(long ? { maxW: 348 } : {}) } },
      )
      return {
        hard,
        props: { emphasis },
        empty: heading === "",
        node: long
          ? { ...node, props: { ...node.props, layout: { ...(node.props?.layout as object), gap: 10 } } }
          : node,
      }
    },
  )
}
