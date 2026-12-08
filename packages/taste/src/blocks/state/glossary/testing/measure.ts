import { isText, type Layer } from "../../../../testing/layers.js"

export const glossary = {
  "glossary-exhibit-proportion": (layers: readonly Layer[]) =>
    layers.filter(({ name }) => name === "Glossary").map(({ box }) => box.w / box.h),
  "glossary-term-share": (layers: readonly Layer[]) =>
    layers
      .filter(({ name }) => name === "First terms" || name === "Later terms")
      .flatMap(({ id }) => {
        const rows = new Set(
          layers.filter((layer) => layer.parent === id && layer.name.startsWith("Entry: ")).map(({ id }) => id),
        )
        const cells = layers.filter(isText).filter(({ parent }) => parent !== undefined && rows.has(parent))
        const left = cells.find(({ name }) => name === "Term")?.box.x
        const definitions = cells.filter(({ name }) => name === "Meaning")
        const middle = definitions[0]?.box.x
        if (left === undefined || middle === undefined) return []
        const right = Math.max(...definitions.map(({ right }) => right))
        return [(100 * (middle - left)) / (right - left)]
      }),
}
