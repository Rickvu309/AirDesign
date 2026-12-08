import type { Layer } from "../../../../testing/layers.js"

export const medicalImagePanel = {
  "medical-image-panel-matched-widths": (layers: readonly Layer[]) => {
    const widths = layers.filter(({ name }) => /^View: .+ picture$/.test(name)).map(({ box }) => box.w)
    return widths.length < 2 ? [] : [(100 * Math.min(...widths)) / Math.max(...widths)]
  },
}
