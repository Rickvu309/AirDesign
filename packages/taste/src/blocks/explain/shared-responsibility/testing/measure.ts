import type { Layer } from "../../../../testing/layers.js"
import { gapAcross, gapDown, nameInk } from "../../../../testing/measures/grid-cells.js"

type Slide = { readonly w: number; readonly h: number }

export const sharedResponsibility = {
  "shared-responsibility-element-name-ink": (layers: readonly Layer[], slide: Slide) =>
    nameInk(layers, "Model: IaaS", slide),
  "shared-responsibility-sampled-gap": (layers: readonly Layer[], slide: Slide) =>
    gapDown(layers, "Owner: Customer data in IaaS", "Owner: Configurations and settings in IaaS", slide),
  "shared-responsibility-zone-inset": (layers: readonly Layer[], slide: Slide) =>
    gapAcross(layers, "Layer: Customer data", "Owner: Customer data in IaaS", slide),
}
