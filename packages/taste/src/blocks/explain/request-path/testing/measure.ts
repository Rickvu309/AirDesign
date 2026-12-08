import type { Layer } from "../../../../testing/layers.js"
import { serviceGaps, serviceNameInk } from "../../../../testing/measures/service-row.js"

export const requestPath = {
  "request-path-name-ink": (layers: readonly Layer[], slide: { readonly w: number; readonly h: number }) =>
    serviceNameInk(layers, "Load balancer", "L", slide),
  "request-path-hop-gap": (layers: readonly Layer[]) =>
    serviceGaps(layers, [
      ...(layers.some(({ name }) => name === "Edge") ? ["Edge"] : []),
      "Load balancer",
      "Checkout API",
      "Orders store",
    ]),
}
