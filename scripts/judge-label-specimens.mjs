import { textCases } from "./judge-part-specimens.mjs"

export function labelSpecimens(kit) {
  const longTextWidths = { small: 300, secondary: 340, regular: 470 }
  const samples = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ text: "Gross profit", emphasis })),
    ...textCases.map(([hard, text]) => ({ hard, text })),
  ]
  return samples.flatMap(({ hard, ...sample }) =>
    Object.entries(longTextWidths).map(([size, maxW], column) => {
      const props = { ...sample, size, align: "center", ...(hard === "Number text" ? { figures: "tabular" } : {}) }
      const at = hard === "Long text" ? { sizing: { w: "fill", h: "hug", maxW } } : undefined
      return { props, column, hard, empty: sample.text === "", node: kit.part("label", props, at) }
    }),
  )
}
