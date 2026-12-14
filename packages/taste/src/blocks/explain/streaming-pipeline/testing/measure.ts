import type { Layer } from "../../../../testing/layers.js"
import { stageGaps, stageInsets } from "../../../../testing/measures/pipeline-columns.js"

export const streamingPipeline = {
  "streaming-pipeline-peer-gap": stageGaps,
  "streaming-pipeline-zone-padding": (layers: readonly Layer[]) => stageInsets(layers),
}
