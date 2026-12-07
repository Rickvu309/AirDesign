import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

const cases: readonly (Case & { readonly name: string })[] = [
  { name: "Private network" },
  { name: "Private network", emphasis: "emphasised" },
  { name: "Private network", emphasis: "muted" },
  { name: "Regional payments hub", hard: "Long text" },
  { name: "", hard: "Empty text" },
  { name: "10.32.0.0/16", hard: "Number text" },
]

const columns = [
  { width: 300, services: ["Gateway", "Store"] },
  { width: 384, services: ["Gateway", "Queue", "Store"] },
  { width: 472, services: ["Gateway", "Queue", "Worker", "Store"] },
]
const fixed = { w: "fixed", h: "hug" } as const
const hugging = { w: "hug", h: "hug" } as const
const box = (w: number) => ({ x: 0, y: 0, w, h: 0, rotation: 0, flipH: false, flipV: false })

export function boundarySpecimens(kit: Kit): readonly PartSample[] {
  const gap = kit.number("{gap.related}")
  return cases.flatMap(({ name, hard, emphasis = "default" }) =>
    columns.map(({ width, services }, column) => {
      const props = { name, emphasis, outline: "zone" }
      const chip = emphasis === "muted" ? "muted" : "default"
      const children = services.map((text) =>
        kit.part(
          "node",
          { name: text, text, emphasis: chip, size: "detail", align: "center" },
          { box: box(0), sizing: hugging },
        ),
      )
      const group = {
        type: "frame",
        name: "Services",
        props: {
          box: box(0),
          sizing: hugging,
          layout: { mode: "row", align: "center-left", gap, padding: { t: 0, r: 0, b: 0, l: 0 } },
        },
        children,
      } as const
      const node = kit.part("boundary", props, { box: box(width), sizing: fixed, children: [group] })
      return { hard, props, column, node, empty: name === "" }
    }),
  )
}
