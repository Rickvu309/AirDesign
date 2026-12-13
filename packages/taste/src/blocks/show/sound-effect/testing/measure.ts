import type { Layer } from "../../../../testing/layers.js"

export const soundEffect = {
  "sound-effect-rim-share": (layers: readonly Layer[]) => {
    const at = layers.findIndex(({ name }) => name.endsWith(" rim"))
    const [rim, letter] = [layers[at], layers[at + 2]]
    return rim?.stroke === undefined || letter === undefined ? [] : [rim.stroke / 2 / letter.box.h]
  },
}
