import type { Layer } from "../../../../testing/layers.js"

export const persona = {
  "persona-exhibit-proportion": (layers: readonly Layer[]) =>
    layers.filter(({ name }) => name === "Persona").map(({ box }) => box.w / box.h),
  "persona-portrait-share": (layers: readonly Layer[]) => {
    const card = layers.find(({ name }) => name === "Persona")
    return card === undefined
      ? []
      : layers.filter(({ name }) => name === "Portrait").map(({ box }) => (100 * box.w) / card.box.w)
  },
}
