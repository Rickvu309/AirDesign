import type { Layer } from "../../../../testing/layers.js"
import { balanceOf } from "../../../../testing/measures/card-columns.js"

export const priorityBuckets = {
  "priority-buckets-balance": (layers: readonly Layer[]) =>
    balanceOf(layers.filter(({ name }) => name.startsWith("Bucket: ")).map(({ box }) => box)),
}
