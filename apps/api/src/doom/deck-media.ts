import * as doom from "@airdesign/doom"
import { storedModelsIn } from "@airdesign/taste"

export function deckMedia(fold: doom.Doom): ReadonlySet<string> {
  const deck = doom.deckNode(fold)
  const models = deck === undefined ? [] : storedModelsIn([deck, ...doom.descendantsOf(fold, deck.id)])
  return new Set([...doom.imageAssets(fold), ...models, ...doom.filmMedia(fold)])
}
