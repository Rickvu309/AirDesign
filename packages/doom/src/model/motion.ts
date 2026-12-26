import { readFilmName, readNodeRef } from "./film.js"
import type { NodeId } from "./ids.js"
import { readColor } from "./paint.js"
import {
  type Reader,
  boolean,
  describe,
  finite,
  integer,
  list,
  literal,
  object,
  oneOf,
  pair,
  reject,
  shapeOf,
  words,
} from "./read-kit.js"

const longest = 256
const wordy = 2_000

const share = finite(0, 1)
const units = finite(-100_000, 100_000)
const length = finite(0, 100_000)
const degrees = finite(-3_600, 3_600)
const slight = finite(-25, 25)
const times = finite(0, 100)
const size = finite(0, 1_000)
const beats = finite(0, longest)

export const feels = ["soft", "guided", "snappy", "heavy", "bouncy", "whip", "even", "cut"] as const
const over = finite(-4, 4)
const readFeel = oneOf<
  | (typeof feels)[number]
  | { readonly spring: number }
  | { readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number }
>(literal(feels), object({ spring: share }), object({ x1: share, y1: over, x2: share, y2: over }))

const readPart = object({ words: words(wordy, 1) }, { nth: integer(1, 1_000) })

const poseFields = {
  x: units,
  y: units,
  scale: times,
  scaleX: times,
  scaleY: times,
  rotate: degrees,
  turnX: slight,
  turnY: slight,
  opacity: share,
  blur: size,
  w: length,
  h: length,
  radius: length,
  fill: readColor,
  ink: readColor,
  stroke: readColor,
  reveal: share,
  typed: share,
  count: finite(-1e12, 1e12),
  text: words(wordy),
  scroll: units,
  lift: size,
  mark: share,
  markFill: readColor,
  weight: finite(100, 900),
  speed: times,
  mask: boolean,
  on: readNodeRef,
  as: readNodeRef,
  word: readPart,
  stay: boolean,
} as const

const readPose = object({}, poseFields)
export type Pose = ReturnType<typeof readPose>

const readStep = object({ at: beats }, { ...poseFields, feel: readFeel })
export const partings = ["letter", "word", "line", "child"] as const
export const partOrders = ["first", "last", "middle", "edges", "mixed"] as const
export const moveSides = ["left", "right", "top", "bottom"] as const

const readMark: Reader<{ readonly layer: NodeId; readonly move?: number }> = object(
  { layer: readNodeRef },
  { move: integer(1, 10_000) },
)

const starts = { with: readMark, after: readMark, before: readMark, plus: finite(-longest, longest) }

const twice = finite(0, 2)
const readSound = oneOf<string | { readonly play?: string; readonly loud?: number; readonly plus?: number }>(
  readFilmName,
  object({}, { play: readFilmName, loud: twice, plus: starts.plus }),
)

const readPress = oneOf<boolean | "own">(boolean, literal(["own"]))
const side = literal(moveSides)
const led = { at: beats, after: readMark, plus: finite(-longest, longest), for: beats, feel: readFeel, side }

const moveShape = object(
  { id: integer(1, 10_000) },
  {
    ...led,
    ...starts,
    from: readPose,
    to: readPose,
    steps: list(readStep, 64, 2),
    back: boolean,
    by: literal(partings),
    every: beats,
    order: literal(partOrders),
    part: readPart,
    near: readNodeRef,
    pivot: pair(share),
    pin: pair(share),
    caret: boolean,
    repeat: integer(0, 1_000),
    press: readPress,
    sound: readSound,
    out: boolean,
    bend: over,
  },
)
export type Move = ReturnType<typeof moveShape>

type Start = Pick<Move, "at" | "with" | "after" | "before">
const startsIn = ({ at, with: beside, after, before }: Start) =>
  [at, beside, after, before].filter((start) => start !== undefined).length

const readMove: Reader<Move> = describe(
  (raw) => {
    const move = moveShape(raw)
    const { from, to, steps } = move
    return startsIn(move) > 1 || (steps && (from ?? to)) ? reject() : move
  },
  () => ({ one: shapeOf(moveShape) }),
)

const motionShape = object(
  { moves: list(readMove, 32) },
  {
    depth: finite(-10, 10),
    plays: object({}, { from: finite(0, 36_000), speed: times, hold: boolean }),
  },
)
export type Motion = ReturnType<typeof motionShape>

export const readMotion: Reader<Motion> = describe(
  (raw) => {
    const motion = motionShape(raw)
    const ids = new Set(motion.moves.map(({ id }) => id))
    return ids.size === motion.moves.length ? motion : reject()
  },
  () => ({ motion: shapeOf(motionShape), unique: "id" }),
)

export const joins = ["match", "fade", "push", "wipe", "through", "grow", "back"] as const

const readLook = object(
  { at: beats },
  {
    ...starts,
    see: readNodeRef,
    also: list(readNodeRef, 63),
    follow: boolean,
    fill: finite(0.01, 10),
    x: units,
    y: units,
    w: finite(1, 100_000),
    rotate: degrees,
    for: beats,
    feel: readFeel,
    sound: readFilmName,
  },
)

const heardShape = object({ play: readFilmName }, { at: beats, ...starts, loud: twice })
type Heard = ReturnType<typeof heardShape>
const readHeard: Reader<Heard> = describe(
  (raw) => {
    const heard = heardShape(raw)
    return startsIn(heard) === 1 ? heard : reject()
  },
  () => ({ sound: shapeOf(heardShape), one: "start" }),
)

export const grounds = ["plain", "flow", "dots"] as const
const shades = list(readColor, 5, 1)
const readGround = object(
  { look: literal(grounds), colors: shades },
  {
    side,
    turns: list(object({ colors: shades }, { ...led, layer: readNodeRef }), 16),
  },
)

const timingShape = object(
  { beats: finite(0.5, longest) },
  {
    camera: list(readLook, 64),
    sound: readFilmName,
    sounds: list(readHeard, 32),
    bed: twice,
    join: object(
      { how: literal(joins) },
      { layer: readNodeRef, side, for: beats, feel: readFeel, sound: readFilmName },
    ),
    ground: readGround,
  },
)
export type Timing = ReturnType<typeof timingShape>

export const readTiming: Reader<Timing> = describe(
  (raw) => {
    const timing = timingShape(raw)
    return Number.isInteger(timing.beats * 2) ? timing : reject()
  },
  () => ({ timing: shapeOf(timingShape), beats: 0.5 }),
)

const layerKeys: ReadonlySet<string> = new Set(["layer", "near", "on", "as", "see"])

export const amongLayers = <T>(value: T, named: (id: NodeId) => NodeId): T => {
  if (typeof value !== "object" || value === null) return value
  if (Array.isArray(value)) return value.map((each) => amongLayers(each, named)) as T
  const next = (key: string, each: unknown) => {
    if (layerKeys.has(key)) return named(each as NodeId)
    return key === "also" ? (each as NodeId[]).map(named) : amongLayers(each, named)
  }
  return Object.fromEntries(Object.entries(value).map(([key, each]) => [key, next(key, each)])) as T
}
