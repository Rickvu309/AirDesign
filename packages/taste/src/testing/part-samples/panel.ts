import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

const columns = [
  { w: 360, density: "compact", item: "detail" },
  { w: 440, density: "regular", item: "small" },
  { w: 600, density: "regular", item: "small" },
]
const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const gap = (density: string) => (density === "regular" ? "{part.panel.gap}" : "{part.panel.gap.compact}")
const items = ["Open accounts", "Pay suppliers"]
const cases: readonly (Case & { readonly title: string })[] = [
  { title: "Run accounts" },
  { emphasis: "emphasised", title: "Run accounts" },
  { emphasis: "muted", title: "Run accounts" },
  { hard: "Long text", title: "Revenue grew across all regions in the second half" },
  { hard: "Empty text", title: "" },
  { hard: "Number text", title: "1,248.75" },
]

export function panelSpecimens(kit: Kit): readonly PartSample[] {
  return cases.flatMap(({ hard, emphasis = "default", title }) =>
    columns.map(({ w, density, item }, column) => {
      const props = { name: "Panel", title, density, emphasis }
      const node = kit.part("panel", props, {
        box: { x: 0, y: 0, w, h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
        children: [
          {
            type: "frame" as const,
            name: "Items",
            props: {
              sizing: { w: "fill", h: "hug" } as const,
              layout: { mode: "row" as const, gap: gap(density), padding: flat, align: "top-left" as const },
            },
            children: items.map((text, at) =>
              kit.part(
                "node",
                { name: `Item ${at + 1}`, text, tone: "plain", size: item, inset: "compact", weight: "regular" },
                { sizing: { w: "fill", h: "hug" } },
              ),
            ),
          },
        ],
      })
      return { hard, props, node, column, empty: title === "" }
    }),
  )
}
