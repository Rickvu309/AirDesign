import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

export function deltaSpecimens(kit: Kit): readonly PartSample[] {
  const cases: readonly (Case & { readonly comparison?: string; readonly wording?: string })[] = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis })),
    { hard: "Long text", comparison: "+6\u00a0pts vs\u00a035%\u00a0target, +12\u00a0pts vs\u00a0FY25" },
    { hard: "Empty text", wording: "" },
    { hard: "Number text", wording: "−8,680" },
  ]
  const sizes = [
    { size: "small", width: 280 },
    { size: "regular", width: 320 },
    { size: "regular", width: 560 },
  ]
  return cases.flatMap(({ hard, comparison, wording, emphasis = "default" }) =>
    sizes.map(({ size, width }, column) => {
      const props = { size, emphasis }
      let node
      if (comparison !== undefined) {
        node = kit.part(
          "delta",
          { ...props, comparison },
          {
            box: { x: 0, y: 0, w: width, h: 0, rotation: 0, flipH: false, flipV: false },
            sizing: { w: "fixed", h: "hug" },
          },
        )
      } else if (wording !== undefined) {
        node = kit.part(
          "delta",
          { ...props, wording, treatment: "table", align: "right" },
          { sizing: { w: "hug", h: "hug" } },
        )
      } else {
        node = {
          type: "frame",
          name: "Gain and loss",
          props: {
            sizing: { w: "hug", h: "hug" },
            layout: { mode: "row", gap: 32, align: "center-center", padding: { t: 0, r: 0, b: 0, l: 0 } },
          },
          children: [
            kit.part("delta", { ...props, name: "Gain", direction: "up", mark: "sign", value: "4.2\u00a0pts" }),
            kit.part("delta", { ...props, name: "Loss", direction: "down", mark: "sign", value: "2.9\u00a0pts" }),
          ],
        }
      }
      return { hard, props, node, column, empty: wording === "" }
    }),
  )
}
