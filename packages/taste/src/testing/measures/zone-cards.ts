import { isText, type Layer } from "../layers.js"

type Box = Layer["box"]

const edge = (layer: Layer | undefined) => layer?.dash !== undefined

export function zoneBoxes(layers: readonly Layer[]): readonly Box[] {
  const byName = new Map(layers.map((layer) => [layer.name, layer]))
  return layers.flatMap(({ name, box, dash, filled }) => {
    if (box.w === 0 || box.h === 0) return []
    const titled =
      byName.has(`${name} heading`) || byName.has(`${name} tab`) || byName.has(`${name.replace(/ field$/, "")} tab`)
    const edged = edge(byName.get(`${name} left`)) && edge(byName.get(`${name} top`))
    const tinted = filled === true && dash === undefined && titled
    return dash === "dash" || (dash === "solid" && titled) || edged || tinted ? [box] : []
  })
}

const holds = (outer: Box, inner: Box) =>
  outer.x <= inner.x &&
  outer.y <= inner.y &&
  outer.x + outer.w >= inner.x + inner.w &&
  outer.y + outer.h >= inner.y + inner.h

export function cardOf(layer: Layer, byId: ReadonlyMap<string, Layer>): Layer {
  const parent = layer.parent === undefined ? undefined : byId.get(layer.parent)
  return parent !== undefined && parent.name === `${layer.name} component` ? parent : layer
}

export function cardTexts(layers: readonly Layer[]): readonly Layer[] {
  const byId = new Map(layers.map((layer) => [layer.id, layer]))
  const cards = new Set(linkedCards(layers).flatMap(([from, to]) => [from.id, to.id]))
  const inCard = (layer: Layer) => {
    for (let at: string | undefined = layer.id; at !== undefined; at = byId.get(at)?.parent)
      if (cards.has(at)) return true
    return false
  }
  return layers.filter((layer) => isText(layer) && inCard(layer))
}

export function linkedCards(layers: readonly Layer[]): readonly (readonly [Layer, Layer])[] {
  const byId = new Map(layers.map((layer) => [layer.id, layer]))
  const inKey = (layer: Layer): boolean => {
    for (
      let at: Layer | undefined = layer;
      at !== undefined;
      at = at.parent === undefined ? undefined : byId.get(at.parent)
    )
      if (at.name === "Key") return true
    return false
  }
  return layers.flatMap((layer) => {
    const { ends } = layer
    if (inKey(layer)) return []
    const from = ends === undefined ? undefined : byId.get(ends[0])
    const to = ends === undefined ? undefined : byId.get(ends[1])
    return from === undefined || to === undefined ? [] : [[cardOf(from, byId), cardOf(to, byId)] as const]
  })
}

export function zonePadding(layers: readonly Layer[]): readonly number[] {
  const zones = zoneBoxes(layers)
  const cards = new Set(linkedCards(layers).flat())
  return [...cards].flatMap(({ box }) => {
    const holder = zones.filter((zone) => holds(zone, box)).toSorted((one, two) => one.w * one.h - two.w * two.h)[0]
    return holder === undefined ? [] : [Math.min(box.x - holder.x, holder.x + holder.w - box.x - box.w)]
  })
}

export function zoneInsets(layers: readonly Layer[]): readonly number[] {
  const zones = zoneBoxes(layers)
  const cards = new Set(linkedCards(layers).flat())
  const nearest = new Map<Box, number>()
  for (const { box } of cards) {
    const holder = zones.filter((zone) => holds(zone, box)).toSorted((one, two) => one.w * one.h - two.w * two.h)[0]
    if (holder === undefined) continue
    const inset = Math.min(box.x - holder.x, holder.x + holder.w - box.x - box.w)
    nearest.set(holder, Math.min(nearest.get(holder) ?? Infinity, inset))
  }
  return [...nearest.values()]
}

export const posterInsets = (layers: readonly Layer[]) =>
  layers.some(({ name }) => name.endsWith(" poster")) ? zoneInsets(layers) : zonePadding(layers)

export const cardNames = (layers: readonly Layer[]): readonly Layer[] =>
  cardTexts(layers).filter(({ name }) => name.endsWith(" name"))
