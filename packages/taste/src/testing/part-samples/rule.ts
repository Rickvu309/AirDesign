import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

const sizes = ["compact", "regular", "body"]

export function ruleSpecimens(kit: Kit): readonly PartSample[] {
  const cases: readonly (Case & { readonly text: string; readonly minH?: number })[] = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, text: "Delivery performance" })),
    { hard: "Long text", text: "Orders delivered on the promised day", minH: 120 },
    { hard: "Empty text", text: "", minH: 0 },
    { hard: "Number text", text: "1,248.75" },
  ]
  return cases.flatMap(({ hard, text, emphasis = "default", minH = 72 }) =>
    sizes.map((size, column) => {
      const props = { emphasis }
      const empty = text === ""
      const node = kit.part("rule", props, {
        sizing: { w: "fill", h: "hug", minH },
        layout: { mode: "column", gap: 0, padding: { t: 14, r: 0, b: 0, l: 0 }, align: "top-left" },
        children: empty ? [] : [kit.part("caption", { text, size, emphasis, ink: "inherit" })],
      })
      return { hard, props, node, column, empty }
    }),
  )
}
