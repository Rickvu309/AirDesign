import type { Layer } from "../../../../testing/layers.js"

export const peerStrip = {
  "peer-strip-exhibit-proportion": (layers: readonly Layer[]) => {
    const scale = layers.find(({ name }) => name === "Scale")
    return scale === undefined ? [] : [scale.box.w / scale.box.h]
  },
  "peer-strip-focal-size": (layers: readonly Layer[]) => {
    const scale = layers.find(({ name }) => name === "Scale")
    const focal = layers.filter(({ name }) => name.startsWith("Value: ")).toSorted((a, b) => b.box.h - a.box.h)[0]
    return scale === undefined || focal === undefined ? [] : [focal.box.h / scale.box.h]
  },
}
