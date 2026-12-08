import type { Layer } from "../../../../testing/layers.js"

const scale = (slide: { readonly w: number; readonly h: number }) => Math.min(1920 / slide.w, 1080 / slide.h)
const boxOf = (layers: readonly Layer[], name: string) => layers.find((layer) => layer.name === name)?.box

export const dataMesh = {
  "data-mesh-peer-gap": (layers: readonly Layer[], slide: { readonly w: number; readonly h: number }) => {
    const domain = boxOf(layers, "Orders domain")
    const middle = boxOf(layers, "Governance")
    return domain === undefined || middle === undefined ? [] : [(middle.x - domain.x - domain.w) * scale(slide)]
  },
  "data-mesh-zone-padding": (layers: readonly Layer[], slide: { readonly w: number; readonly h: number }) => {
    const domain = boxOf(layers, "Orders domain")
    const product = boxOf(layers, "Orders")
    return domain === undefined || product === undefined ? [] : [(product.x - domain.x) * scale(slide)]
  },
}
