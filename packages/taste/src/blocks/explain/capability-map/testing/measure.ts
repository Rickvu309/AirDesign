import type { Layer } from "../../../../testing/layers.js"

const scale = (slide: { readonly w: number; readonly h: number }) => Math.min(1920 / slide.w, 1080 / slide.h)
const boxOf = (layers: readonly Layer[], name: string) => layers.find((layer) => layer.name === name)?.box

export const capabilityMap = {
  "capability-map-part-gap": (layers: readonly Layer[], slide: { readonly w: number; readonly h: number }) => {
    const first = boxOf(layers, "Domain: Customer")
    const next = boxOf(layers, "Domain: Products")
    return first === undefined || next === undefined ? [] : [(next.x - first.x - first.w) * scale(slide)]
  },
  "capability-map-zone-inset": (layers: readonly Layer[], slide: { readonly w: number; readonly h: number }) => {
    const domain = boxOf(layers, "Domain: Customer")
    const capability = boxOf(layers, "Capability group: Win customers")
    return domain === undefined || capability === undefined ? [] : [(capability.x - domain.x) * scale(slide)]
  },
}
