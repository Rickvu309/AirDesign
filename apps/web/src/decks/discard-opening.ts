import { deckRoutes } from "@airdesign/catalog"
import { httpDoomRemote } from "@airdesign/live"
import { answered, post } from "@/decks/deck-request"
import { forgetOpeningDeck, openingDecks } from "@/lib/first-request"

function deleted(answer: { readonly ok?: unknown; readonly deleted?: unknown }, deck: string): boolean {
  return answer.ok === true && Array.isArray(answer.deleted) && answer.deleted.includes(deck)
}

const remote = httpDoomRemote()

export async function discardOpening(deck: string): Promise<"gone" | "edited" | "unsure"> {
  try {
    const opened = await remote.open({ deck })
    if (opened.ok && opened.rev > 1) {
      forgetOpeningDeck(deck)
      return "edited"
    }
    if (!(await answered(deckRoutes.trash.path, { deck }))) return "unsure"
    const answer: { ok?: unknown; deleted?: unknown } = await post(deckRoutes.delete.path, { decks: [deck] })
    if (!deleted(answer, deck)) return "unsure"
    forgetOpeningDeck(deck)
    return "gone"
  } catch {
    return "unsure"
  }
}

export async function discardOpenings(): Promise<ReadonlySet<string>> {
  const noted = openingDecks()
  const ends = await Promise.all(noted.map(discardOpening))
  return new Set(noted.filter((_, at) => ends[at] !== "edited"))
}
