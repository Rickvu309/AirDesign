import * as doom from "@airdesign/doom"
import type { EditorClient } from "../deck-session/index"
import { charsOf, type Said, type Typed, typedFrom, wordsLeft, wordsWritten } from "./film-words"
import { type FilmCut, isPhotoCut, type LayersCut, type ReadLayers, readFilm } from "@/film-read/read-film"

export type CutsOf = (view: doom.Doom) => readonly FilmCut[]
type Camera = NonNullable<doom.Timing["camera"]>

const marks = ["with", "after", "before"] as const
const afterOpening = 0.01
const nearly = 0.01
const author: doom.Author = { kind: "person", id: "kept" }
const tidy = (value: number) => Math.round(value * 1000) / 1000
const nameOf = ({ node, prop }: doom.Write) => `${node} ${prop}`
export const after = (view: doom.Doom, writes: readonly doom.Write[], once = "kept") =>
  doom.viewOf(view, [{ once, author, writes }])
export const lastOf = (writes: readonly doom.Write[]) => [
  ...new Map(writes.map((write) => [nameOf(write), write])).values(),
]

function wordsCarried(
  view: doom.Doom,
  writes: readonly doom.Write[],
  cuts: readonly FilmCut[],
  typed: Typed | null,
): readonly doom.Write[] {
  const asked = new Set(writes.map(nameOf))
  const added = (more: readonly doom.Write[]) => more.filter((write) => !asked.has(nameOf(write)))
  return writes.flatMap((write) => {
    const { node, prop, value } = write
    const open = typed?.said.node === node ? typed : null
    if (prop === "parent" && value === null && open !== null)
      return open.said.move === undefined ? [write, ...added(wordsLeft(view, open))] : wordsLeft(view, open)
    if (prop !== "text" || value === null) return [write]
    const { chars } = value as doom.Text
    if (open === null && chars === charsOf(view, { node })) return [write]
    const more = wordsWritten(view, open ?? typedFrom(view, cuts, { node }), chars)
    return open?.said.move === undefined ? [write, ...added(more)] : more
  })
}

const shownIn = (view: doom.Doom, id: doom.NodeId): boolean => {
  const node = view.nodes.get(id)
  if (!doom.isLive(node) || doom.propOf(node, "hidden") === true) return false
  const holder = doom.propOf(node, "parent")?.id
  return holder === undefined || holder === null || shownIn(view, holder)
}

type Start = Pick<doom.Move, "at" | "with" | "after" | "before" | "plus">

function freed<Each extends Start>(each: Each, gone: (id: doom.NodeId) => boolean, start: number | undefined): Each {
  if (start === undefined || !marks.some((name) => each[name] !== undefined && gone(each[name].layer))) return each
  const { with: _with, after: _after, before: _before, plus: _plus, ...kept } = each
  return { ...kept, at: tidy(start) } as unknown as Each
}

function soundsAt({ spans }: LayersCut, { with: beside, after: past, before, plus = 0 }: Start): number | undefined {
  const mark = beside ?? past ?? before
  const own = mark === undefined ? [] : [...(spans.get(mark.layer) ?? [])]
  const each = own.flatMap(([id, span]) => (mark!.move === undefined || mark!.move === id ? [span] : []))
  if (each.length === 0) return undefined
  const met = past === undefined ? Math.min(...each.map(({ start }) => start)) : Math.max(...each.map(({ end }) => end))
  return Math.max(0, met + plus)
}

function timingKept(cut: LayersCut, timing: doom.Timing, gone: (id: doom.NodeId) => boolean): doom.Timing {
  const { camera, sounds, ground } = timing
  const shown = cut.shot.ground
  const turns = shown?.kind === "moving" ? shown.turns : undefined
  return {
    ...timing,
    ...(camera && {
      camera: camera.map((look, at) => {
        const start = cut.looks[at]?.start
        return freed(look, gone, start === undefined ? undefined : Math.max(afterOpening, start))
      }),
    }),
    ...(sounds && { sounds: sounds.map((sound) => freed(sound, gone, soundsAt(cut, sound))) }),
    ...(ground?.turns && {
      ground: { ...ground, turns: ground.turns.map((turn, at) => freed(turn, gone, turns?.[at]?.at)) },
    }),
  }
}

function startsKept(view: doom.Doom, writes: readonly doom.Write[], cuts: readonly FilmCut[]): readonly doom.Write[] {
  const taken = writes.some(
    ({ prop, value }) => (prop === "parent" && value === null) || (prop === "hidden" && value === true),
  )
  if (!taken) return []
  const next = after(view, writes)
  const gone = (id: doom.NodeId) => shownIn(view, id) && !shownIn(next, id)
  return cuts.flatMap((cut) => {
    if (isPhotoCut(cut) || !shownIn(next, cut.slide)) return []
    const moved = doom.descendantsOf(next, cut.slide).flatMap((node): doom.Write[] => {
      const motion = doom.propOf(node, "motion")
      if (motion === undefined || !shownIn(next, node.id)) return []
      const starts = cut.spans.get(node.id)
      const moves = motion.moves.map((move) => freed(move, gone, starts?.get(move.id)?.start))
      return moves.every((move, at) => move === motion.moves[at])
        ? []
        : [{ node: node.id, prop: "motion", value: { ...motion, moves } }]
    })
    const timing = doom.propOf(next.nodes.get(cut.slide), "timing")
    const kept = timing && timingKept(cut, timing, gone)
    return kept === undefined || doom.sameValue(kept, timing)
      ? moved
      : [...moved, { node: cut.slide, prop: "timing", value: kept }]
  })
}

const seenAt = ({ shot }: LayersCut, beat: number) => {
  const key = shot.camera.findLast(({ at }) => Math.abs(at - beat) < 1e-6)
  return key !== undefined && "x" in key ? { x: key.x, y: key.y, w: key.w } : undefined
}

function cameraHeld(was: LayersCut, now: LayersCut, camera: Camera): Camera {
  return camera.map((look, at) => {
    const [before, later] = [was.looks[at], now.looks[at]]
    if (look.see === undefined || look.follow === true || before === undefined || later === undefined) return look
    const [held, aimed] = [seenAt(was, before.end), seenAt(now, later.end)]
    if (held === undefined || aimed === undefined) return look
    if ((["x", "y", "w"] as const).every((name) => Math.abs(held[name] - aimed[name]) < nearly)) return look
    const { see: _see, also: _also, fill: _fill, follow: _follow, ...kept } = look
    return { ...kept, x: tidy(held.x), y: tidy(held.y), w: tidy(held.w) }
  })
}

export function sightKept(
  view: doom.Doom,
  writes: readonly doom.Write[],
  cuts: readonly FilmCut[],
  cutsOf: CutsOf,
): readonly doom.Write[] {
  const slides = new Set(writes.flatMap(({ node, prop }) => (prop === "box" ? [doom.slideOf(view, node)] : [])))
  const moved = cuts.filter(
    (cut): cut is LayersCut => !isPhotoCut(cut) && slides.has(cut.slide) && cut.looks.some(({ see }) => see),
  )
  if (moved.length === 0) return []
  const next = after(view, writes)
  const later = cutsOf(next)
  return moved.flatMap((was): doom.Write[] => {
    const now = later.find(({ slide }) => slide === was.slide)
    const timing = doom.propOf(next.nodes.get(was.slide), "timing")
    if (now === undefined || isPhotoCut(now) || timing?.camera === undefined) return []
    const camera = cameraHeld(was, now, timing.camera)
    return camera.every((look, at) => look === timing.camera![at])
      ? []
      : [{ node: was.slide, prop: "timing", value: { ...timing, camera } }]
  })
}

export function filmEdit(
  view: doom.Doom,
  writes: readonly doom.Write[],
  cutsOf: CutsOf,
  typed: Typed | null = null,
): readonly doom.Write[] {
  const cuts = cutsOf(view)
  const worded = wordsCarried(view, writes, cuts, typed)
  const started = lastOf([...worded, ...startsKept(view, worded, cuts)])
  return lastOf([...started, ...sightKept(view, started, cuts, cutsOf)])
}

type Turn = (kind: "undo" | "redo") => void

export type Hand = EditorClient & {
  readonly typing: (said: Said | null, turn?: Turn) => void
  readonly turn: Turn
}

export function turnsOf(client: EditorClient): {
  readonly turn: Turn
  readonly follow: (typing: Turn | undefined) => void
} {
  let typing: Turn | undefined
  return {
    turn: (kind) => {
      if (typing === undefined) client[kind]()
      else typing(kind)
    },
    follow: (next) => {
      typing = next
    },
  }
}

export function byHand(client: EditorClient, layers: ReadLayers | null): Hand {
  let typed: Typed | null = null
  const turns = turnsOf(client)
  const cutsOf: CutsOf = (view) => readFilm(view, layers).cuts
  return {
    ...client,
    turn: turns.turn,
    typing: (said, turn) => {
      turns.follow(turn)
      const view = client.view()
      typed = said === null ? null : typedFrom(view, cutsOf(view), said)
    },
    push: (writes, options) => {
      const done = client.push(filmEdit(client.view(), writes, cutsOf, typed), options)
      if (done.ok && typed !== null) typed = { ...typed, last: charsOf(client.view(), typed.said) ?? "" }
      return done
    },
  }
}
