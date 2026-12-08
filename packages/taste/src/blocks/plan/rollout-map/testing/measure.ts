import type { Layer } from "../../../../testing/layers.js"

export const rolloutMap = {
  "rollout-map-phase-count": (layers: readonly Layer[]) => [
    layers.filter(({ name, chars }) => name.startsWith("Phase key range ") && chars !== undefined).length,
  ],
  "rollout-map-swatch-aspect": (layers: readonly Layer[]) =>
    layers
      .filter(({ name, path }) => name.startsWith("Phase key swatch ") && path !== undefined)
      .map(({ box }) => box.w / box.h),
}
