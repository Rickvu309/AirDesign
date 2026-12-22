import type * as doom from "@airdesign/doom"

import type { DeckHost } from "./deck-host.js"
import { deckMeasure } from "./deck-measure.js"

const laysOutFirst = (intent: doom.Intent) =>
  intent.op === "remove" ||
  intent.op === "ungroup" ||
  intent.op === "replace" ||
  (intent.op === "update" && intent.resize !== undefined)

export async function leavingMeasure(
  host: Pick<DeckHost, "measure">,
  folds: readonly doom.Doom[],
  intents: readonly doom.Intent[],
): Promise<doom.Measure | undefined> {
  return intents.some(laysOutFirst) ? (await deckMeasure(host, folds))?.measure : undefined
}
