import type { Layer } from "../../../../testing/layers.js"
import { boxOf, scale } from "../../../../testing/measures/grid-cells.js"

type Slide = { readonly w: number; readonly h: number }

export const rack = {
  "rack-zone-inset": (layers: readonly Layer[], slide: Slide) => {
    const rail = boxOf(layers, "Rack rail: left")
    const device = boxOf(layers, "Device: Patch panel")
    return rail === undefined || device === undefined ? [] : [(device.x - rail.x - rail.w / 2) * scale(slide)]
  },
  "rack-u-pitch": (layers: readonly Layer[], slide: Slide) => {
    const lower = boxOf(layers, "Unit 10")
    const upper = boxOf(layers, "Unit 20")
    return lower === undefined || upper === undefined ? [] : [((lower.y - upper.y) / 10) * scale(slide)]
  },
}
