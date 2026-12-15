import type { Layer } from "../../../../testing/layers.js"

export const empathyMap = {
  "empathy-map-quadrants": (layers: readonly Layer[]) => [
    layers.filter(({ name }) => name.startsWith("Quadrant: ")).length,
  ],
  "empathy-map-notes": (layers: readonly Layer[]) => [
    layers.filter(({ name }) => /^(Says|Thinks|Does|Feels) note /.test(name)).length,
  ],
}
