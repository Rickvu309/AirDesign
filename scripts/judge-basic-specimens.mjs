import { textCases } from "./judge-part-specimens.mjs"

export function arrowSpecimens(kit) {
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, label: "Routes to" })),
    { hard: "Long text", label: "Reads and writes orders [SQL]" },
    { hard: "Empty text", label: "" },
    { hard: "Number text", label: "1,248.75" },
  ]
  return cases.map(({ hard, label, emphasis = "default" }) => {
    const props = { from: "Source", to: "Target", label, emphasis, route: "straight" }
    return { hard, props, node: kit.part("arrow", props), empty: label === "" }
  })
}

export function barSpecimens(kit) {
  return ["default", "emphasised", "muted"].map((emphasis) => {
    const props = { emphasis }
    return { props, node: kit.part("bar", props) }
  })
}

export function captionSpecimens(kit) {
  const samples = [
    { text: "Volume by region", emphasis: "default", ink: "inherit" },
    ...["emphasised", "muted"].map((emphasis) => ({ text: "Volume by region", emphasis })),
    ...textCases.map(([hard, text]) => ({ hard, text })),
  ]
  return samples.flatMap(({ hard, ...sample }) =>
    ["compact", "regular", "body"].map((size) => {
      const props = { ...sample, size, align: "center" }
      return { props, hard, node: kit.part("caption", props) }
    }),
  )
}

export function valueLabelSpecimens(kit) {
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ text: "+12.4 pts", emphasis })),
    { hard: "Long text", text: "£1,248.75 per household per year" },
    { hard: "Empty text", text: "" },
    { hard: "Number text", text: "1,248.75" },
  ]
  return cases.flatMap(({ hard, ...sample }) =>
    ["regular", "large", "headline"].map((size) => {
      const props = { ...sample, size, side: "none", align: "center", ink: "accent", figures: "tabular" }
      return { props, hard, node: kit.part("value-label", props) }
    }),
  )
}

export function listItemSpecimens(kit) {
  const samples = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ text: "Card payments\nEmail receipts", emphasis })),
    ...textCases.map(([hard, text]) => ({ hard, text, ...(hard === "Number text" ? { marker: "number" } : {}) })),
  ]
  return samples.flatMap(({ hard, ...sample }) =>
    ["caption", "small", "regular"].map((size) => {
      const props = { ...sample, size }
      return { props, hard, node: kit.part("list-item", props) }
    }),
  )
}

export function noteSpecimens(kit) {
  const samples = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ text: "Priorities and pilot agreed", emphasis })),
    ...textCases.map(([hard, text]) => ({ hard, text })),
  ]
  return samples.flatMap(({ hard, ...sample }) =>
    ["small", "regular"].map((size) => {
      const props = { ...sample, size }
      return { props, hard, node: kit.part("note", props) }
    }),
  )
}

export function markerNumberSpecimens(kit) {
  const cases = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ number: 7, emphasis })),
    { hard: "Number text", number: 99, emphasis: "muted" },
  ]
  const treatments = [
    { treatment: "axis", size: "regular" },
    { treatment: "badge", size: "regular" },
    { treatment: "badge", size: "large" },
  ]
  return cases.flatMap(({ hard, ...sample }) =>
    treatments.map((treatment) => {
      const props = { ...sample, ...treatment }
      return { hard, props, node: kit.part("marker-number", props) }
    }),
  )
}

export function tagSpecimens(kit) {
  const samples = [
    { text: "Commercial" },
    { text: "Recommended", emphasis: "emphasised" },
    { text: "25% likely", emphasis: "muted" },
    { hard: "Long text", text: "Commercial operations review" },
    { hard: "Empty text", text: "" },
    { hard: "Number text", text: "1,248.75", emphasis: "emphasised" },
  ]
  return samples.map(({ hard, ...props }) => ({ props, hard, node: kit.part("tag", props) }))
}
