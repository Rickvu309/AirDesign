import * as doom from "@airdesign/doom"

import { lengthIn } from "./acts/when.js"
import { countGone, numberIn, withCount } from "./film-count.js"
import { checkMotion } from "./film-move-check.js"
import { layerBeside, type Marked, markOf, motionOf, plain } from "./film-marks.js"
import { type Fields, listed, only, wrongIn } from "./film-photos.js"
import { timingOf } from "./film-problems.js"
import { type Spot, spotsOf, turned } from "./film-spots.js"
import { weightNumber } from "./film-weights.js"
import type { OperationContext } from "./operation.js"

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
  "count",
] as const
const besidePoses = ["side", "pivot", "pin", "by", "every", "order", "caret"] as const

type Moved = Marked & { readonly spot?: Spot | undefined }

const tidy = (value: number) => Math.round(value * 1_000) / 1_000

export const colorOf = (value: unknown): unknown =>
  typeof value === "string" && !value.startsWith("#") ? (doom.namedColor(value) ?? value) : value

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

function maskInside(asked: Fields, fresh: boolean): Fields {
  const { mask, ...rest } = asked
  const name = rest.from === undefined && rest.to !== undefined ? "to" : "from"
  const pose = rest[name] ?? (fresh && rest.steps === undefined ? {} : undefined)
  return mask === undefined || !plain(pose) ? asked : { ...rest, [name]: { mask, ...pose } }
}

const partings: readonly unknown[] = ["letter", "word", "line"]

function rolling(at: OperationContext, asked: Fields, rows: boolean): Fields {
  const { from, to, steps } = asked
  const poses: readonly unknown[] = [from, to, ...(Array.isArray(steps) ? steps : [])]
  const rolls = poses.some((pose) => plain(pose) && pose.text !== undefined)
  const by = [asked.by, ...poses.map((pose) => (plain(pose) ? pose.by : undefined))].find((each) => each !== undefined)
  if (!rolls || !partings.includes(by)) return asked
  const gone: readonly string[] = rows ? ["by"] : ["by", "every", "order"]
  const whole = (pose: unknown) => (plain(pose) ? clears(pose, gone) : pose)
  at.noted(() => ["Words that change to other words roll by themselves, letter by letter, so by was left out."])
  return {
    ...clears(asked, gone),
    ...(from === undefined ? {} : { from: whole(from) }),
    ...(to === undefined ? {} : { to: whole(to) }),
  }
}

export function besidePose(at: OperationContext, told: Fields, fresh = true, rows = false): Fields {
  const asked = rolling(at, maskInside(told, fresh), rows)
  const next: Record<string, unknown> = { ...asked }
  for (const [name, other] of [
    ["show", "hide"],
    ["hide", "show"],
  ] as const) {
    if (asked[name] !== false || !starts.some((field) => asked[field] !== undefined)) continue
    delete next[name]
    next[other] ??= true
  }
  for (const name of ["from", "to"] as const) {
    const pose = asked[name]
    if (!plain(pose)) continue
    const own = besidePoses.filter((field) => pose[field] !== undefined)
    const twice = own.find((field) => next[field] !== undefined && !doom.sameValue(next[field], pose[field]))
    if (twice !== undefined) wrongIn(at)(twice, `Say ${twice} once, beside from and to.`)
    for (const field of own) next[field] = pose[field]
    next[name] = Object.fromEntries(Object.entries(pose).filter(([field]) => !own.some((each) => each === field)))
  }
  return next
}

function sayable(at: OperationContext, field: string, layer: doom.NodeId, words: string) {
  const { chars = "" } = doom.propOf(at.view.nodes.get(layer), "text") ?? {}
  const later = motionOf(at.view, layer).moves.flatMap(({ from, to, steps = [] }) =>
    [from, to, ...steps].flatMap((pose) => pose?.text ?? []),
  )
  if (![chars, ...later].some((text) => text.includes(words)))
    wrongIn(at)(`${field}.word`, `${layer} does not say "${words}". It says "${chars.slice(0, 80)}".`)
}

function inOwnWords(at: OperationContext, { rotation, color, ...pose }: Fields, layer: doom.NodeId): Fields {
  const node = at.view.nodes.get(layer)
  const isLine = (doom.propOf(node, "fills") ?? []).length === 0 && (doom.propOf(node, "strokes") ?? []).length > 0
  const paints = doom.propOf(node, "text") !== undefined ? "ink" : isLine ? "stroke" : "fill"
  return {
    ...(rotation === undefined ? {} : { rotate: rotation }),
    ...(color === undefined ? {} : { [paints]: color }),
    ...pose,
  }
}

function poseOf(at: OperationContext, field: string, told: unknown, to: Moved, more: readonly string[] = []) {
  const value = plain(told) ? inOwnWords(at, told, to.layer) : told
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
  if (typeof value.weight === "string") pose.weight = weightNumber(value.weight)
  if (typeof value.text === "string") pose.text = plainWords(value.text)
  if (typeof value.count === "string") pose.count = numberIn(at, `${field}.count`, value.count, to.layer)
  if (value.on === undefined && (value.word ?? value.stay) !== undefined)
    wrongIn(at)(field, 'word and stay go beside on: { on: title, word: "faster", stay: true }.')
  if (typeof value.word === "string") pose.word = { words: plainWords(value.word) }
  if (plain(pose.word) && typeof pose.word.words === "string")
    sayable(at, field, pose.on as doom.NodeId, pose.word.words)
  for (const name of colours) if (value[name] !== undefined) pose[name] = colorOf(value[name])
  if (value.feel !== undefined) pose.feel = feelOf(at, `${field}.feel`, value.feel)
  return pose
}

export function startOf(at: OperationContext, field: string, when: unknown, asked: Fields): Fields {
  const tied = starts.some((name) => asked[name] !== undefined)
  if (typeof when !== "number" && (when !== true || !tied))
    wrongIn(at)(field, `Give the beat, or true beside after, before or with: { ${field}: true, after: pressed }.`)
  return typeof when === "number" ? { at: when } : asked.at === undefined ? {} : { at: asked.at }
}

function seen(at: OperationContext, { show, hide, ...asked }: Fields): Fields {
  const name = show === undefined ? "hide" : "show"
  const when = show ?? hide
  if (when === undefined) return asked
  const extra = Object.keys(asked).find((field) => !["plus", ...starts].includes(field))
  if ((show !== undefined && hide !== undefined) || extra !== undefined)
    wrongIn(at)(name, `Send ${name} alone, with the beat or with after, before, with and plus.`)
  return {
    ...asked,
    ...startOf(at, name, when, asked),
    for: 0,
    feel: "cut",
    [name === "show" ? "from" : "to"]: { opacity: 0 },
  }
}

export function movedFrom(at: OperationContext, told: Fields, to: Moved): Fields {
  only(at, told, [...moveFields, "show", "hide"], "A move")
  const asked = withCount(at, seen(at, told), to.layer)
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

const keptPoses = (was: doom.Move, { from, to, steps, ...next }: Partial<doom.Move>): Partial<doom.Move> => ({
  ...next,
  ...(from === undefined ? {} : { from: { ...was.from, ...from } }),
  ...(to === undefined ? {} : { to: { ...was.to, ...to } }),
  ...(steps === undefined ? {} : { steps: steps.map((step, each) => ({ ...was.steps?.[each], ...step })) }),
})

export async function changeMove(at: OperationContext, handle: Fields, asked: Fields, beside: Fields) {
  const [id, motion, held] = heldMove(at, handle)
  const was = asked.count === undefined ? held : countGone(held)
  if (asked.count != null && was.steps !== undefined) wrongIn(at)("count", "This move has steps. Give count in them.")
  const gone = Object.keys(asked).filter((name) => asked[name] === null)
  only(at, clears(asked, gone), [...moveFields, "show", "hide"], "A move")
  const [spot] = namesPlace(asked) ? await spotsOf(at, [id]) : []
  const told = movedFrom(at, clears(asked, gone), { layer: id, move: was.id, spot })
  const besideCount = (name: "from" | "to") =>
    asked.count != null && asked[name] === undefined && told[name] !== undefined && was[name] !== undefined
      ? { [name]: { ...was[name], ...(told[name] as Fields) } }
      : {}
  const next: Fields = at.entered() ? keptPoses(was, told) : { ...told, ...besideCount("from"), ...besideCount("to") }
  const masked = [was.from, was.to, next.from, next.to].some((pose) => plain(pose) && pose.mask === true)
  if (next.every !== undefined && (next.by ?? was.by) === undefined && !masked)
    wrongIn(at)("every", "This one move has no parts. In a list of rows, each one's own plus is its delay.")
  const replaced = [
    ...gone,
    ...(starts.some((name) => next[name] !== undefined) ? [...starts, "plus"] : []),
    ...(next.steps === undefined ? [] : ["from", "to", "back"]),
    ...((next.from ?? next.to) === undefined ? [] : ["steps"]),
  ]
  const moves = motion.moves.map((move) =>
    move === held ? ({ ...clears(was, replaced), ...next } as doom.Move) : move,
  )
  return writeMotion(at, [[id, { ...motion, ...beside, moves }]])
}

export async function forgetMove(at: OperationContext, handle: Fields) {
  const [id, motion, gone] = heldMove(at, handle)
  const { at: start, with: beside, after, before, plus = 0 } = gone
  const own = Object.entries({ at: start, with: beside, after, before }).filter(([, value]) => value !== undefined)
  const freed = (layer: doom.NodeId, move: doom.Move): doom.Move => {
    if (move.with?.layer !== id || move.with.move !== gone.id) return move
    const { with: _with, plus: later = 0, ...kept } = move
    const longer = before === undefined ? 0 : lengthIn(at.view, layer, move) - lengthIn(at.view, id, gone)
    return { ...kept, ...Object.fromEntries(own), plus: tidy(later + plus + longer) }
  }
  const slide = doom.slideOf(at.view, id)
  const others = slide === undefined ? [] : movesUnder(at.view, slide)
  await writeMotion(at, [
    ...others
      .filter(([layer]) => layer !== id)
      .map(([layer, held]) => [layer, { ...held, moves: held.moves.map((move) => freed(layer, move)) }] as const),
    [id, { ...motion, moves: motion.moves.filter((move) => move !== gone).map((move) => freed(id, move)) }],
  ])
}

const marks = ["with", "after", "before"] as const

export function nextMoveId(at: OperationContext, layer: doom.NodeId): number {
  const slide = doom.slideOf(at.view, layer)
  const { sounds = [], ground } = (slide === undefined ? undefined : timingOf(at.view, slide)) ?? {}
  const moves = (slide === undefined ? [] : movesUnder(at.view, slide)).flatMap(([, motion]) => motion.moves)
  const waited = [...moves, ...sounds].flatMap((one) => marks.map((name) => one[name]))
  const turns = (ground?.turns ?? []).map(({ after }) => after)
  const named = [...waited, ...turns].flatMap((mark) => (mark?.layer === layer ? (mark.move ?? 0) : []))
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
