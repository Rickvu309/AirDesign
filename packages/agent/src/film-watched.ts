import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { say, type Said } from "@airdesign/taste"

import type { DeckHost, Shot } from "./deck-host.js"
import { isFlat } from "./film-flat.js"
import { named } from "./layer-words.js"

type Fault = { readonly why: string; readonly layer: string; readonly move?: number; readonly names?: string }
type WatchedShot = {
  readonly id: string
  readonly faults: readonly Fault[]
  readonly carried?: number
  readonly holds?: boolean
  readonly jumps: readonly { readonly from: string; readonly to: string; readonly by: number }[]
  readonly idle: readonly number[]
  readonly short: readonly { readonly layer: string; readonly seconds: number; readonly needs: number }[]
  readonly empty?: readonly [number, number]
}
export type FilmWatched = {
  readonly shots: readonly WatchedShot[]
  readonly calm: { readonly still: number; readonly small: number; readonly big: number }
}

type WatchedCode =
  | "join-cut"
  | "join-jump"
  | "move-late"
  | "move-clash"
  | "move-nothing"
  | "press-idle"
  | "words-short"
  | "shot-empty"
type WatchedProblem = { readonly code: WatchedCode; readonly node: doom.NodeId; readonly note: Said }

const busiest = 0.6

const nothing: ReadonlySet<string> = new Set(["gone-words", "no-number", "no-text", "two-pivots"])

const faultWords: Readonly<Record<string, Said>> = {
  late: say`starts when the shot is over, so nobody sees it. Start it sooner, or make the shot longer.`,
  clash: say`changes what another move of that layer is still changing, and takes over midway. Let one end before the other starts.`,
  "gone-words": say`moves words that are not in the text. Name words that are there.`,
  "no-number": say`counts, but the text holds no number. Write the number it ends on in the design.`,
  "no-text": say`changes something that this layer does not have.`,
  "two-pivots": say`turns around another point than the move before it. Give both the same pivot.`,
}

const rounded = (value: number) => Math.round(value * 10) / 10

function problemsIn(fold: doom.Doom, shot: WatchedShot): readonly WatchedProblem[] {
  const node = shot.id as doom.NodeId
  const nameOf = (id: string) => named(fold, id as doom.NodeId)
  const found: WatchedProblem[] = []
  const add = (code: WatchedCode, note: Said, at = node) => found.push({ code, node: at, note })
  if (shot.carried === 0 && shot.holds === false)
    add(
      "join-cut",
      say`Nothing carries on from the shot before. Pair a layer with same, or keep one thing where it was.`,
    )
  for (const { from, to, by } of shot.jumps)
    add(
      "join-jump",
      say`${nameOf(to)} is also in the shot before, as ${nameOf(from)}, and jumps ${Math.max(1, Math.round(by * doom.deckOf(fold).size.w))} px at the join. Carry it with same, or put it in the same place.`,
      to as doom.NodeId,
    )
  for (const { why, layer, move } of shot.faults) {
    const words = faultWords[why]
    if (words === undefined) continue
    const code = why === "late" ? "move-late" : why === "clash" ? "move-clash" : "move-nothing"
    const lead = move === undefined ? say`A move of ${nameOf(layer)}` : say`Move ${move} of ${nameOf(layer)}`
    if (code !== "move-nothing" || nothing.has(why)) add(code, say`${lead} ${words}`, layer as doom.NodeId)
  }
  for (const beat of shot.idle)
    add(
      "press-idle",
      say`The press at beat ${rounded(beat)} changes nothing for a beat. Tie its result to it with after, or end the shot there.`,
    )
  for (const { layer, seconds, needs } of shot.short)
    add(
      "words-short",
      say`${nameOf(layer)} stands still for ${rounded(seconds)} s and takes ${rounded(needs)} s to read. Hold it longer, or say less.`,
      layer as doom.NodeId,
    )
  if (shot.empty !== undefined)
    add("shot-empty", say`The picture is empty from beat ${rounded(shot.empty[0])} to ${rounded(shot.empty[1])}.`)
  return found
}

const percent = (share: number) => `${String(Math.round(share * 100))}%`

function toldOf({ shots, calm }: FilmWatched) {
  return {
    nothingMoves: percent(calm.still),
    aSmallPartMoves: percent(calm.small),
    aLargePartMoves: percent(calm.big),
    joins: shots.flatMap(({ id, carried, holds }) =>
      carried === undefined ? [] : [{ into: id, carried, ...(holds === undefined ? {} : { holds }) }],
    ),
  }
}

type Now = { readonly deck: DeckId; readonly fold: doom.Doom }
type Watching = {
  readonly images: readonly string[]
  readonly shown: readonly doom.NodeId[]
  readonly sheets: readonly (readonly doom.NodeId[])[]
  readonly notes: readonly string[]
  readonly problems: readonly WatchedProblem[]
  readonly film?: ReturnType<typeof toldOf>
  readonly wanted: readonly Shot[]
  readonly deck: readonly doom.NodeId[]
}

export async function watched(
  { filmed }: Pick<DeckHost, "filmed">,
  { deck: file, fold }: Now,
  wanted: readonly Shot[],
  deck: readonly doom.NodeId[],
): Promise<Watching> {
  const [images, shown, sheets, notes]: [string[], doom.NodeId[], doom.NodeId[][], string[]] = [[], [], [], []]
  const problems: WatchedProblem[] = []
  const left = { images, shown, sheets, notes, problems, wanted, deck }
  if (filmed === undefined || doom.deckProduct(fold) !== "motion") return left
  const flat = deck.filter((id) => isFlat(fold, id))
  let film: ReturnType<typeof toldOf> | undefined
  const take = async (shots: readonly doom.NodeId[], beats?: readonly number[]) => {
    const made = await filmed(file, fold, shots, beats)
    if ("failure" in made) {
      const note = made.failure === "fonts" ? "A font could not load, so the film has no pictures." : made.note
      if (!notes.includes(note)) notes.push(note)
      return undefined
    }
    images.push(made.data)
    for (const shot of made.film.shots)
      if (shots.includes(shot.id as doom.NodeId))
        for (const problem of problemsIn(fold, shot))
          if (!problems.some((each) => doom.sameValue(each, problem))) problems.push(problem)
    return made.film
  }
  const one = wanted.filter(({ slide }) => isFlat(fold, slide))
  for (const { slide, view } of one) if ((await take([slide], view?.beats)) !== undefined) shown.push(slide)
  if (flat.length > 0) {
    const whole = await take(flat)
    if (whole !== undefined) {
      sheets.push([...flat])
      film = toldOf(whole)
      if (whole.calm.big > busiest)
        notes.push(
          `A large part of the picture moves in ${percent(whole.calm.big)} of the film. Good app films stay near 35%: let each result rest before the next thing starts.`,
        )
    }
  }
  return {
    ...left,
    ...(film === undefined ? {} : { film }),
    wanted: wanted.filter((each) => !one.includes(each)),
    deck: flat.length === deck.length ? [] : deck,
  }
}
