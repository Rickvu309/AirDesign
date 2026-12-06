import type { Layer } from "../layers.js"
import { zonePadding } from "./zone-cards.js"

const proxyGap = (layers: readonly Layer[]) => {
  const [one, two] = ["Checkout sidecar", "Payments sidecar"].map((name) => layers.find((layer) => layer.name === name))
  return one === undefined || two === undefined ? [] : [two.box.y - one.box.y - one.box.h]
}

export const serviceMesh = {
  "service-mesh-sampled-gap": proxyGap,
  "service-mesh-zone-inset": zonePadding,
}
