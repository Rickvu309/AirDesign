import type { Layer } from "../../../../testing/layers.js"

export const balloon = {
  "balloon-lettered": (layers: readonly Layer[]) => [layers.filter(({ name }) => /^Balloon( 2)?$/.test(name)).length],
}
