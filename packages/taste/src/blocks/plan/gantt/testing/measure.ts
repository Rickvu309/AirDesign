import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const nameOf = (layers: readonly Layer[], key: string) => layers.find(({ name }) => name === `Name: ${key}`)

export const gantt = {
  "gantt-name-share": (layers: readonly Layer[]) => {
    const names = itemsOf(layers, "Name cell")[0]
    const calendar = layers.find(({ name }) => name === "Periods")
    if (names === undefined || calendar === undefined) return []
    return [(names.box.w / (calendar.box.x + calendar.box.w - names.box.x)) * 100]
  },
  "gantt-row-pitch": (layers: readonly Layer[]) => {
    const rows = itemsOf(layers, "Task")
    return rows.slice(1).flatMap((row, at) => {
      const before = rows[at]!
      const [named, next] = [before, row].map((each) => nameOf(layers, each.name.slice("Task: ".length)))
      if (named === undefined || next === undefined || !isText(named) || !isText(next)) return []
      if (named.lines !== 1 || next.lines !== 1 || Math.abs(row.box.y - before.box.y - before.box.h) > 1) return []
      return [(row.box.y - before.box.y) / named.fontSize]
    })
  },
}
