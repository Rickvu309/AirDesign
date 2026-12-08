import type { Layer } from "../../../../testing/layers.js"

const mark = /^Steps \d+$/u

export const progressTracker = {
  "progress-tracker-steps": (layers: readonly Layer[]) => [layers.filter(({ name }) => mark.test(name)).length],
}
