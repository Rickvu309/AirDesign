import * as doom from "@airdesign/doom"
import { say, type Said } from "@airdesign/taste"

import { shotsPerCall } from "./budget.js"
import { contactSheets, shotsWithDeck } from "./contact-sheets.js"
import type { DeckHost, Opened, Shot } from "./deck-host.js"
import type { Plan } from "./execute-ops.js"
import { formatOf } from "./film-formats.js"
import { seenAs } from "./format-call.js"
import { isFlat } from "./film-flat.js"
import { shotIn } from "./film-problems.js"
import { seenProblems } from "./film-seen.js"
import { barred, flatter, notLaid } from "./film-framed.js"
import { watched, withLead } from "./film-watched.js"

type Problem = { readonly code: string; readonly node: doom.NodeId; readonly note: Said }
type Watched = Awaited<ReturnType<typeof watched>>
type Taken = {
  readonly images: readonly string[]
  readonly shown: readonly doom.NodeId[]
  readonly notes: readonly string[]
  readonly sheets: readonly (readonly doom.NodeId[])[]
  readonly status?: "no-painter"
  readonly problems?: readonly Problem[]
  readonly film?: Watched["film"]
  readonly rev?: number
}

function unlaid(source: doom.Doom, shots: readonly doom.NodeId[], shape: doom.FilmShape): readonly Problem[] {
  const seen = doom.inShape(source, shape)
  return [
    ...shots.filter((id) => !doom.laidFor(source, id, shape)).map((id) => notLaid(id, say`${formatOf(shape)}`)),
    ...shots.flatMap((id) => {
      const layers = doom.barsIn(source, seen, id)
      return layers.length === 0 ? [] : [barred(seen, layers)]
    }),
  ]
}

async function inOthers(plan: Plan, host: DeckHost, { deck, fold }: Opened, wanted: readonly Shot[], known: Watched) {
  const told = new Set(known.problems.map(({ note }) => note))
  const [images, notes, problems]: [string[], string[], Problem[]] = [[], [], []]
  if (!plan.everyFormat) return { images, notes, problems }
  const source = doom.shapeOf(doom.deckOf(fold).size)
  const here = plan.format?.shape ?? source
  const others = [source, ...doom.shapesIn(fold)].filter((shape) => shape !== here)
  if (others.length === 0) notes.push('The film has one format so far. Lay out another: format({ to: "9:16" }).')
  const counted: string[] = []
  for (const shape of others) {
    const view = doom.inShape(fold, shape)
    const all = plan.wholeDeck ? doom.slidesOf(view).map(({ id }) => id) : []
    const made = await watched(host, { deck, fold: view }, wanted, all)
    const shots = [...wanted.map(({ slide }) => slide), ...all].filter((id) => isFlat(view, id))
    const same = shape === source ? [] : unlaid(fold, [...new Set(shots)], shape)
    const flat = here === source ? flatter(known.nearer, made.nearer) : []
    images.push(...made.images)
    notes.push(...made.notes.filter((note) => !notes.includes(note)))
    problems.push(
      ...withLead(say`In ${formatOf(shape)}`, [
        ...made.problems.filter(({ note }) => !told.has(note)),
        ...same,
        ...flat,
      ]),
    )
    counted.push(`${String(made.images.length)} in ${formatOf(shape)}`)
  }
  if (counted.length > 0) notes.push(`After the pictures in ${formatOf(here)} come ${counted.join(", then ")}.`)
  return { images, notes, problems }
}

const layerOf = ({ view }: Shot) => (typeof view?.zoom === "string" ? view.zoom : undefined)

export async function screenshots(plan: Plan, host: DeckHost): Promise<Taken> {
  const images: string[] = []
  const shown: doom.NodeId[] = []
  const notes: string[] = []
  const sheets: doom.NodeId[][] = []
  if (plan.shots.length === 0 && !plan.wholeDeck) return { images, shown, notes, sheets }
  const opened = await host.open(plan.opened.deck)
  const now = opened.ok ? { ...opened, fold: seenAs(plan, opened.fold) } : opened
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
  const others = await inOthers(plan, host, opened.ok ? opened : now, named, watching)
  images.push(...others.images)
  notes.push(...others.notes)
  const seen = [...shown, ...sheets.flat()].filter((id, at, all) => isFlat(now.fold, id) && all.indexOf(id) === at)
  const same = plan.format === undefined || !opened.ok ? [] : unlaid(opened.fold, seen, plan.format.shape)
  const told = [...watching.problems, ...same, ...others.problems]
  const seenFilm = { problems: told, rev: now.rev, ...(film === undefined ? {} : { film }) }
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
  const problems = [...new Set([...shown, ...sheets.flat()])].flatMap((slide) => {
    const shot = shotIn(now.fold, slide)
    return shot === undefined ? [] : seenProblems(slide, shot, host.moments?.(plan.opened.deck, now.fold, slide) ?? [])
  })
  return { images, shown, notes, sheets, ...seenFilm, problems: [...told, ...problems] }
}
