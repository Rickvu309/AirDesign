import { isText, type Layer } from "../../../../testing/layers.js"

function ranks(layers: readonly Layer[]) {
  const tree = layers.find(({ name }) => name === "Issue tree")
  const holds = (layer: Layer) => layers.some(({ parent }) => parent === layer.id)
  const nodes = layers.filter((layer) => layer.parent === tree?.id && (isText(layer) || holds(layer)))
  if (nodes.length === 0) return undefined
  const root = nodes.reduce((left, each) => (each.box.x < left.box.x ? each : left))
  const right = Math.max(...nodes.map(({ box }) => box.x + box.w))
  const span = right - root.box.x
  const lefts = [...new Set(nodes.map(({ box }) => box.x))].sort((one, two) => one - two)
  return { root: root.box, right, span, first: lefts[1] ?? right, last: lefts.at(-1) ?? right }
}

export const issueTree = {
  "issue-root-share": (layers: readonly Layer[]) => {
    const tree = ranks(layers)
    return tree === undefined ? [] : [(tree.root.w / tree.span) * 100]
  },
  "issue-root-gap": (layers: readonly Layer[]) => {
    const tree = ranks(layers)
    return tree === undefined ? [] : [((tree.first - (tree.root.x + tree.root.w)) / tree.root.w) * 100]
  },
  "issue-leaf-share": (layers: readonly Layer[]) => {
    const tree = ranks(layers)
    return tree === undefined ? [] : [((tree.right - tree.last) / tree.span) * 100]
  },
}
