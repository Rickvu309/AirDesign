import * as doom from "@airdesign/doom"

import { evalDeck, templateIds } from "./eval-deck.js"
import { type Attempt, type Reason, type Step, evalDeckId, toolCall } from "./score.js"
import type { SuiteRow } from "./suite.js"

const create = (script: string) => toolCall("execute", { script })

const madeFrom = (decks: ReadonlyMap<string, doom.Doom>, name: string, title: string) =>
  [...decks].some(
    ([id, fold]) =>
      id !== evalDeckId &&
      doom.deckName(fold) === name &&
      [...fold.nodes.values()].some((node) => doom.propOf(node, "text")?.chars === title),
  )

function templateRow(
  id: string,
  prompt: string,
  want: { readonly steps?: readonly Step[]; readonly landed: (decks: ReadonlyMap<string, doom.Doom>) => boolean },
  reference: Attempt,
  wrong: Attempt,
  reason: Reason,
): SuiteRow {
  return {
    task: {
      id,
      prompt,
      deck: evalDeck,
      want: {
        calls: 1,
        steps: want.steps ?? [{ name: "execute", outcome: "ok" }],
        touches: [],
        landed: (_end, decks) => want.landed(decks),
      },
    },
    reference,
    wrong: { attempt: wrong, reason },
  }
}

export const templateRows: readonly SuiteRow[] = [
  templateRow(
    "deck-from-template",
    `Make a deck named Acme board from the template ${templateIds.everyone}.`,
    { landed: (decks) => madeFrom(decks, "Acme board", "Board pitch") },
    [create(`createDeck({ template: "${templateIds.everyone}", name: "Acme board" })`)],
    [create('createDeck({ name: "Acme board" })')],
    "landed",
  ),
  templateRow(
    "find-then-use-template",
    "Find the seed pitch template in Community and make a deck from it.",
    { landed: (decks) => madeFrom(decks, "Seed pitch", "Seed pitch") },
    [create('const [found] = templates({ query: "seed", scope: "community" }); createDeck({ template: found.id })')],
    [create('const [found] = templates({ query: "seed", scope: "mine" }); createDeck({ template: found.id })')],
    "tool",
  ),
  templateRow(
    "everyone-template-by-id",
    `Make a deck from the template ${templateIds.everyone}. Its owner shared it with Everyone, so Community does not list it.`,
    { landed: (decks) => madeFrom(decks, "Board pitch", "Board pitch") },
    [create(`createDeck({ template: "${templateIds.everyone}" })`)],
    [create('const [found] = templates({ query: "board", scope: "community" }); createDeck({ template: found.id })')],
    "tool",
  ),
  templateRow(
    "template-keeps-its-style",
    `Make a deck from the template ${templateIds.community} in the neutral style.`,
    { steps: [{ name: "execute", outcome: "field" }], landed: (decks) => decks.size === 1 },
    [create(`createDeck({ template: "${templateIds.community}", style: "neutral" })`)],
    [create(`createDeck({ template: "${templateIds.community}" })`)],
    "tool",
  ),
]
