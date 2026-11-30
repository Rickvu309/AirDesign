import { isText, type Layer } from "../layers.js"

const numbered = (layers: readonly Layer[], kind: string) =>
  layers.filter(({ name }) => new RegExp(`^${kind} \\d+$`).test(name)).toSorted((a, b) => a.box.x - b.box.x)
const centre = ({ box }: Layer) => ({ x: box.x + box.w / 2, y: box.y + box.h / 2 })

export const howItWorks = {
  "how-it-works-marker-size": (layers: readonly Layer[]) =>
    numbered(layers, "Marker").flatMap((marker) => {
      const label = layers.find(({ name }) => name === marker.name.replace("Marker", "Label"))
      return label === undefined || !isText(label) ? [] : [marker.box.w / label.fontSize]
    }),
  "how-it-works-marker-pitch": (layers: readonly Layer[]) => {
    const markers = numbered(layers, "Marker")
    if (markers.length < 2) return []
    const pitches = markers.slice(1).map((marker, at) => {
      const [from, to] = [centre(markers[at]!), centre(marker)]
      return Math.hypot(to.x - from.x, to.y - from.y) / marker.box.w
    })
    return [Math.min(...pitches)]
  },
  "how-it-works-step-span": (layers: readonly Layer[], slide: { readonly w: number }) => {
    const columns = [...numbered(layers, "Step"), ...numbered(layers, "Note")].map(({ box }) => box)
    if (columns.length === 0) return []
    const span = Math.max(...columns.map(({ x, w }) => x + w)) - Math.min(...columns.map(({ x }) => x))
    return [(span / slide.w) * 100]
  },
}
