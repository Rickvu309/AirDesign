import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

const cases: readonly (Case & { readonly label: string; readonly figure?: string; readonly note?: string })[] = [
  { emphasis: "default", label: "On-time delivery", figure: "94%", note: "Up 3 points on Q3" },
  { emphasis: "emphasised", label: "On-time delivery", figure: "94%", note: "Up 3 points on Q3" },
  {
    hard: "Long text",
    label: "Revenue grew across all regions in the second half",
    figure: "1,248,750,001.75",
  },
  { hard: "Empty text", label: "Orders per day" },
  { hard: "Number text", label: "Orders per day", figure: "1,248.75" },
]

const sizes = [
  { label: "small", figure: "small" },
  { label: "subheading", figure: "medium" },
  { label: "subheading", figure: "regular" },
]

export function cardSpecimens(kit: Kit): readonly PartSample[] {
  return cases.flatMap(({ hard, emphasis = "default", label, figure, note }) =>
    sizes.map(({ label: labelSize, figure: figureSize }, column) => {
      const props = { emphasis, corners: "round" }
      const long = hard === "Long text"
      const empty = hard === "Empty text"
      const verticalInset = empty ? "{space.125}" : "{space.200}"
      const labelBox = long ? ({ sizing: { w: "fill", h: "hug", maxW: 328 } } as const) : undefined
      const node = kit.part("card", props, {
        sizing: { w: "fill", h: "hug" },
        layout: {
          mode: "column",
          gap: "{space.100}",
          padding: { t: verticalInset, r: "{space.300}", b: verticalInset, l: "{space.300}" },
          align: "top-left",
        },
        children: [
          kit.part("label", { text: label, size: long ? "small" : labelSize }, labelBox),
          ...(figure ? [kit.part("big-number", { text: figure, size: long ? "small" : figureSize })] : []),
          ...(note ? [kit.part("caption", { text: note, size: "compact" })] : []),
        ],
      })
      return { hard, props, node, column, empty }
    }),
  )
}
