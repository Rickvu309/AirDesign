import type { Layer } from "../../../../testing/layers.js"

const shapesOf = (layers: readonly Layer[]) => {
  const root = layers.find(({ name }) => name === "Flowchart")
  return layers.filter(({ parent, shape }) => parent === root?.id && shape !== undefined && shape !== "line")
}

const middle = ({ box }: Layer) => box.y + box.h / 2

export const flowchart = {
  "flowchart-span": (layers: readonly Layer[], slide: { readonly w: number }) => {
    const boxes = shapesOf(layers).map(({ box }) => box)
    if (boxes.length === 0) return []
    const span = Math.max(...boxes.map(({ x, w }) => x + w)) - Math.min(...boxes.map(({ x }) => x))
    return [(span / slide.w) * 100]
  },
  "flowchart-decision-to-step-ratio": (layers: readonly Layer[]) => {
    const shapes = shapesOf(layers)
    return shapes
      .filter(({ shape }) => shape === "flowChartDecision")
      .flatMap((decision) => {
        const steps = shapes.filter((each) => each.shape === "rect" && Math.abs(middle(each) - middle(decision)) < 1)
        return steps.length === 0 ? [] : [decision.box.w / Math.max(...steps.map(({ box }) => box.w))]
      })
  },
}
