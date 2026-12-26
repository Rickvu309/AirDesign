import * as doom from "@airdesign/doom"
import type { Said } from "@airdesign/taste"

import { shotsPerCall } from "./budget.js"
import { contactSheets, shotsWithDeck } from "./contact-sheets.js"
import type { DeckHost, Shot } from "./deck-host.js"
import type { Plan } from "./execute-ops.js"
import { shotIn } from "./film-problems.js"
import { seenProblems } from "./film-seen.js"
import { watched } from "./film-watched.js"

type Taken = {
  readonly images: readonly string[]
  readonly shown: readonly doom.NodeId[]
  readonly notes: readonly string[]
  readonly sheets: readonly (readonly doom.NodeId[])[]
  readonly status?: "no-painter"
  readonly problems?: readonly { readonly code: string; readonly node: doom.NodeId; readonly note: Said }[]
  readonly film?: Awaited<ReturnType<typeof watched>>["film"]
  readonly rev?: number
}

const layerOf = ({ view }: Shot) => (typeof view?.zoom === "string" ? view.zoom : undefined)

export async function screenshots(plan: Plan, host: DeckHost): Promise<Taken> {
  const images: string[] = []
  const shown: doom.NodeId[] = []
  const notes: string[] = []
  const sheets: doom.NodeId[][] = []
  if (plan.shots.length === 0 && !plan.wholeDeck) return { images, shown, notes, sheets }
  const now = await host.open(plan.opened.deck)
  if (!now.ok || host.screenshots === undefined)
    return { images, shown, sheets, notes: ["No screenshots: the deck could not be painted."] }
  const most = plan.shotLimit ?? shotsPerCall
  const asked = plan.shots.slice(0, most)
  const named = asked.flatMap((shot): readonly Shot[] => {
    const layer = layerOf(shot)
    const slide = layer === undefined ? shot.slide : doom.slideOf(now.fold, layer)
    if (slide !== undefined && doom.onDeck(now.fold.nodes, layer ?? slide)) return [{ ...shot, slide }]
    notes.push(`No screenshot of ${layer ?? shot.slide}: it is no longer on the deck.`)
    return []
  })
  if (plan.shots.length > asked.length)
    notes.push(
      `Screenshots of the first ${String(most)} ${plan.shots.some(({ view }) => view !== undefined) ? "views" : "slides"} asked for only. Ask for the rest in another call.`,
    )
  const watching = await watched(host, now, named, plan.wholeDeck ? doom.slidesOf(now.fold).map(({ id }) => id) : [])
  const { wanted, deck, film } = watching
  images.push(...watching.images)
  shown.push(...watching.shown)
  notes.push(...watching.notes)
  sheets.push(...watching.sheets.map((each) => [...each]))
  const seenFilm = { problems: watching.problems, rev: now.rev, ...(film === undefined ? {} : { film }) }
  if (wanted.length === 0 && deck.length === 0) return { images, shown, notes, sheets, ...seenFilm }
  const taken = await shotsWithDeck(host.screenshots, now, wanted, deck, plan.shotWidth)
  if (taken === "no painter")
    return {
      images,
      shown,
      sheets,
      status: "no-painter",
      ...seenFilm,
      notes: [
        ...notes,
        "No screenshots: screenshots come from an AirDesign tab with this deck open, and none is open. Use get for measured boxes and problems, or ask the person to open the deck.",
      ],
    }
  const { shots, sheeted } = taken
  const waiting: string[] = []
  for (const each of wanted) {
    const { slide } = each
    const shot = shots.get(each)
    if (typeof shot === "string") {
      images.push(shot)
      shown.push(slide)
    } else if (shot === undefined) waiting.push(slide)
    else if (shot.failure === "refused") {
      if (!notes.includes(shot.note)) notes.push(shot.note)
    } else notes.push(`A font could not load for ${slide}, so it has no screenshot.`)
  }
  if (waiting.length > 0)
    notes.push(
      `No screenshot of ${waiting.join(", ")} yet: the open AirDesign tab did not paint it in time. Use get for measured boxes and problems.`,
    )
  if (deck.length > 0) {
    const laid = await contactSheets(host, now.fold, deck, sheeted)
    images.push(...laid.images)
    sheets.push(...laid.sheets)
    notes.push(...laid.notes)
  }
  const seen = [...new Set([...shown, ...sheets.flat()])]
  const problems = seen.flatMap((slide) => {
    const shot = shotIn(now.fold, slide)
    return shot === undefined ? [] : seenProblems(slide, shot, host.moments?.(plan.opened.deck, now.fold, slide) ?? [])
  })
  return { images, shown, notes, sheets, ...seenFilm, problems: [...watching.problems, ...problems] }
}
