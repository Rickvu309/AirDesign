import type { Layer } from "../../../../testing/layers.js"
import { dataPipeline } from "../../data-pipeline/testing/measure.js"
import { elementNameSize } from "../../../../testing/measures/stage-names.js"

export const ragPipeline = {
  "rag-pipeline-element-name-size": elementNameSize,
  "rag-pipeline-peer-gap": (layers: readonly Layer[]) => dataPipeline["data-pipeline-peer-gap"](layers),
  "rag-pipeline-zone-padding": (layers: readonly Layer[]) => dataPipeline["data-pipeline-zone-padding"](layers),
}
