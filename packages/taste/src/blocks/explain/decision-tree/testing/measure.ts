import { isText, type Layer } from "../../../../testing/layers.js"

function columns(layers: readonly Layer[]) {
  const tree = layers.find(({ name }) => name === "Decision tree")
  const nodes = layers.filter((layer) => layer.parent === tree?.id && isText(layer) && layer.shape !== "line")
  if (nodes.length === 0) return undefined
  const right = Math.max(...nodes.map(({ box }) => box.x))
  return {
    questions: nodes.filter(({ box }) => box.x < right),
    outcomes: nodes.filter(({ box }) => box.x === right),
  }
}

export const decisionTree = {
  "dtree-rank-count": (layers: readonly Layer[]) => {
    const tree = columns(layers)
    return tree === undefined ? [] : [new Set(tree.questions.map(({ box }) => Math.round(box.x))).size]
  },
  "dtree-outcome-count": (layers: readonly Layer[]) => {
    const tree = columns(layers)
    return tree === undefined ? [] : [tree.outcomes.length]
  },
}
