import type { Layer } from "../../../../testing/layers.js"

const roles = (layers: readonly Layer[]) => {
  const system = layers.find(({ name }) => name === "System")
  return layers.filter(({ parent, dash }) => parent === system?.id && dash === "dash")
}

export const migrationFlow = {
  "migration-flow-handoff-gap": (layers: readonly Layer[]) =>
    roles(layers)
      .slice(1)
      .map(({ box }, index) => {
        const before = roles(layers)[index]!.box
        return box.x - before.x - before.w
      }),
  "migration-flow-zone-padding": (layers: readonly Layer[]) =>
    roles(layers).flatMap(({ id, name, box }) => {
      const parts = layers.find((layer) => layer.parent === id && layer.name === `${name} parts`)
      const column = layers.find((layer) => layer.parent === parts?.id && layer.name === `${name} column`)
      return layers.filter(({ parent }) => parent === column?.id).map((card) => card.box.x - box.x)
    }),
}
