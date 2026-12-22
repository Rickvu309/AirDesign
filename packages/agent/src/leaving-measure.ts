import * as doom from "@airdesign/doom"

import type { DeckHost } from "./deck-host.js"
import { deckMeasure } from "./deck-measure.js"

const resizesGroup = (fold: doom.Doom | undefined, { box, target }: Extract<doom.Intent, { op: "update" }>) =>
  box !== undefined && doom.isGroup(fold?.nodes.get(target as doom.NodeId))

const laysOutFirst = (fold: doom.Doom | undefined, intent: doom.Intent) =>
  intent.op === "remove" ||
  intent.op === "ungroup" ||
  intent.op === "replace" ||
  (intent.op === "update" && (intent.resize !== undefined || resizesGroup(fold, intent)))

export async function leavingMeasure(
  host: Pick<DeckHost, "measure">,
  folds: readonly doom.Doom[],
  intents: readonly doom.Intent[],
): Promise<doom.Measure | undefined> {
  return intents.some((intent) => laysOutFirst(folds[0], intent))
    ? (await deckMeasure(host, folds))?.measure
    : undefined
}
