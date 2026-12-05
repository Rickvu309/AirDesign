import type { Layer } from "../layers.js"
import { clearGap, nameInk } from "./step-route.js"

export const dynamicView = {
  "dynamic-view-name-ink": (layers: readonly Layer[], slide: { readonly h: number }) =>
    nameInk(layers, "Customer", slide),
  "dynamic-view-connected-gap": (layers: readonly Layer[]) => clearGap(layers, "Customer", "Banking web"),
  "dynamic-view-boundary-clearance": (layers: readonly Layer[]) => {
    const zone = layers.find(({ name }) => name === "Internet banking")
    const part = layers.find(({ name }) => name === "Banking web")
    if (zone === undefined || part === undefined) return []
    return [part.box.x - zone.box.x - (zone.stroke ?? 0)]
  },
}
