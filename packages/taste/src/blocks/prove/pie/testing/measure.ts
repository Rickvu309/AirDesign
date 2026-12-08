import type { Layer } from "../../../../testing/layers.js"
import { itemsOf, spanOf } from "../../../../testing/measures/marks.js"

const percent = 100

const radii = (path: string) => [...path.matchAll(/A([0-9.]+) /g)].map(([, rx]) => Number(rx))

export const pie = {
  "pie-diameter": (layers: readonly Layer[], slide: { readonly h: number }) => {
    const slices = itemsOf(layers, "Slice").map(({ box }) => box)
    if (slices.length === 0) return []
    const { from, to } = spanOf(slices, "x", "w")
    return [((to - from) / slide.h) * percent]
  },
  "pie-donut-hole": (layers: readonly Layer[]) =>
    itemsOf(layers, "Slice").flatMap(({ path }) => {
      const [outer, inner] = radii(path ?? "")
      return outer === undefined || inner === undefined ? [] : [inner / outer]
    }),
}
