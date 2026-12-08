import type { Layer } from "../../../../testing/layers.js"
import { boxOf, scale } from "../../../../testing/measures/grid-cells.js"

type Slide = { readonly w: number; readonly h: number }

export const contextMap = {
  "context-map-sampled-gap": (layers: readonly Layer[], slide: Slide) => {
    const policy = boxOf(layers, "Policy")
    const claims = boxOf(layers, "Claims")
    const billing = boxOf(layers, "Billing")
    if (policy === undefined || claims === undefined || billing === undefined) return []
    return [(claims.x - policy.x - policy.w) * scale(slide), (billing.y - policy.y - policy.h) * scale(slide)]
  },
}
