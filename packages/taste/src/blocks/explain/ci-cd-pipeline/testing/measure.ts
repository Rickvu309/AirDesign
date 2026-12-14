import type { Layer } from "../../../../testing/layers.js"
import { serviceNameSizes, stageGaps, stageInsets } from "../../../../testing/measures/pipeline-columns.js"

const inkShare = 0.72
const inked = (layers: readonly Layer[], slide: { readonly h: number }) =>
  serviceNameSizes(layers).map((size) => (size * inkShare * 1080) / slide.h)

export const ciCdPipeline = {
  "ci-cd-pipeline-element-name-ink": inked,
  "ci-cd-pipeline-element-gap": stageGaps,
  "ci-cd-pipeline-zone-padding": (layers: readonly Layer[]) => stageInsets(layers),
}
