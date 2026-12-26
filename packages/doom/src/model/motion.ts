import { readFilmName } from "./film.js"
import { type NodeId, readNodeId } from "./ids.js"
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
  quad,
  reject,
  shapeOf,
  words,
  wrongForm,
} from "./read-kit.js"

const longest = 256
const wordy = 2_000

const share = finite(0, 1)
const units = finite(-100_000, 100_000)
const length = finite(0, 100_000)
const degrees = finite(-3_600, 3_600)
const slight = finite(-25, 25)
const beats = finite(0, longest)

const readLayer: Reader<NodeId> = describe(
  (raw) => readNodeId(raw) ?? wrongForm({ code: "node-id" }),
  () => "layer-id",
)

export const feels = ["soft", "guided", "snappy", "heavy", "bouncy", "whip", "even", "cut"] as const
type Curve = { readonly spring: number } | readonly [number, number, number, number]
const readFeel = oneOf<(typeof feels)[number] | Curve>(
  literal(feels),
  object({ spring: share }),
  quad(finite(-4, 4)) as Reader<Curve>,
)

const poseFields = {
  x: units,
  y: units,
  scale: finite(0, 100),
  scaleX: finite(0, 100),
  scaleY: finite(0, 100),
  rotate: degrees,
  turnX: slight,
  turnY: slight,
  opacity: share,
  blur: finite(0, 1_000),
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
  lift: finite(0, 1_000),
  mark: share,
  markFill: readColor,
  weight: finite(100, 900),
  speed: finite(0, 100),
  mask: boolean,
  on: readLayer,
  as: readLayer,
} as const

const readPose = object({}, poseFields)
export type Pose = ReturnType<typeof readPose>

const readStep = object({ at: beats }, { ...poseFields, feel: readFeel })
export const partings = ["letter", "word", "line", "child"] as const
export const partOrders = ["first", "last", "middle", "edges", "mixed"] as const
export const moveSides = ["left", "right", "top", "bottom"] as const

const readMoveId = integer(1, 10_000)

const readMark: Reader<{ readonly layer: NodeId; readonly move?: number }> = object(
  { layer: readLayer },
  { move: readMoveId },
)

const readPart = object({ words: words(wordy, 1) }, { nth: integer(1, 1_000) })

const moveShape = object(
  { id: readMoveId },
  {
    at: beats,
    with: readMark,
    after: readMark,
    before: readMark,
    plus: finite(-longest, longest),
    for: beats,
    feel: readFeel,
    from: readPose,
    to: readPose,
    steps: list(readStep, 64, 2),
    back: boolean,
    by: literal(partings),
    every: beats,
    order: literal(partOrders),
    part: readPart,
    near: readLayer,
    side: literal(moveSides),
    pivot: pair(share),
    pin: pair(share),
    caret: boolean,
    repeat: integer(0, 1_000),
    press: boolean,
    sound: readFilmName,
  },
)
export type Move = ReturnType<typeof moveShape>

const readMove: Reader<Move> = describe(
  (raw) => {
    const move = moveShape(raw)
    const { at, with: beside, after, before, from, to, steps = [] } = move
    const starts = [at, beside, after, before].filter((start) => start !== undefined)
    const falls = steps.some((step, index) => index > 0 && step.at < steps[index - 1]!.at)
    return starts.length > 1 || falls || (steps.length > 0 && (from ?? to) !== undefined) ? reject() : move
  },
  () => ({ move: shapeOf(moveShape), one: ["start", "steps"], rising: "steps" }),
)

const motionShape = object(
  { moves: list(readMove, 32) },
  {
    depth: finite(-10, 10),
    plays: object({}, { from: finite(0, 36_000), speed: finite(0, 100), hold: boolean }),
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
    see: readLayer,
    fill: finite(0.01, 10),
    x: units,
    y: units,
    w: finite(1, 100_000),
    rotate: degrees,
    turnX: slight,
    turnY: slight,
    for: beats,
    feel: readFeel,
  },
)

const timingShape = object(
  { beats: finite(0.5, longest) },
  {
    camera: list(readLook, 64),
    sound: readFilmName,
    join: object({ how: literal(joins) }, { layer: readLayer, side: literal(moveSides), for: beats, feel: readFeel }),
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
  return Object.fromEntries(
    Object.entries(value).map(([key, each]) => [
      key,
      layerKeys.has(key) ? named(each as NodeId) : amongLayers(each, named),
    ]),
  ) as T
}
