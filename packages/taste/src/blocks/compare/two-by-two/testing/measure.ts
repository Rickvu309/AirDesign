import type { Layer } from "../../../../testing/layers.js"

const quadrants = (layers: readonly Layer[]) =>
  layers.filter(({ name }) => ["Top left", "Top right", "Bottom left", "Bottom right"].includes(name))

export const twoByTwo = {
  "two-by-two-cell-aspect": (layers: readonly Layer[]) => quadrants(layers).map(({ box }) => box.w / box.h),
  "two-by-two-field-width-share": (layers: readonly Layer[], slide: { readonly w: number }) => {
    const found = quadrants(layers)
    if (found.length === 0) return []
    const left = Math.min(...found.map(({ box }) => box.x))
    const right = Math.max(...found.map(({ box }) => box.x + box.w))
    return [((right - left) / slide.w) * 100]
  },
}
