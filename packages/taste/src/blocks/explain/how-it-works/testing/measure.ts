import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const across = (layers: readonly Layer[], role: string) => itemsOf(layers, role).toSorted((a, b) => a.box.x - b.box.x)
const centre = ({ box }: Layer) => ({ x: box.x + box.w / 2, y: box.y + box.h / 2 })

export const howItWorks = {
  "how-it-works-marker-size": (layers: readonly Layer[]) =>
    across(layers, "Marker").flatMap((marker) => {
      const label = layers.find(({ name }) => name === marker.name.replace("Marker: ", "Label: "))
      return label === undefined || !isText(label) ? [] : [marker.box.w / label.fontSize]
    }),
  "how-it-works-marker-pitch": (layers: readonly Layer[]) => {
    const markers = across(layers, "Marker")
    if (markers.length < 2) return []
    const pitches = markers.slice(1).map((marker, at) => {
      const [from, to] = [centre(markers[at]!), centre(marker)]
      return Math.hypot(to.x - from.x, to.y - from.y) / marker.box.w
    })
    return [Math.min(...pitches)]
  },
  "how-it-works-step-span": (layers: readonly Layer[], slide: { readonly w: number }) => {
    const columns = [...itemsOf(layers, "Step"), ...itemsOf(layers, "Note")].map(({ box }) => box)
    if (columns.length === 0) return []
    const span = Math.max(...columns.map(({ x, w }) => x + w)) - Math.min(...columns.map(({ x }) => x))
    return [(span / slide.w) * 100]
  },
}
