import * as doom from "@airdesign/doom"

import { checkMotion } from "./film-move-check.js"
import { type Fields, listed, only, wrongIn } from "./film-photos.js"
import { timingOf } from "./film-problems.js"
import type { OperationContext } from "./operation.js"

type Point = { readonly x: number; readonly y: number }
type Marked = NonNullable<doom.Move["with"]>

export const starts = ["at", "with", "after", "before"] as const
const colours = ["fill", "ink", "stroke", "markFill"] as const
const poseFields = [
  "x",
  "y",
  "scale",
  "scaleX",
  "scaleY",
  "rotate",
  "opacity",
  "blur",
  "w",
  "h",
  "radius",
  ...colours,
  "reveal",
  "typed",
  "count",
  "text",
  "scroll",
  "lift",
  "mask",
  "mark",
  "weight",
  "speed",
  "on",
  "word",
  "stay",
  "as",
  "place",
] as const
export const moveFields = [
  ...starts,
  "plus",
  "for",
  "feel",
  "from",
  "to",
  "steps",
  "back",
  "by",
  "every",
  "order",
  "near",
  "part",
  "side",
  "pivot",
  "pin",
  "caret",
  "bend",
  "out",
  "repeat",
  "press",
  "sound",
] as const

export type Spot = {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
  readonly middle: Point
  readonly turn: number
}
type Moved = Marked & { readonly spot?: Spot | undefined }

const tidy = (value: number) => Math.round(value * 1_000) / 1_000

function turned({ x, y }: Point, degrees: number): Point {
  const [sin, cos] = [Math.sin((degrees * Math.PI) / 180), Math.cos((degrees * Math.PI) / 180)]
  return { x: x * cos - y * sin, y: x * sin + y * cos }
}

export const motionOf = (view: doom.Doom, layer: doom.NodeId): doom.Motion =>
  doom.propOf(view.nodes.get(layer), "motion") ?? { moves: [] }

export const plain = (value: unknown): value is Fields =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export const handleOf = (value: unknown): Fields | undefined => (plain(value) && "layer" in value ? value : undefined)

export function layerBeside(at: OperationContext, field: string, value: unknown, layer: doom.NodeId, before = false) {
  const { id } = at.node(value, field)
  const shots = doom.slidesOf(at.view).map((slide) => slide.id)
  const [theirs, ours] = [id, layer].map((each) => shots.indexOf(doom.slideOf(at.view, each) ?? each))
  if (shots.includes(id) || (theirs !== ours && !(before && theirs === ours! - 1)))
    wrongIn(at)(field, `Give a layer of the same shot${before ? ", or of the shot before it" : ""}.`)
  return id
}

export function markOf(at: OperationContext, field: string, value: unknown, { layer, move }: Marked): Marked {
  const handle = handleOf(value)
  const id = layerBeside(at, field, handle?.layer ?? value, layer)
  const { moves } = motionOf(at.view, id)
  const named = handle?.move ?? moves.findLast((each) => id !== layer || each.id !== move)?.id
  if (named === undefined)
    return id === layer ? wrongIn(at)(field, "A move can't wait for itself. Name another one.") : { layer: id }
  if (!moves.some((each) => each.id === named))
    wrongIn(at)(field, `${id} has no move ${String(named)}. get({ target: "${id}" }).moves lists them.`)
  if (id === layer && named === move) wrongIn(at)(field, "A move can't wait for itself. Name another one.")
  return { layer: id, move: named as number }
}

export function feelOf(at: OperationContext, field: string, value: unknown): unknown {
  if (!Array.isArray(value)) return value
  const [x1, y1, x2, y2] = value as readonly unknown[]
  return value.length === 4
    ? { x1, y1, x2, y2 }
    : wrongIn(at)(field, 'Give a word such as "soft", { spring: 0.4 } or the four numbers of a curve.')
}

function placed(at: OperationContext, field: string, { place: value, x: across, y: down }: Fields, spot?: Spot) {
  if (value === undefined || spot === undefined) return {}
  const [x, y] = Array.isArray(value) ? (value as readonly unknown[]) : []
  if (typeof x !== "number" || typeof y !== "number")
    return wrongIn(at)(`${field}.place`, "Give the point of the shot its middle goes to, such as [960, 540].")
  const beside = (more: unknown) => (typeof more === "number" ? more : 0)
  const way = turned({ x: x + beside(across) - spot.middle.x, y: y + beside(down) - spot.middle.y }, -spot.turn)
  return { x: tidy(way.x), y: tidy(way.y) }
}

function plainWords(said: string): string {
  const parts = said.split("**")
  return parts.length % 2 === 1 ? parts.join("") : said
}

const written = {
  clock: /^\d{1,2}(?::[0-5]\d){1,2}$/,
  plain: /^-?\d+(?:\.\d+)?$/,
  either: /^-?[1-9]\d{0,2}\.\d{3}$/,
  commas: /^-?[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+)?$/,
  points: /^-?[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?$/,
  spaces: /^-?[1-9]\d{0,2}(?:['’\u00a0\u202f ]\d{3})+(?:[.,]\d+)?$/,
}

function numberIn(at: OperationContext, field: string, said: string, layer: doom.NodeId): number {
  const wrong = wrongIn(at)
  if (written.clock.test(said)) {
    if (!/\d:\d\d/.test(doom.propOf(at.view.nodes.get(layer), "text")?.chars ?? ""))
      wrong(field, `The design of this layer shows no time. Put a time such as "${said}" in it, then count to another.`)
    return said.split(":").reduce((all, each) => all * 60 + Number(each), 0)
  }
  const bare = said
    .replace("−", "-")
    .replace(/[$€£¥₫đ%]/g, "")
    .trim()
  if (written.either.test(bare))
    wrong(field, `"${said}" can be read two ways. Give the number itself: ${bare.replace(".", "")} or ${bare}.`)
  if (written.plain.test(bare)) return Number(bare)
  if (written.commas.test(bare)) return Number(bare.replaceAll(",", ""))
  if (written.points.test(bare)) return Number(bare.replaceAll(".", "").replace(",", "."))
  if (written.spaces.test(bare)) return Number(bare.replace(/['’\u00a0\u202f ]/g, "").replace(",", "."))
  return wrong(field, 'Give a number such as 1904, or a time such as "6:28".')
}

function sayable(at: OperationContext, field: string, layer: doom.NodeId, words: string) {
  const { chars = "" } = doom.propOf(at.view.nodes.get(layer), "text") ?? {}
  const later = motionOf(at.view, layer).moves.flatMap(({ from, to, steps = [] }) =>
    [from, to, ...steps].flatMap((pose) => pose?.text ?? []),
  )
  if (![chars, ...later].some((text) => text.includes(words)))
    wrongIn(at)(`${field}.word`, `${layer} does not say "${words}". It says "${chars.slice(0, 80)}".`)
}

function poseOf(at: OperationContext, field: string, value: unknown, to: Moved, more: readonly string[] = []) {
  if (!plain(value))
    return wrongIn(at)(field, "Give an object of what differs from the design, such as { y: 40, opacity: 0 }.")
  const unknown = Object.keys(value).find((name) => ![...poseFields, ...more].includes(name))
  if (unknown !== undefined)
    wrongIn(at)(`${field}.${unknown}`, `A move takes no ${unknown}. It can change ${listed(poseFields)}.`)
  const { place, ...said } = value
  const pose: Record<string, unknown> = { ...said, ...placed(at, field, value, to.spot) }
  for (const name of ["on", "as"] as const)
    if (value[name] !== undefined)
      pose[name] = layerBeside(at, `${field}.${name}`, value[name], to.layer, name === "as" && field === "from")
  if (typeof value.text === "string") pose.text = plainWords(value.text)
  if (typeof value.count === "string") pose.count = numberIn(at, `${field}.count`, value.count, to.layer)
  if (value.on === undefined && (value.word ?? value.stay) !== undefined)
    wrongIn(at)(field, 'word and stay go beside on: { on: title, word: "faster", stay: true }.')
  if (typeof value.word === "string") pose.word = { words: plainWords(value.word) }
  if (plain(pose.word) && typeof pose.word.words === "string")
    sayable(at, field, pose.on as doom.NodeId, pose.word.words)
  for (const name of colours) {
    const given = value[name]
    if (typeof given === "string" && !given.startsWith("#")) pose[name] = doom.namedColor(given) ?? given
  }
  if (value.feel !== undefined) pose.feel = feelOf(at, `${field}.feel`, value.feel)
  return pose
}

function seen(at: OperationContext, { show, hide, ...asked }: Fields): Fields {
  const name = show === undefined ? "hide" : "show"
  const when = show ?? hide
  if (when === undefined) return asked
  const extra = Object.keys(asked).find((field) => !["plus", ...starts].includes(field))
  if ((show !== undefined && hide !== undefined) || extra !== undefined)
    wrongIn(at)(name, `Send ${name} alone, with the beat or with after, before, with and plus.`)
  if (when !== true && typeof when !== "number")
    wrongIn(at)(name, "Give the beat, or true beside after, before or with.")
  const start = typeof when === "number" ? { at: when } : {}
  return { ...asked, ...start, for: 0, feel: "cut", [name === "show" ? "from" : "to"]: { opacity: 0 } }
}

export function movedFrom(at: OperationContext, told: Fields, to: Moved): Fields {
  only(at, told, [...moveFields, "show", "hide"], "A move")
  const asked = seen(at, told)
  const given = starts.filter((name) => asked[name] !== undefined)
  if (given.length > 1) wrongIn(at)(given[1]!, `Say once when it starts: ${given.join(" or ")}.`)
  if (asked.steps !== undefined && (asked.from ?? asked.to) !== undefined)
    wrongIn(at)("steps", "Give steps alone, or from and to.")
  const move: Record<string, unknown> = { ...asked }
  for (const name of ["with", "after", "before"] as const)
    if (asked[name] !== undefined) move[name] = markOf(at, name, asked[name], to)
  if (asked.near !== undefined) move.near = layerBeside(at, "near", asked.near, to.layer)
  if (asked.feel !== undefined) move.feel = feelOf(at, "feel", asked.feel)
  if (typeof asked.part === "string") move.part = { words: plainWords(asked.part) }
  for (const name of ["from", "to"] as const)
    if (asked[name] !== undefined) move[name] = poseOf(at, name, asked[name], to)
  if (asked.steps !== undefined)
    move.steps = Array.isArray(asked.steps)
      ? asked.steps.map((step: unknown, index) => poseOf(at, `steps.${String(index)}`, step, to, ["at", "feel"]))
      : wrongIn(at)("steps", "Give a list such as [{ at: 0, x: 0 }, { at: 1, x: 80 }].")
  return move
}

export const namesPlace = ({ from, to, steps }: Fields) =>
  [from, to, ...(Array.isArray(steps) ? steps : [])].some((pose) => plain(pose) && pose.place !== undefined)

export async function spotsOf(at: OperationContext, layers: readonly doom.NodeId[]): Promise<readonly Spot[]> {
  const slides = new Set(layers.flatMap((id) => doom.slideOf(at.view, id) ?? []))
  const { boxes } = await at.laid([...slides])
  const boxOf = (id: doom.NodeId) => boxes?.get(id) ?? doom.propOf(at.view.nodes.get(id), "box")
  return layers.map((layer) => {
    const { w = 0, h = 0 } = boxOf(layer) ?? {}
    let points: readonly Point[] = [
      { x: w / 2, y: h / 2 },
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: 0, y: h },
      { x: w, y: h },
    ]
    let turn = 0
    for (let id: doom.NodeId | undefined = layer; id !== undefined; id = doom.parentOf(at.view.nodes.get(id))?.id) {
      const box = boxOf(id)
      if (box === undefined) continue
      const { rotation = 0 } = doom.propOf(at.view.nodes.get(id), "box") ?? {}
      const [across, down] = [box.w / 2, box.h / 2]
      points = points.map(({ x, y }) => {
        const point = turned({ x: x - across, y: y - down }, rotation)
        return { x: point.x + across + box.x, y: point.y + down + box.y }
      })
      if (id !== layer) turn += rotation
    }
    const [middle, ...corners] = points as [Point, ...Point[]]
    const [xs, ys] = [corners.map(({ x }) => x), corners.map(({ y }) => y)]
    const [x, y] = [Math.min(...xs), Math.min(...ys)]
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, middle, turn }
  })
}

const given = (motion: doom.Motion) =>
  Object.fromEntries(Object.entries(motion).filter(([, value]) => value !== null)) as doom.Motion

export function writeMotion(at: OperationContext, asked: readonly (readonly [doom.NodeId, doom.Motion])[]) {
  const written = asked.map(([layer, motion]) => [layer, given(motion)] as const)
  for (const [, motion] of written) checkMotion(at, motion)
  const bare = (motion: doom.Motion) => motion.moves.length === 0 && Object.keys(motion).length === 1
  return at.step({
    op: "film",
    motion: new Map(written.map(([layer, motion]) => [layer, bare(motion) ? null : motion])),
  })
}

const clears = (move: Fields, names: readonly string[]) =>
  Object.fromEntries(Object.entries(move).filter(([name]) => !names.includes(name)))

function heldMove(at: OperationContext, handle: Fields): readonly [doom.NodeId, doom.Motion, doom.Move] {
  const { id } = at.node(handle.layer, "target")
  const motion = motionOf(at.view, id)
  const move = motion.moves.find((each) => each.id === handle.move)
  return move === undefined
    ? wrongIn(at)("target", `${id} has no move ${String(handle.move)}. get({ target: "${id}" }).moves lists them.`)
    : [id, motion, move]
}

export async function changeMove(at: OperationContext, handle: Fields, asked: Fields, beside: Fields) {
  const [id, motion, was] = heldMove(at, handle)
  const gone = Object.keys(asked).filter((name) => asked[name] === null)
  only(at, clears(asked, gone), [...moveFields, "show", "hide"], "A move")
  const [spot] = namesPlace(asked) ? await spotsOf(at, [id]) : []
  const next = movedFrom(at, clears(asked, gone), { layer: id, move: was.id, spot })
  const replaced = [
    ...gone,
    ...(starts.some((name) => next[name] !== undefined) ? starts : []),
    ...(next.steps === undefined ? [] : ["from", "to", "back"]),
    ...((next.from ?? next.to) === undefined ? [] : ["steps"]),
  ]
  const moves = motion.moves.map((move) => (move === was ? ({ ...clears(was, replaced), ...next } as doom.Move) : move))
  return writeMotion(at, [[id, { ...motion, ...beside, moves }]])
}

export async function forgetMove(at: OperationContext, handle: Fields) {
  const [id, motion, gone] = heldMove(at, handle)
  await writeMotion(at, [[id, { ...motion, moves: motion.moves.filter((move) => move !== gone) }]])
}

const marks = ["with", "after", "before"] as const

export function nextMoveId(at: OperationContext, layer: doom.NodeId): number {
  const slide = doom.slideOf(at.view, layer)
  const named = (slide === undefined ? [] : movesUnder(at.view, slide)).flatMap(([, { moves }]) =>
    moves.flatMap((move) => marks.flatMap((name) => (move[name]?.layer === layer ? (move[name].move ?? 0) : []))),
  )
  return Math.max(0, ...named, ...motionOf(at.view, layer).moves.map(({ id }) => id)) + 1
}

export function layerIn(at: OperationContext, target: unknown, field = "target"): doom.NodeId {
  const node = at.node(target, field)
  if (node.type === "slide") wrongIn(at)(field, "Give a layer. camera({ shot, moves }) moves the whole picture.")
  const slide = doom.slideOf(at.view, node.id)
  if (slide === undefined || timingOf(at.view, slide) === undefined)
    wrongIn(at)(field, `${node.id} is not in a shot made of layers. insert({ kind: "shot", beats: 8 }) makes one.`)
  return node.id
}

export const movesUnder = (view: doom.Doom, root: doom.NodeId): readonly (readonly [doom.NodeId, doom.Motion])[] =>
  [root, ...doom.descendantsOf(view, root).map(({ id }) => id)].flatMap((id) => {
    const motion = doom.propOf(view.nodes.get(id), "motion")
    return motion === undefined ? [] : [[id, motion] as const]
  })

export async function keepMoves(at: OperationContext, was: doom.NodeId, motion: doom.Motion, now: doom.NodeId) {
  const named = (id: doom.NodeId) => (id === was ? now : id)
  const slides = doom.slidesOf(at.view).map(({ id }) => id)
  const written = slides.flatMap((slide) =>
    movesUnder(at.view, slide).flatMap(([layer, held]) => {
      const next = doom.amongLayers(held, named)
      return doom.sameValue(next, held) ? [] : [[layer, next] as const]
    }),
  )
  await writeMotion(at, [...written, [now, doom.amongLayers(motion, named)]])
  for (const target of slides) {
    const timing = timingOf(at.view, target)
    const next = timing && doom.amongLayers(timing, named)
    if (next !== undefined && !doom.sameValue(next, timing))
      await at.step({ op: "film", shot: { target, timing: next } })
  }
}
