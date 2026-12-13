import type { Layer } from "../../../../testing/layers.js"

const scale = (slide: { readonly w: number; readonly h: number }) => Math.min(1920 / slide.w, 1080 / slide.h)
const boxOf = (layers: readonly Layer[], name: string) => layers.find((layer) => layer.name === name)?.box

export const dataMesh = {
  "data-mesh-peer-gap": (layers: readonly Layer[], slide: { readonly w: number; readonly h: number }) => {
    const domain = boxOf(layers, "Orders domain")
    const middle = boxOf(layers, "Governance")
    if (domain === undefined || middle === undefined) return []
    const clear = Math.max(middle.x - domain.x - domain.w, domain.x - middle.x - middle.w)
    return [clear * scale(slide)]
  },
  "data-mesh-zone-padding": (layers: readonly Layer[], slide: { readonly w: number; readonly h: number }) => {
    const domain = boxOf(layers, "Orders domain")
    const product = boxOf(layers, "Orders")
    return domain === undefined || product === undefined ? [] : [(product.x - domain.x) * scale(slide)]
  },
}
