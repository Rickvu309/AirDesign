import type { Layer } from "../layers.js"
import { balanceOf } from "./card-columns.js"

export const priorityBuckets = {
  "priority-buckets-balance": (layers: readonly Layer[]) =>
    balanceOf(layers.filter(({ name }) => name.startsWith("Bucket: ")).map(({ box }) => box)),
}
