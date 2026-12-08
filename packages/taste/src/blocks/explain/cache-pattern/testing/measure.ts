import type { Layer } from "../../../../testing/layers.js"
import { serviceGaps, serviceNameInk } from "../../../../testing/measures/service-row.js"

export const cachePattern = {
  "cache-pattern-name-ink": (layers: readonly Layer[], slide: { readonly w: number; readonly h: number }) =>
    serviceNameInk(layers, "Catalogue", "C", slide),
  "cache-pattern-app-cache-gap": (layers: readonly Layer[]) => serviceGaps(layers, ["Catalogue", "Redis"]),
}
