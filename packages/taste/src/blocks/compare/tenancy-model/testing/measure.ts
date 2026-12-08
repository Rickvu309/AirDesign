import type { Layer } from "../../../../testing/layers.js"
import { zoneBoxes, zonePadding } from "../../../../testing/measures/zone-cards.js"

export const tenancyModel = {
  "tenancy-model-element-gap": (layers: readonly Layer[]) => {
    const zones = zoneBoxes(layers)
    return zones.flatMap((upper) =>
      zones.flatMap((lower) =>
        lower.y > upper.y + upper.h && lower.x < upper.x + upper.w && upper.x < lower.x + lower.w
          ? [lower.y - upper.y - upper.h]
          : [],
      ),
    )
  },
  "tenancy-model-zone-padding": zonePadding,
}
