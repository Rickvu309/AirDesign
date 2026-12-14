import { isText, type Layer, type TextLayer } from "../layers.js"
import { commonest } from "./marks.js"

const posterStages = (layers: readonly Layer[], holder = layers.find(({ name }) => name === "System")) =>
  layers.filter(({ parent, dash }) => parent === holder?.id && dash === "dash")

const posterCards = (layers: readonly Layer[], { id, name }: Layer) => {
  const parts = layers.find((layer) => layer.parent === id && layer.name === `${name} parts`)
  const column = layers.find((layer) => layer.parent === parts?.id && layer.name === `${name} column`)
  return layers.filter(({ parent, name: card }) => parent === column?.id && !card.endsWith(" note"))
}

const slideStages = (layers: readonly Layer[]) => {
  const system = layers.find(({ name }) => name === "System")
  const heads = new Set(
    layers.filter(({ name }) => name.endsWith(" heading") || name.endsWith(" tab")).map(({ parent }) => parent),
  )
  return layers.filter(({ parent, id }) => parent === system?.id && heads.has(id)).toSorted((a, b) => a.box.x - b.box.x)
}

type Box = Layer["box"]

const gapsOf = (boxes: readonly Box[]) => boxes.slice(1).map(({ x }, index) => x - boxes[index]!.x - boxes[index]!.w)

const union = (boxes: readonly Box[]): Box => {
  const left = Math.min(...boxes.map(({ x }) => x))
  const top = Math.min(...boxes.map(({ y }) => y))
  return {
    x: left,
    y: top,
    w: Math.max(...boxes.map(({ x, w }) => x + w)) - left,
    h: Math.max(...boxes.map(({ y, h }) => y + h)) - top,
  }
}

const services = (layers: readonly Layer[]) => {
  const named = new Map(layers.map((layer) => [layer.name, layer]))
  return layers.flatMap((words) => {
    if (!words.name.endsWith(" words")) return []
    const tile = named.get(words.name.slice(0, -" words".length))
    const ink = layers
      .filter((layer): layer is TextLayer => layer.parent === words.id && isText(layer))
      .map((text) => text.ink)
    return [{ words: words.box, footprint: union([...(tile === undefined ? [] : [tile.box]), ...ink]) }]
  })
}

const across = (outer: Box, inner: Box) => inner.x >= outer.x - 1 && inner.x + inner.w <= outer.x + outer.w + 1

const footprintOf = (layers: readonly Layer[], stage: Layer) => {
  const field = layers.find(({ name }) => name === `${stage.name} field`)
  if (field !== undefined) return field.box
  const heading = layers.find(({ name, parent }) => parent === stage.id && name === `${stage.name} heading`)
  const inside = services(layers)
    .filter(({ words }) => across(stage.box, words))
    .map(({ footprint }) => footprint)
  return union([...(heading !== undefined && isText(heading) ? [heading.ink] : []), ...inside])
}

export const stageGaps = (layers: readonly Layer[]) => {
  const poster = posterStages(layers)
  if (poster.length > 0) return gapsOf(poster.map(({ box }) => box))
  return gapsOf(slideStages(layers).map((stage) => footprintOf(layers, stage)))
}

const inside = (outer: Box, inner: Box) =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  inner.x + inner.w <= outer.x + outer.w &&
  inner.y + inner.h <= outer.y + outer.h

export const stageInsets = (layers: readonly Layer[], holder?: Layer) => {
  const poster = posterStages(layers, holder)
  if (poster.length > 0)
    return poster.flatMap((stage) => posterCards(layers, stage).map((card) => card.box.x - stage.box.x))
  const all = services(layers)
  return layers
    .filter(({ name }) => name.endsWith(" field"))
    .flatMap((field) => {
      const insets = all
        .filter(({ words }) => inside(field.box, words))
        .map(({ footprint }) => footprint.x - field.box.x)
      return insets.length === 0 ? [] : [Math.min(...insets)]
    })
}

const firstText = (layers: readonly Layer[], card: Layer): Layer | undefined =>
  isText(card)
    ? card
    : layers
        .filter(({ parent }) => parent === card.id)
        .map((child) => firstText(layers, child))
        .find((found) => found !== undefined)

export const serviceNameSizes = (layers: readonly Layer[]) => {
  const poster = posterStages(layers)
  if (poster.length > 0)
    return poster.flatMap((stage) =>
      posterCards(layers, stage).flatMap((card) => {
        const text = firstText(layers, card)
        return text?.fontSize === undefined ? [] : [text.fontSize]
      }),
    )
  const byId = new Map(layers.map((layer) => [layer.id, layer]))
  return layers.flatMap((layer) =>
    isText(layer) &&
    layer.fontSize !== undefined &&
    layer.name.endsWith(" name") &&
    byId.get(layer.parent ?? "")?.name === `${layer.name.slice(0, -" name".length)} words`
      ? [layer.fontSize]
      : [],
  )
}

export const peerGap = stageGaps
export const zonePadding = (layers: readonly Layer[]) => stageInsets(layers)

const inkShare = 0.72

export const elementNameSize = (layers: readonly Layer[], slide: { readonly h: number }) => {
  const size = commonest(serviceNameSizes(layers))
  return size === undefined ? [] : [(size * inkShare * 1080) / slide.h]
}
