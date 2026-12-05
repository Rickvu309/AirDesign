import type { Layer } from "../layers.js"
import { dataPipeline } from "./data-pipeline.js"
import { elementNameSize } from "./stage-names.js"

export const iotEdge = {
  "iot-edge-element-name-size": elementNameSize,
  "iot-edge-peer-gap": (layers: readonly Layer[]) => dataPipeline["data-pipeline-peer-gap"](layers),
  "iot-edge-zone-padding": (layers: readonly Layer[]) => dataPipeline["data-pipeline-zone-padding"](layers),
}
