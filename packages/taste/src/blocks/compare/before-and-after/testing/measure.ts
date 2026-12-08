import type { Layer } from "../../../../testing/layers.js"

type Pair = { readonly before: Layer["box"]; readonly after: Layer["box"] }

function pairsOf(layers: readonly Layer[]): readonly Pair[] {
  const held = (parent: string | undefined, name: string) =>
    layers.find((layer) => layer.parent === parent && layer.name === name)
  const root = layers.find(({ parent }) => parent === undefined)
  const header = held(root?.id, "Header")
  const rows = held(root?.id, "Rows")
  const sides = [
    ...(header === undefined ? [] : [{ before: held(header.id, "Before"), after: held(header.id, "After") }]),
    ...(rows === undefined
      ? []
      : layers
          .filter(({ parent }) => parent === rows.id)
          .map((row) => ({ before: held(row.id, `${row.name} before`), after: held(row.id, `${row.name} after`) }))),
  ]
  return sides.flatMap(({ before, after }) =>
    before === undefined || after === undefined ? [] : [{ before: before.box, after: after.box }],
  )
}

export const beforeAndAfter = {
  "before-after-panel-balance": (layers: readonly Layer[]) =>
    pairsOf(layers).map(({ before, after }) => (Math.min(before.w, after.w) / Math.max(before.w, after.w)) * 100),
  "before-after-gutter-share": (layers: readonly Layer[]) =>
    pairsOf(layers).map(
      ({ before, after }) => ((after.x - (before.x + before.w)) / (after.x + after.w - before.x)) * 100,
    ),
}
