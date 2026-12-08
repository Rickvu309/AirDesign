import type { Layer } from "../../../../testing/layers.js"

const circles = (layers: readonly Layer[]) => layers.filter(({ name }) => name.startsWith("Set: "))

export const venn = {
  "venn-centre-gap": (layers: readonly Layer[]) => {
    const found = circles(layers)
    const centre = ({ box }: Layer) => ({ x: box.x + box.w / 2, y: box.y + box.h / 2 })
    const gaps = found.flatMap((one, at) =>
      found.slice(at + 1).map((two) => {
        const [a, b] = [centre(one), centre(two)]
        return Math.hypot(a.x - b.x, a.y - b.y) / Math.max(one.box.w, two.box.w)
      }),
    )
    return gaps.length === 0 ? [] : [Math.min(...gaps)]
  },
  "venn-set-count": (layers: readonly Layer[]) => {
    const found = circles(layers)
    return found.length === 0 ? [] : [found.length]
  },
}
