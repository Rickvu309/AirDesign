import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { bare, joined, quote, say, type Said } from "@airdesign/taste"

import type { DeckHost, Shot } from "./deck-host.js"
import { isFlat } from "./film-flat.js"
import { type FramedCode, framedIn, type FramedShot, listed, namesOf } from "./film-framed.js"
import { stillOf } from "./film-still.js"
import { named } from "./layer-words.js"

type Moment = { readonly shot: string; readonly beat: number }
type Side = "left" | "right" | "top" | "bottom"
type Fault = {
  readonly why: string
  readonly layer: string
  readonly move?: number
  readonly names?: string
  readonly other?: number
}
type WatchedShot = FramedShot & {
  readonly id: string
  readonly faults: readonly Fault[]
  readonly carried?: number
  readonly stays?: number
  readonly holds?: boolean
  readonly join?: string
  readonly jumps: readonly { readonly from: string; readonly to: string; readonly by: number }[]
  readonly idle: readonly number[]
  readonly briefs?: readonly { readonly layer: string; readonly beat: number; readonly why: "ends" | "leaves" }[]
  readonly short: readonly {
    readonly layer: string
    readonly seconds: number
    readonly needs: number
    readonly outside?: number
  }[]
  readonly lost?: readonly { readonly layer: string; readonly signs: readonly string[]; readonly later?: true }[]
  readonly overs?: readonly {
    readonly over: string
    readonly under: string
    readonly start: number
    readonly end: number
  }[]
  readonly covered?: {
    readonly words: readonly { readonly layer: string; readonly said: string }[]
    readonly by: readonly string[]
    readonly start: number
    readonly end: number
  }
  readonly strays?: readonly {
    readonly layer: string
    readonly side: Side
    readonly start: number
    readonly end: number
  }[]
  readonly edges?: readonly string[]
  readonly small?: {
    readonly layer: string
    readonly start: number
    readonly end: number
    readonly size: number
    readonly needs: number
  }
  readonly cut?: { readonly layer: string; readonly start: number; readonly end: number; readonly share: number }
  readonly empty?: readonly [number, number]
  readonly nearer: number
  readonly tallest: number
  readonly speaks: boolean
  readonly plays: readonly {
    readonly layer: string
    readonly start: number
    readonly end: number
    readonly press?: true
  }[]
  readonly sounds: readonly {
    readonly at: number
    readonly end?: number
    readonly sound: string
    readonly layer?: string
    readonly move?: number
    readonly by?: "camera" | "join" | "shot"
  }[]
}
export type FilmWatched = {
  readonly shots: readonly WatchedShot[]
  readonly calm: { readonly still: number; readonly small: number; readonly big: number }
  readonly rests: readonly { readonly shot: string; readonly beat: number; readonly seconds: number }[]
  readonly ending?: number
  readonly flashes?: {
    readonly found: readonly { readonly from: Moment; readonly to: Moment; readonly count: number }[]
  }
}

type WatchedCode =
  | FramedCode
  | "join-cut"
  | "join-jump"
  | "move-late"
  | "move-clash"
  | "move-nothing"
  | "press-idle"
  | "press-unseen"
  | "words-short"
  | "words-over"
  | "words-covered"
  | "words-edge"
  | "words-small"
  | "words-lost"
  | "layer-stray"
  | "shot-empty"
  | "shot-dead"
  | "film-ending"
  | "film-flash"
  | "film-timid"
type WatchedProblem = { readonly code: WatchedCode; readonly node: doom.NodeId; readonly note: Said }

const busiest = 0.75
const film = { dead: 2, ending: 1.5, tall: 0.1 } as const
const mostPlays = 40
const mostSounds = 60
const mostNames = 3
const mostSigns = 12
const mostSaid = 40

const nothing: ReadonlySet<string> = new Set(["gone-words", "no-number", "no-text", "two-pivots", "twice"])

const late = say`starts when the shot is over, so nobody sees it. Start it sooner, or make the shot longer.`
const faultWords: Readonly<Record<string, Said>> = {
  late,
  clash: say`changes what another move of that layer is still changing, and takes over midway. Let one end before the other starts.`,
  "gone-words": say`moves words that are not in the text. Name words that are there.`,
  "no-number": say`counts, but the text holds no number. Write the number it ends on in the design.`,
  "no-text": say`changes something that this layer does not have.`,
  "two-pivots": say`turns around another point than the move before it. Give both the same pivot.`,
  twice: say`carries on a layer that already carries on, or already became this one. Pair each layer once.`,
}

const valuesIn = (names: string) =>
  joined(
    names.split(", ").map((name) => bare(name) ?? quote(name)),
    ", ",
  )

const rounded = (value: number) => Math.round(value * 10) / 10

const sideWords: Readonly<Record<Side, Said>> = {
  left: say`left`,
  right: say`right`,
  top: say`top`,
  bottom: say`bottom`,
}

function problemsIn(fold: doom.Doom, shot: WatchedShot): readonly WatchedProblem[] {
  const node = shot.id as doom.NodeId
  const nameOf = (id: string) => named(fold, id as doom.NodeId)
  const found: WatchedProblem[] = []
  const add = (code: WatchedCode, note: Said, at = node) => found.push({ code, node: at, note })
  const refused = shot.faults.some(({ why }) => why === "no-room")
  if (refused)
    add(
      "join-cut",
      say`The join into this shot has no room, so it is a plain cut: the shot before is still carrying on when it ends. Make that shot longer.`,
    )
  else if (shot.carried === 0 && shot.join === undefined && shot.holds === false && !((shot.stays ?? 0) > 0))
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
  for (const { why, layer, move, names, other } of shot.faults) {
    if (why === "turn-late")
      add(
        "move-late",
        say`A turn of the ground starts when the shot is over, so nobody sees it. Start it sooner, or make the shot longer.`,
      )
    if (why === "turn-clash")
      add(
        "move-clash",
        say`One turn of the ground starts while another is still going, and takes over midway. Let one end before the next starts.`,
      )
    if (why === "clash" && layer === "") {
      add(
        "move-clash",
        say`One camera move starts while another is still going, and cuts it short. Let one end before the next starts.`,
      )
      continue
    }
    if (why === "late" && layer === "") {
      add("move-late", say`A camera move ${late}`)
      continue
    }
    const words =
      why === "clash" && names !== undefined && other !== undefined && other !== move
        ? say`changes ${valuesIn(names)} while move ${other} is still changing it, and takes over midway. Let one end before the other starts.`
        : faultWords[why]
    if (words === undefined) continue
    const code = why === "late" ? "move-late" : why === "clash" ? "move-clash" : "move-nothing"
    const lead = move === undefined ? say`A move of ${nameOf(layer)}` : say`Move ${move} of ${nameOf(layer)}`
    if (code !== "move-nothing" || nothing.has(why)) add(code, say`${lead} ${words}`, layer as doom.NodeId)
  }
  for (const beat of shot.idle)
    add(
      "press-idle",
      say`The press at beat ${rounded(beat)} changes nothing for a beat. Tie its result to it with after, or end the shot half a beat later.`,
    )
  for (const { layer, beat, why } of shot.briefs ?? [])
    add(
      "press-unseen",
      why === "ends"
        ? say`The shot ends right after the press on ${nameOf(layer)} at beat ${rounded(beat)}, so nobody sees the press. Let the shot go on for half a beat, or carry that layer into the next shot with same.`
        : say`${nameOf(layer)} is on its way out as it is pressed at beat ${rounded(beat)}, so nobody sees the press. Let it stay for half a beat after the press, then leave.`,
      layer as doom.NodeId,
    )
  for (const { layer, seconds, needs, outside } of shot.short)
    add(
      "words-short",
      outside === undefined
        ? say`${nameOf(layer)} stands still for ${rounded(seconds)} s and takes ${rounded(needs)} s to read. Say less, let its lines come one after another, or hold it longer, up to ${film.dead} s.`
        : say`${nameOf(layer)} stands still, but for ${rounded(outside)} s a part of it lies outside the picture, so nobody can read it all. Let the camera show more, or bring the words in.`,
      layer as doom.NodeId,
    )
  for (const { layer, signs, later } of shot.lost ?? []) {
    const more = signs.length > mostSigns ? say` and ${signs.length - mostSigns} more` : say``
    const lost = say`${quote(signs.slice(0, mostSigns).join(" "))}${more}`
    add(
      "words-lost",
      later === true
        ? say`${nameOf(layer)} changes to words with ${lost}, which no typeface of its design has, so a box stands there. Write those signs in a text of their own beside it, and show that one then.`
        : say`${nameOf(layer)} holds ${lost}, which no typeface here has, so a question mark or a box stands there. Give it another font, or use an icon or a drawing.`,
      layer as doom.NodeId,
    )
  }
  for (const { over, under, start, end } of shot.overs ?? [])
    add(
      "words-over",
      say`${nameOf(over)} and ${nameOf(under)} lie over each other from beat ${rounded(start)} to ${rounded(end)}, so neither can be read. Let one leave before the other comes, or move them apart.`,
      over as doom.NodeId,
    )
  if (shot.covered !== undefined) {
    const { words, by, start, end } = shot.covered
    add(
      "words-covered",
      say`From beat ${rounded(start)} to ${rounded(end)} ${namesOf(fold, by)} cover${by.length > 1 ? "" : "s"} a part of these words: ${listed(words.map(({ said }) => say`${quote(said.slice(0, mostSaid))}`))}. Move them apart, or let what passes go under the words, without out: true.`,
      words[0]!.layer as doom.NodeId,
    )
  }
  for (const { layer, side, start, end } of shot.strays ?? [])
    add(
      "layer-stray",
      say`A thin strip of ${nameOf(layer)} shows at the ${sideWords[side]} edge of the picture from beat ${rounded(start)} to ${rounded(end)}. Put it further outside, or hide it while it waits there.`,
      layer as doom.NodeId,
    )
  for (const layer of shot.edges ?? [])
    add(
      "words-edge",
      say`${nameOf(layer)} touches both sides of the picture. Make it smaller or break the line, and leave 4% at each side.`,
      layer as doom.NodeId,
    )
  const tiny = shot.framed.filter(({ why }) => why === "tiny").map(({ layer }) => layer)
  if (shot.small !== undefined && !tiny.includes(shot.small.layer)) {
    const { layer, start, end, size, needs } = shot.small
    add(
      "words-small",
      say`The picture stands still from beat ${rounded(start)} to ${rounded(end)}, and its largest words, ${nameOf(layer)}, show at ${Math.round(size)} px. On a phone nobody can read less than ${Math.round(needs)}. Go closer with the camera, or make the words that matter larger.`,
      layer as doom.NodeId,
    )
  }
  if (shot.cut !== undefined) {
    const { layer, start, end, share } = shot.cut
    add(
      "words-cut",
      say`The picture stands still from beat ${rounded(start)} to ${rounded(end)} while its edge cuts off ${Math.round(share * 100)}% of ${nameOf(layer)}, its largest words. That reads as a mistake. Make them fit, or keep them moving.`,
      layer as doom.NodeId,
    )
  }
  const cuts = [shot.cut, ...shot.short].map((each) => each?.layer)
  found.push(...framedIn(fold, node, shot, new Set(cuts)))
  if (shot.empty !== undefined)
    add("shot-empty", say`The picture is empty from beat ${rounded(shot.empty[0])} to ${rounded(shot.empty[1])}.`)
  return found
}

function wholeProblems(
  { shots, rests, ending, flashes }: FilmWatched,
  fold: doom.Doom,
  layersOnly: boolean,
): readonly WatchedProblem[] {
  const last = shots.at(-1)
  if (last === undefined) return []
  const found: WatchedProblem[] = []
  const add = (code: WatchedCode, id: string, note: Said) => found.push({ code, node: id as doom.NodeId, note })
  const inside = (ending ?? 0) > 0 ? rests.slice(0, -1) : rests
  for (const { shot, beat, seconds } of inside)
    if (seconds > film.dead)
      add(
        "shot-dead",
        shot,
        say`Nothing moves for ${rounded(seconds)} s from beat ${rounded(beat)}. Let the next thing begin sooner.`,
      )
  for (const { from, to, count } of flashes?.found ?? []) {
    const until =
      to.shot === from.shot
        ? say`${rounded(to.beat)}`
        : say`${rounded(to.beat)} of ${named(fold, to.shot as doom.NodeId)}`
    add(
      "film-flash",
      from.shot,
      say`A large part of the picture turns light and dark ${rounded(count)} times in one second, from beat ${rounded(from.beat)} to ${until}. More than 3 can harm people who react to flashing light. Let it change slower, hold each picture longer, or bring the colours closer together.`,
    )
  }
  if (ending !== undefined && ending < film.ending)
    add(
      "film-ending",
      last.id,
      say`The last picture stands still for ${rounded(ending)} s. Let the end rest for 1.5 to 3 s.`,
    )
  const tallest = Math.max(...shots.map((shot) => shot.tallest))
  if (layersOnly && shots.some(({ speaks }) => speaks) && tallest < film.tall)
    add(
      "film-timid",
      last.id,
      say`The largest words of the film reach ${Math.round(tallest * 100)}% of the picture's height. Let something be huge once: 12 to 25%.`,
    )
  return found
}

function playsOf(fold: doom.Doom, { plays }: WatchedShot): readonly string[] {
  const lines = new Map<number, { end: number; readonly names: string[] }>()
  for (const { layer, start, end, press } of plays) {
    const name = doom.propOf(fold.nodes.get(layer as doom.NodeId), "name") ?? layer
    const line = lines.get(rounded(start)) ?? { end, names: [] }
    line.end = Math.max(line.end, end)
    line.names.push(press === true ? `${name} presses` : name)
    lines.set(rounded(start), line)
  }
  return [...lines].slice(0, mostPlays).map(([start, { end, names }]) => {
    const more = names.length > mostNames ? ` and ${String(names.length - mostNames)} more` : ""
    return `${String(start)} to ${String(rounded(end))}: ${names.slice(0, mostNames).join(", ")}${more}`
  })
}

function soundsOf(fold: doom.Doom, { sounds }: WatchedShot): readonly string[] {
  const lines = sounds.slice(0, mostSounds).map(({ at, end, sound, layer, move, by: whose }) => {
    const name =
      layer === undefined ? (whose ?? "") : (doom.propOf(fold.nodes.get(layer as doom.NodeId), "name") ?? layer)
    const by = move === undefined ? name : `${name} move ${String(move)}`
    const when = end === undefined ? String(rounded(at)) : `${String(rounded(at))} to ${String(rounded(end))}`
    return `${when}: ${sound}${by === "" ? "" : `, ${by}`}`
  })
  const more = sounds.length - mostSounds
  return more > 0 ? [...lines, `${String(more)} more, to beat ${String(rounded(sounds.at(-1)!.at))}`] : lines
}

const percent = (share: number) => `${String(Math.round(share * 100))}%`

function toldOf({ shots, calm }: FilmWatched) {
  return {
    nothingMoves: percent(calm.still),
    aSmallPartMoves: percent(calm.small),
    aLargePartMoves: percent(calm.big),
    joins: shots.flatMap(({ id, carried, join, holds }) =>
      carried === undefined
        ? []
        : [{ into: id, ...(join === undefined ? { carried } : { join }), ...(holds === undefined ? {} : { holds }) }],
    ),
  }
}

type Now = { readonly deck: DeckId; readonly fold: doom.Doom }
type Plays = Readonly<Record<string, readonly string[]>>
type Watching = {
  readonly images: readonly string[]
  readonly shown: readonly doom.NodeId[]
  readonly sheets: readonly (readonly doom.NodeId[])[]
  readonly notes: readonly string[]
  readonly problems: readonly WatchedProblem[]
  readonly film?: Partial<ReturnType<typeof toldOf> & { readonly still: Plays }> & {
    readonly plays: Plays
    readonly sounds: Plays
  }
  readonly nearer: ReadonlyMap<doom.NodeId, number>
  readonly wanted: readonly Shot[]
  readonly deck: readonly doom.NodeId[]
}

export const withLead = <Problem extends { readonly note: Said }>(lead: Said, problems: readonly Problem[]) =>
  problems.map((problem): Problem => ({ ...problem, note: say`${lead}: ${problem.note}` }))

export async function watched(
  { filmed }: Pick<DeckHost, "filmed">,
  { deck: file, fold }: Now,
  wanted: readonly Shot[],
  deck: readonly doom.NodeId[],
): Promise<Watching> {
  const [images, shown, sheets, notes]: [string[], doom.NodeId[], doom.NodeId[][], string[]] = [[], [], [], []]
  const problems: WatchedProblem[] = []
  const nearer = new Map<doom.NodeId, number>()
  const left = { nearer, images, shown, sheets, notes, problems, wanted, deck }
  if (filmed === undefined || doom.deckProduct(fold) !== "motion") return left
  const flat = deck.filter((id) => isFlat(fold, id) && doom.propOf(fold.nodes.get(id), "skipped") !== true)
  let whole: FilmWatched | undefined
  const plays: Record<string, readonly string[]> = {}
  const sounds: Record<string, readonly string[]> = {}
  const take = async (shots: readonly doom.NodeId[], beats?: readonly number[]) => {
    const made = await filmed(file, fold, shots, beats)
    if ("failure" in made) {
      const note = made.failure === "fonts" ? "A font could not load, so the film has no pictures." : made.note
      if (!notes.includes(note)) notes.push(note)
      return undefined
    }
    images.push(...made.sheets.map(({ data }) => data))
    notes.push(...made.notes.filter((note) => !notes.includes(note)))
    for (const shot of made.film.shots)
      if (shots.includes(shot.id as doom.NodeId) && !Object.hasOwn(plays, shot.id)) {
        plays[shot.id] = playsOf(fold, shot)
        nearer.set(shot.id as doom.NodeId, shot.nearer)
        sounds[shot.id] = soundsOf(fold, shot)
        problems.push(...problemsIn(fold, shot))
      }
    return made
  }
  const one = wanted.filter(({ slide }) => isFlat(fold, slide))
  for (const { slide, view } of one) if ((await take([slide], view?.beats)) !== undefined) shown.push(slide)
  if (flat.length > 0) {
    const made = await take(flat)
    whole = made?.film
    if (made !== undefined && whole !== undefined) {
      sheets.push(...made.sheets.map(({ shots }) => shots as readonly doom.NodeId[] as doom.NodeId[]))
      problems.push(
        ...wholeProblems(
          whole,
          fold,
          deck.every((id) => isFlat(fold, id)),
        ),
      )
      if (whole.calm.big > busiest)
        notes.push(
          `A large part of the picture moves in ${percent(whole.calm.big)} of the film. Good app films stay near 60%: let the answer rest until it is read.`,
        )
    }
  }
  return {
    ...left,
    ...(images.length === 0
      ? {}
      : { film: { ...(whole && { ...toldOf(whole), still: stillOf(fold, whole.rests) }), plays, sounds } }),
    wanted: wanted.filter((each) => !one.includes(each)),
    deck: deck.every((id) => isFlat(fold, id)) && flat.length > 0 ? [] : deck,
  }
}
