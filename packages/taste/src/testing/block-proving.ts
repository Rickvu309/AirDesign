import { blockDefinitions } from "../catalog/index.js"
import { layersOf, placedFresh, rebuilt, savedDecks, slideOnly } from "../saved-decks/saved-decks.js"
import { BlockPropertyError, BuildBudgetError, buildSteps, type Schema } from "../tree/index.js"
import { stepsOf } from "../tree/testing.js"
import { capsOf, largestNumber, longestText, longestWord, mostItems } from "./caps.js"

export const blockProving = {
  names: (): readonly string[] => [...blockDefinitions.keys()].sort(),
  schemaOf: (name: string): Schema | undefined => blockDefinitions.get(name)?.props as Schema | undefined,
  caps: { capsOf, largestNumber, longestText, longestWord, mostItems },
  budget: { buildSteps, stepsOf, BlockPropertyError, BuildBudgetError },
  corpus: { layersOf, placedFresh, rebuilt, savedDecks, slideOnly },
}
