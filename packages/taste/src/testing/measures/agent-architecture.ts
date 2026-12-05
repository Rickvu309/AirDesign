import type { Layer } from "../layers.js"
import { dataPipeline } from "./data-pipeline.js"

export const agentArchitecture = {
  "agent-architecture-peer-gap": (layers: readonly Layer[]) => dataPipeline["data-pipeline-peer-gap"](layers),
}
