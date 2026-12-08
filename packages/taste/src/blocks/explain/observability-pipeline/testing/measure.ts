import { isText, type Layer } from "../../../../testing/layers.js"

const inkShare = 0.72

const stages = (layers: readonly Layer[]) => {
  const system = layers.find(({ name }) => name === "System")
  return layers.filter(({ parent, dash }) => parent === system?.id && dash === "dash")
}

const cardsIn = (layers: readonly Layer[], { id, name }: Layer) => {
  const parts = layers.find((layer) => layer.parent === id && layer.name === `${name} parts`)
  const column = layers.find((layer) => layer.parent === parts?.id && layer.name === `${name} column`)
  return layers.filter(({ parent }) => parent === column?.id)
}

const firstText = (layers: readonly Layer[], card: Layer): Layer | undefined =>
  isText(card)
    ? card
    : layers
        .filter(({ parent }) => parent === card.id)
        .map((child) => firstText(layers, child))
        .find((found) => found !== undefined)

export const observabilityPipeline = {
  "observability-pipeline-element-name-size": (layers: readonly Layer[], slide: { readonly h: number }) =>
    stages(layers).flatMap((stage) =>
      cardsIn(layers, stage).flatMap((card) => {
        const text = firstText(layers, card)
        return text?.fontSize === undefined ? [] : [(text.fontSize * inkShare * 1080) / slide.h]
      }),
    ),
  "observability-pipeline-peer-gap": (layers: readonly Layer[]) =>
    stages(layers)
      .slice(1)
      .map(({ box }, index) => {
        const before = stages(layers)[index]!.box
        return box.x - before.x - before.w
      }),
  "observability-pipeline-zone-padding": (layers: readonly Layer[]) =>
    stages(layers).flatMap((stage) => cardsIn(layers, stage).map((card) => card.box.x - stage.box.x)),
}
