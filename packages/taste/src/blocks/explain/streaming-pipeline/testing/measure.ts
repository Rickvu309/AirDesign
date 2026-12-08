import type { Layer } from "../../../../testing/layers.js"

const stages = (layers: readonly Layer[]) => {
  const system = layers.find(({ name }) => name === "System")
  return layers.filter(({ parent, dash }) => parent === system?.id && dash === "dash")
}

const cardsIn = (layers: readonly Layer[], { id, name }: Layer) => {
  const parts = layers.find((layer) => layer.parent === id && layer.name === `${name} parts`)
  const column = layers.find((layer) => layer.parent === parts?.id && layer.name === `${name} column`)
  return layers.filter(({ parent, name: card }) => parent === column?.id && !card.endsWith(" note"))
}

export const streamingPipeline = {
  "streaming-pipeline-peer-gap": (layers: readonly Layer[]) =>
    stages(layers)
      .slice(1)
      .map(({ box }, index) => {
        const before = stages(layers)[index]!.box
        return box.x - before.x - before.w
      }),
  "streaming-pipeline-zone-padding": (layers: readonly Layer[]) =>
    stages(layers).flatMap((stage) => cardsIn(layers, stage).map((card) => card.box.x - stage.box.x)),
}
