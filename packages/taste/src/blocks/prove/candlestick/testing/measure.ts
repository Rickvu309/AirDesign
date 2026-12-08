import type { Layer } from "../../../../testing/layers.js"
import { itemsOf, median } from "../../../../testing/measures/marks.js"

export const candlestick = {
  "candlestick-body-to-pitch": (layers: readonly Layer[]) => {
    const candles = itemsOf(layers, "Candle")
    const centres = [...candles, ...itemsOf(layers, "Flat")].map(({ box }) => box.x + box.w / 2).sort((a, b) => a - b)
    if (candles.length === 0 || centres.length < 2) return []
    const pitch = Math.min(...centres.slice(1).map((centre, at) => centre - centres[at]!))
    return [(100 * median(candles.map(({ box }) => box.w))) / pitch]
  },
}
