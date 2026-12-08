import type { Layer } from "../../../../testing/layers.js"
import { dataPipeline } from "../../data-pipeline/testing/measure.js"

export const mlopsLifecycle = {
  "mlops-lifecycle-zone-padding": (layers: readonly Layer[]) => dataPipeline["data-pipeline-zone-padding"](layers),
}
