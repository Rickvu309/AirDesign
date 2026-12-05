import { isText, type Layer, type TextLayer } from "../layers.js"
import { commonest } from "./marks.js"

const named = (layers: readonly Layer[]): readonly TextLayer[] => {
  const linked = new Set(layers.flatMap(({ ends }) => ends ?? []))
  return layers.filter(
    (layer): layer is TextLayer =>
      isText(layer) &&
      (linked.has(layer.id) ||
        ((layer.name.endsWith(" words") || layer.name.endsWith(" name")) && linked.has(layer.parent ?? ""))),
  )
}

export const elementNameSize = (layers: readonly Layer[], slide: { readonly h: number }) => {
  const size = commonest(named(layers).map(({ fontSize }) => fontSize))
  return size === undefined ? [] : [(size * 1080) / slide.h]
}

export function zonePadding(layers: readonly Layer[], holder: Layer | undefined) {
  const zones = layers.filter(({ parent, dash }) => parent === holder?.id && dash === "dash")
  return zones.flatMap(({ id, name, box }) => {
    const parts = layers.find((layer) => layer.parent === id && layer.name === `${name} parts`)
    const column = layers.find((layer) => layer.parent === parts?.id && layer.name === `${name} column`)
    return layers.filter(({ parent }) => parent === column?.id).map((card) => card.box.x - box.x)
  })
}
