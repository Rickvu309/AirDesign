import { isText, type Layer } from "../../../../testing/layers.js"

const slideFit = { w: 1920, h: 1080 }
const geistCapHeight = 0.71

export const useCase = {
  "use-case-name-ink": (layers: readonly Layer[], slide: { readonly w: number; readonly h: number }) => {
    const goal = layers.find(({ name }) => name === "Goal: Start a return")
    return goal === undefined || !isText(goal)
      ? []
      : [goal.fontSize * geistCapHeight * Math.min(slideFit.w / slide.w, slideFit.h / slide.h)]
  },
  "use-case-relation-gap": (layers: readonly Layer[], slide: { readonly w: number; readonly h: number }) => {
    const goals = new Map(
      layers
        .filter(({ shape, name }) => shape === "ellipse" && name.startsWith("Goal: "))
        .map((goal) => [goal.id, goal.box]),
    )
    const scale = Math.min(slideFit.w / slide.w, slideFit.h / slide.h)
    return layers.flatMap(({ name, ends }) => {
      if (ends === undefined || (!name.startsWith("Include: ") && !name.startsWith("Extend: "))) return []
      const from = goals.get(ends[0])
      const to = goals.get(ends[1])
      if (from === undefined || to === undefined) return []
      return [(Math.max(from.x, to.x) - Math.min(from.x + from.w, to.x + to.w)) * scale]
    })
  },
}
