import type { Layer } from "../../../../testing/layers.js"
import { stageGaps, stageInsets } from "../../../../testing/measures/pipeline-columns.js"

export const migrationFlow = {
  "migration-flow-handoff-gap": stageGaps,
  "migration-flow-zone-padding": (layers: readonly Layer[]) => stageInsets(layers),
}
