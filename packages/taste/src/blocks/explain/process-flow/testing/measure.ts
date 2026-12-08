import { isText, type Layer } from "../../../../testing/layers.js"

const steps = (layers: readonly Layer[]) => {
  const row = layers.find(({ name }) => name === "Steps")
  return row === undefined ? [] : layers.filter((layer) => layer.parent === row.id && isText(layer))
}

export const processFlow = {
  "process-row-span": (layers: readonly Layer[], slide: { readonly w: number }) => {
    const boxes = steps(layers).map(({ box }) => box)
    if (boxes.length === 0) return []
    const span = Math.max(...boxes.map(({ x, w }) => x + w)) - Math.min(...boxes.map(({ x }) => x))
    return [(span / slide.w) * 100]
  },
  "process-step-width-ratio": (layers: readonly Layer[]) => {
    const widths = steps(layers).map(({ box }) => box.w)
    return widths.length === 0 ? [] : [Math.min(...widths) / Math.max(...widths)]
  },
  "process-step-height": (layers: readonly Layer[], slide: { readonly h: number }) =>
    steps(layers).map(({ box }) => (box.h * 1080) / slide.h),
}
