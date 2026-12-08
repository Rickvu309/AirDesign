import type { Layer } from "../../../../testing/layers.js"

const daysOf = (layers: readonly Layer[]) => layers.filter(({ name }) => name.startsWith("Day: "))

export const calendarHeatMap = {
  "calendar-heat-map-geometry": (layers: readonly Layer[]) => {
    const days = daysOf(layers)
    return layers
      .filter(({ name }) => name.startsWith("Days: "))
      .map(({ name, box }) => {
        const year = name.slice("Days: ".length)
        const strip = days.filter(({ name }) => name.startsWith(`Day: ${year}-`))
        const top = Math.min(...strip.map(({ box }) => box.y))
        const bottom = Math.max(...strip.map(({ box }) => box.y + box.h))
        return ((bottom - top) / box.w) * 100
      })
  },
  "calendar-heat-map-day-square": (layers: readonly Layer[]) => daysOf(layers).map(({ box }) => (box.h / box.w) * 100),
}
