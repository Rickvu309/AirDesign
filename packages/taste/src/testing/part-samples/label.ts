import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"
import { textCases } from "./text-parts.js"

export function labelSpecimens(kit: Kit): readonly PartSample[] {
  const longTextWidths = { small: 300, secondary: 340, regular: 470 }
  const samples: readonly (Case & { readonly text: string | undefined })[] = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ text: "Gross profit", emphasis })),
    ...textCases.map(([hard, text]) => ({ hard, text })),
  ]
  return samples.flatMap(({ hard, ...sample }) =>
    Object.entries(longTextWidths).map(([size, maxW], column) => {
      const props = { ...sample, size, align: "center", ...(hard === "Number text" ? { figures: "tabular" } : {}) }
      const at = hard === "Long text" ? ({ sizing: { w: "fill", h: "hug", maxW } } as const) : undefined
      return { props, column, hard, empty: sample.text === "", node: kit.part("label", props, at) }
    }),
  )
}
