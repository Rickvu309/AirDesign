import type { Layer } from "../layers.js"

export const iceberg = {
  "iceberg-level-count": (layers: readonly Layer[]) => [layers.filter(({ name }) => name.startsWith("Depth: ")).length],
}
