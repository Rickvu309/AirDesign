import { isText, type Layer } from "../../../../testing/layers.js"

function headColumns(layers: readonly Layer[]) {
  const root = layers.find(({ parent }) => parent === undefined)
  const header = layers.find(({ parent, name }) => root !== undefined && parent === root.id && name === "Header")
  return header === undefined ? [] : layers.filter(({ parent }) => parent === header.id).map(({ box }) => box)
}

export const ownersTable = {
  "owners-table-task-share": (layers: readonly Layer[]) => {
    const [task, ...roles] = headColumns(layers)
    if (task === undefined || roles.length === 0) return []
    const right = Math.max(...roles.map(({ x, w }) => x + w))
    return [((roles[0]!.x - task.x) / (right - task.x)) * 100]
  },
  "owners-table-role-pitch": (layers: readonly Layer[]) => {
    const [, ...roles] = headColumns(layers)
    const letters = layers.filter((layer) => layer.name === "Letters" && isText(layer))
    const size = letters.find(isText)?.fontSize
    if (size === undefined || roles.length < 2) return []
    const centre = ({ x, w }: Layer["box"]) => x + w / 2
    return roles.slice(1).map((role, at) => (centre(role) - centre(roles[at]!)) / size)
  },
}
