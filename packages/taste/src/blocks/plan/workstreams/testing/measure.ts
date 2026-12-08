import type { Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

function axisOf(layers: readonly Layer[]) {
  const time = layers.find(({ name }) => name === "Periods")
  const lanes = itemsOf(layers, "Lane").filter(({ name }) => !name.endsWith(" owner") && !name.endsWith(" content"))
  if (time === undefined || lanes.length === 0) return undefined
  const from = Math.min(...lanes.map(({ box }) => box.x))
  return { time, lanes, width: time.box.x + time.box.w - from }
}

export const workstreams = {
  "workstreams-lane-label-share": (layers: readonly Layer[]) => {
    const axis = axisOf(layers)
    if (axis === undefined) return []
    return axis.lanes.flatMap(({ name }) => {
      const band = layers.find((layer) => layer.name === `${name} owner`)
      return band === undefined ? [] : [(band.box.w / axis.width) * 100]
    })
  },
  "workstreams-time-share": (layers: readonly Layer[]) => {
    const axis = axisOf(layers)
    return axis === undefined ? [] : [(axis.time.box.w / axis.width) * 100]
  },
}
