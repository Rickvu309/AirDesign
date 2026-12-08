import { isText, type Layer } from "../../../../testing/layers.js"

const part = /^Item: (.+) (icon|label|detail)$/

const itemsOf = (layers: readonly Layer[]) => {
  const items = new Map<string, Map<string, Layer>>()
  for (const layer of layers) {
    const [, key, role] = part.exec(layer.name) ?? []
    if (key === undefined || role === undefined) continue
    items.set(key, (items.get(key) ?? new Map()).set(role, layer))
  }
  return [...items.values()]
}

const contentOf = (item: ReadonlyMap<string, Layer>) => {
  const boxes = [...item.values()].map(({ box }) => box)
  const left = Math.min(...boxes.map(({ x }) => x))
  const right = Math.max(...boxes.map(({ x, w }) => x + w))
  return { left, right, top: Math.min(...boxes.map(({ y }) => y)) }
}

export const iconGrid = {
  "icon-grid-items": (layers: readonly Layer[]) => [itemsOf(layers).filter((item) => item.has("icon")).length],
  "icon-grid-icon-ratio": (layers: readonly Layer[]) =>
    itemsOf(layers).flatMap((item) => {
      const icon = item.get("icon")
      const label = item.get("label")
      return icon === undefined || label === undefined || !isText(label) ? [] : [icon.box.h / label.fontSize]
    }),
  "icon-grid-label-size": (layers: readonly Layer[]) =>
    itemsOf(layers).flatMap((item) => {
      const label = item.get("label")
      return label === undefined || !isText(label) ? [] : [label.fontSize]
    }),
  "icon-grid-gutter-share": (layers: readonly Layer[]) => {
    const placed = itemsOf(layers)
      .map(contentOf)
      .toSorted((a, b) => a.top - b.top || a.left - b.left)
    const gaps = placed.slice(1).flatMap((item, at) => {
      const before = placed[at]!
      const pitch = item.left - before.left
      return item.top === before.top ? [((item.left - before.right) / pitch) * 100] : []
    })
    return gaps.length === 0 ? [] : [Math.min(...gaps)]
  },
}
