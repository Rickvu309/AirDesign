import { isText, type Layer } from "../../../../testing/layers.js"

function ranks(layers: readonly Layer[]) {
  const tree = layers.find(({ name }) => name === "Goals")
  const nodes = layers.filter((layer) => layer.parent === tree?.id && isText(layer) && layer.shape !== "line")
  if (nodes.length === 0) return undefined
  const root = nodes.reduce((left, each) => (each.box.x < left.box.x ? each : left))
  const right = Math.max(...nodes.map(({ box }) => box.x + box.w))
  return { root: root.box, span: right - root.box.x, columns: new Set(nodes.map(({ box }) => Math.round(box.x))).size }
}

export const goalTree = {
  "goal-depth": (layers: readonly Layer[]) => {
    const tree = ranks(layers)
    return tree === undefined ? [] : [tree.columns - 1]
  },
  "goal-root-share": (layers: readonly Layer[]) => {
    const tree = ranks(layers)
    return tree === undefined ? [] : [(tree.root.w / tree.span) * 100]
  },
}
