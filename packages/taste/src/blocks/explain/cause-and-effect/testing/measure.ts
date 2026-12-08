import type { Layer } from "../../../../testing/layers.js"

const drawn = (layers: readonly Layer[]) => {
  const root = layers.find(({ name }) => name === "Cause and effect")
  const causes = layers.find(({ name, parent }) => name === "Causes" && parent === root?.id)
  return layers.filter(({ parent, shape }) => shape !== undefined && (parent === root?.id || parent === causes?.id))
}

export const causeAndEffect = {
  "cause-diagram-span": (layers: readonly Layer[], slide: { readonly w: number }) => {
    const boxes = drawn(layers).map(({ box }) => box)
    if (boxes.length === 0) return []
    const span = Math.max(...boxes.map(({ x, w }) => x + w)) - Math.min(...boxes.map(({ x }) => x))
    return [(span / slide.w) * 100]
  },
  "cause-count": (layers: readonly Layer[]) => {
    const shapes = drawn(layers)
    const linked = shapes.filter(({ shape, name }) => shape === "line" && name.endsWith(" to effect"))
    const causes = shapes.filter(
      ({ shape, name }) => shape !== "line" && linked.some((line) => line.name === `${name} to effect`),
    )
    return shapes.length === 0 ? [] : [causes.length]
  },
}
