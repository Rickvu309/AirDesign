import type { Layer } from "../layers.js"
import { dataPipeline } from "./data-pipeline.js"

export const mlopsLifecycle = {
  "mlops-lifecycle-zone-padding": (layers: readonly Layer[]) => dataPipeline["data-pipeline-zone-padding"](layers),
}
