import { deckMeasure } from "./deck-measure.js"
import type { Plan } from "./execute-ops.js"
import type { OperationContext } from "./operation.js"

type Parts = Pick<OperationContext, "measure" | "models" | "photo" | "songs">

export function hostParts({ host, opened: { deck } }: Pick<Plan, "host" | "opened">): Parts {
  const { models, photo, songs } = host
  return {
    measure: async (views) => (await deckMeasure(host, views))?.measure,
    ...(models && {
      models: { keep: (bytes) => models.keep(deck, bytes), read: (sha256s) => models.read(deck, sha256s) },
    }),
    ...(songs && { songs: (ask) => songs(deck, ask) }),
    ...(photo && {
      photo: {
        recipes: (assets) => photo.recipes(deck, assets),
        bake: (asset, recipe) => photo.bake(deck, asset, recipe),
        shadow: (asset, shade) => photo.shadow(deck, asset, shade),
        place: (asset, ask) => photo.place(deck, asset, ask),
        split: (asset, ask) => photo.split(deck, asset, ask),
        recording: (ask) => photo.recording(deck, ask),
      },
    }),
  }
}
