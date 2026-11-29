import type { Layer } from "../layers.js"

const median = (values: readonly number[]) => {
  const sorted = values.toSorted((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}
const named = (layers: readonly Layer[], name: string) =>
  layers.filter((layer) => layer.name === name).toSorted((a, b) => a.box.x - b.box.x)

export const timeline = {
  "timeline-axis-span": (layers: readonly Layer[]) => {
    const axis = [...named(layers, "Marker"), ...named(layers, "Line")]
    if (axis.length === 0 || layers.length === 0) return []
    const span = (found: readonly Layer[]) =>
      Math.max(...found.map(({ box }) => box.x + box.w)) - Math.min(...found.map(({ box }) => box.x))
    return [(span(axis) / span(layers)) * 100]
  },
  "timeline-events-per-axis": (layers: readonly Layer[]) => [named(layers, "Marker").length],
  "timeline-label-pitch-ratio": (layers: readonly Layer[]) => {
    const markers = named(layers, "Marker")
    const labels = named(layers, "Label")
    if (markers.length < 2 || labels.length === 0) return []
    const pitches = markers.slice(1).map((marker, at) => marker.box.x - markers[at]!.box.x)
    return [median(labels.map(({ box }) => box.w)) / median(pitches)]
  },
}
