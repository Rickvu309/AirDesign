import type { Layer } from "../../../../testing/layers.js"
import { dataPipeline } from "../../data-pipeline/testing/measure.js"

export const agentArchitecture = {
  "agent-architecture-peer-gap": (layers: readonly Layer[]) => dataPipeline["data-pipeline-peer-gap"](layers),
}
