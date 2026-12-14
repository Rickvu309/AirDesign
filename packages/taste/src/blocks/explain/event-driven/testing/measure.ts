import type { Layer } from "../../../../testing/layers.js"
import { serviceNameSizes, stageGaps, stageInsets } from "../../../../testing/measures/pipeline-columns.js"

const inkShare = 0.72
const inked = (layers: readonly Layer[], slide: { readonly h: number }) =>
  serviceNameSizes(layers).map((size) => (size * inkShare * 1080) / slide.h)

export const eventDriven = {
  "event-driven-element-name-size": inked,
  "event-driven-peer-gap": stageGaps,
  "event-driven-zone-padding": (layers: readonly Layer[]) => stageInsets(layers),
}
