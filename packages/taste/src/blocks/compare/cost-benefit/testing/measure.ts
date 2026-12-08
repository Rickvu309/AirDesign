import { isText, type Layer } from "../../../../testing/layers.js"
import { median } from "../../../../testing/measures/marks.js"

const keyed = (layers: readonly Layer[], role: string) =>
  layers.filter(({ name }) => name.startsWith(`${role}: `)).toSorted((left, right) => left.box.x - right.box.x)

export const costBenefit = {
  "cb-net-size": (layers: readonly Layer[]) => {
    const values = keyed(layers, "Value").filter(isText)
    const net = values.find(({ name }) => name === "Value: Net")
    return net === undefined
      ? []
      : values.filter((value) => value !== net).map(({ fontSize }) => net.fontSize / fontSize)
  },
  "cb-lines": (layers: readonly Layer[]) => [keyed(layers, "Bar").filter(({ name }) => name !== "Bar: Net").length],
  "cb-bar-fill": (layers: readonly Layer[]) => {
    const bars = keyed(layers, "Bar").map(({ box }) => box)
    const pitches = bars.slice(1).map((bar, at) => bar.x - bars[at]!.x)
    return pitches.length === 0 ? [] : [median(bars.map(({ w }) => w)) / median(pitches)]
  },
}
