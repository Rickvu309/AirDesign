import type { Layer } from "../../../../testing/layers.js"
import { stageGaps, stageInsets } from "../../../../testing/measures/pipeline-columns.js"

export const queueWorkers = {
  "queue-workers-sampled-gap": stageGaps,
  "queue-workers-zone-inset": (layers: readonly Layer[]) => stageInsets(layers),
}
