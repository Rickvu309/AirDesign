import { isText, type Layer, type TextLayer } from "../../../../testing/layers.js"
import { commonest } from "../../../../testing/measures/marks.js"

const components = (layers: readonly Layer[]) => {
  const byId = new Map(layers.map((layer) => [layer.id, layer]))
  const componentId = (id: string) => {
    const target = byId.get(id)
    const parent = byId.get(target?.parent ?? "")
    return parent && target && parent.name === `${target.name} component` ? parent.id : id
  }
  return layers.map((layer) =>
    layer.ends ? { ...layer, ends: [componentId(layer.ends[0]), componentId(layer.ends[1])] as const } : layer,
  )
}

const elementNames = (layers: readonly Layer[]): readonly TextLayer[] => {
  const linked = new Set(layers.flatMap(({ ends }) => ends ?? []))
  return layers.filter(
    (layer): layer is TextLayer =>
      isText(layer) && (linked.has(layer.id) || (layer.name.endsWith(" words") && linked.has(layer.parent ?? ""))),
  )
}

export const architecture = {
  "architecture-element-name-size": (layers: readonly Layer[], slide: { readonly h: number }) => {
    const size = commonest(elementNames(components(layers)).map(({ fontSize }) => fontSize))
    return size === undefined ? [] : [(size * 1080) / slide.h]
  },
  "architecture-link-gap": (raw: readonly Layer[]) => {
    const layers = components(raw)
    const names = elementNames(layers)
    const size = commonest(names.map(({ fontSize }) => fontSize))
    const elements = new Set(names.map(({ id, parent, name }) => (name.endsWith(" words") ? parent : id)))
    const byId = new Map(layers.map((layer) => [layer.id, layer]))
    const enclosure = (element: Layer): Layer => {
      for (let at = element.parent; at !== undefined;) {
        const holder = byId.get(at)
        if (holder?.dash === "dash") return holder
        at = holder?.parent
      }
      return element
    }
    const gaps = layers.flatMap(({ ends }) => {
      if (ends === undefined || !ends.every((id) => elements.has(id))) return []
      const from = byId.get(ends[0])!
      const to = byId.get(ends[1])!
      const gap = (a: Layer, b: Layer, at: "x" | "y", size: "w" | "h") =>
        Math.max(b.box[at] - a.box[at] - a.box[size], a.box[at] - b.box[at] - b.box[size])
      const horizontal = gap(from, to, "x", "w")
      const vertical = gap(from, to, "y", "h")
      if (horizontal <= vertical) return [vertical]
      const gutter = gap(enclosure(from), enclosure(to), "x", "w")
      return [gutter > 0 ? gutter : horizontal]
    })
    return size === undefined || gaps.length === 0 ? [] : [Math.min(...gaps) / size]
  },
}
