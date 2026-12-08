import type { Layer } from "../../../../testing/layers.js"
import { gapDown, insetOf, nameInk } from "../../../../testing/measures/grid-cells.js"

type Slide = { readonly w: number; readonly h: number }

export const subnetPlan = {
  "subnet-plan-element-name-ink": (layers: readonly Layer[], slide: Slide) => nameInk(layers, "Tier: Public", slide),
  "subnet-plan-sampled-gap": (layers: readonly Layer[], slide: Slide) =>
    gapDown(layers, "Subnet: public-1a", "Subnet: app-1a", slide),
  "subnet-plan-zone-inset": (layers: readonly Layer[], slide: Slide) =>
    insetOf(layers, "eu-west-1a", "Subnet: public-1a route table", slide),
}
