import { isText, type Layer } from "../layers.js"

const loopOf = (layers: readonly Layer[]) => {
  const root = layers.find(({ name }) => name === "Cycle")
  const drawn = layers.filter(({ parent, shape }) => parent === root?.id && shape !== undefined)
  const steps = drawn.filter((layer) => layer.shape !== "line" && layer.name !== "Hub")
  const union = drawn.filter(({ name }) => name !== "Hub").map(({ box }) => box)
  const left = Math.min(...union.map(({ x }) => x))
  const top = Math.min(...union.map(({ y }) => y))
  const w = Math.max(...union.map(({ x, w: wide }) => x + wide)) - left
  const h = Math.max(...union.map(({ y, h: high }) => y + high)) - top
  return { steps, hub: drawn.find(({ name }) => name === "Hub"), w, h, empty: union.length === 0 }
}

const commonest = (values: readonly number[]): number | undefined => {
  const counts = new Map<number, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  return [...counts.entries()].toSorted((one, two) => two[1] - one[1])[0]?.[0]
}

export const cycle = {
  "cycle-label-to-loop": (layers: readonly Layer[], slide: { readonly h: number }) => {
    const loop = loopOf(layers)
    const size = commonest(loop.steps.filter(isText).map(({ fontSize }) => fontSize))
    return size === undefined || loop.empty ? [] : [(size * 1080) / slide.h / Math.max(loop.w, loop.h)]
  },
  "cycle-loop-aspect": (layers: readonly Layer[]) => {
    const loop = loopOf(layers)
    return loop.empty ? [] : [Math.max(loop.w, loop.h) / Math.min(loop.w, loop.h)]
  },
  "cycle-hub-share": (layers: readonly Layer[]) => {
    const loop = loopOf(layers)
    return loop.hub === undefined || loop.empty ? [] : [loop.hub.box.w / loop.w]
  },
}
