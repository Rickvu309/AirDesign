import type { Kit } from "../../parts/define-part.js"
import type { PartSample } from "./sample.js"

const gap = 6
const fixed = { w: "fixed", h: "fixed" } as const
const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const stages = ["Reach", "Engage", "Convert"]
const labelSizes = ["small", "subheading", "heading-compact"]

export function tierSpecimens(kit: Kit): readonly PartSample[] {
  const edgeWidths = [1, 0.8, 0.6, 0.4]
  return ["default", "emphasised", "muted"].flatMap((emphasis) =>
    (
      [
        [248, 38],
        [344, 52],
        [480, 68],
      ] as const
    ).map(([width, depth], column) => ({
      props: { emphasis },
      column,
      node: {
        type: "frame",
        name: "Three-tier stack",
        props: { box: box(0, 0, width, 3 * depth + 2 * gap), sizing: fixed },
        children: edgeWidths.slice(0, -1).flatMap((top, at) => {
          const taper = (top - edgeWidths[at + 1]!) / (2 * top)
          const treatment = emphasis === "emphasised" && at !== 1 ? "muted" : emphasis
          const place = {
            absolute: true as const,
            box: box(((1 - top) * width) / 2, at * (depth + gap), top * width, depth),
            sizing: fixed,
          }
          return [
            kit.part("tier", { name: `Tier ${at + 1}`, taper, emphasis: treatment }, place),
            kit.part(
              "label",
              {
                name: `Stage ${at + 1}`,
                text: stages[at],
                size: labelSizes[column],
                align: "center",
                alignV: "center",
                on: treatment === "muted" ? "page" : "accent",
                emphasis: treatment === "muted" ? "muted" : "default",
              },
              place,
            ),
          ]
        }),
      },
    })),
  )
}
