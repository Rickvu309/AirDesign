import { BlockPropertyError, quote } from "../../tree/index.js"
import { type Camera, type Flat, type Point, viewOf } from "./camera.js"
import { backdropCaps as caps, backdropFacts as f } from "./facts.js"
import { type SceneScript, coloured } from "./colour.js"
import { type Inked, inkShot } from "./ink.js"
import { type Kind, type Side, type Thing, type Time, kinds, sides, solidKinds } from "./marks.js"
import { type Piece, piecesOf } from "./objects.js"
import { shapeValues } from "./art.js"
import defaults from "./defaults.json" with { type: "json" }
import { type SettingName, cameraFrom, settingFor } from "./settings.js"

type Fields = Readonly<Record<string, unknown>>

export type Backdrop = {
  readonly setting: SettingName
  readonly camera: Fields
  readonly time: Time
  readonly light: number
  readonly objects: readonly Fields[]
  readonly script?: SceneScript
}

const sizes = new Map(
  Object.entries(defaults.kinds).map(([kind, [across, deep, tall]]): readonly [string, Point] => [
    kind,
    [across!, deep!, tall!],
  ]),
)
const flatKinds: readonly Kind[] = ["road", "tiles", "tracks", "lights", "water", "field", "path"]
const fields = new Set([
  "kind",
  "name",
  "at",
  "size",
  "windows",
  "door",
  "front",
  "wall",
  "board",
  "steps",
  "every",
  "lanes",
  "crossing",
  "grid",
])
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value)

function refuse(field: string, note: string): never {
  throw new BlockPropertyError(field, `backdrop: ${note}`)
}

function numberIn(field: string, value: unknown, low: number, high: number, fallback: number) {
  if (value === undefined) return fallback
  if (!isNumber(value) || value < low || value > high)
    refuse(field, `give ${field} as a number from ${String(low)} to ${String(high)}`)
  return value
}

function cameraOf(raw: Readonly<Record<string, unknown>>, base: Camera): Camera {
  const extra = Object.keys(raw).find((key) => !["at", "height", "turn", "tilt", "lens"].includes(key))
  if (extra !== undefined) refuse(`camera.${extra}`, "give camera as { height, turn, tilt, lens, at: [x, y] }")
  const at = raw.at
  if (
    at !== undefined &&
    !(Array.isArray(at) && at.length === 2 && at.every((n) => isNumber(n) && Math.abs(n) <= caps.reach))
  )
    refuse("camera.at", `give camera.at as [x, y] in metres within ${String(caps.reach)}`)
  return {
    at: (at as Flat | undefined) ?? base.at,
    height: numberIn("camera.height", raw.height, f.lowest, f.highest, base.height),
    turn: numberIn("camera.turn", raw.turn, -f.fullTurn, f.fullTurn, base.turn),
    tilt: numberIn("camera.tilt", raw.tilt, -f.steepest, f.steepest, base.tilt),
    lens: numberIn("camera.lens", raw.lens, f.widest, f.longest, base.lens),
  }
}

function pairOf(field: string, value: unknown) {
  if (value === undefined) return undefined
  if (
    !(Array.isArray(value) && value.length === 2 && value.every((n) => Number.isInteger(n) && n >= 1 && n <= caps.grid))
  )
    refuse(field, `give ${field} as [columns, rows], whole numbers from 1 to ${String(caps.grid)}`)
  return value as unknown as Flat
}

function sideOf(field: string, value: unknown) {
  if (value === undefined) return undefined
  if (!sides.includes(value as Side)) refuse(field, `give ${field} as one of ${sides.join(", ")}`)
  return value as Side
}

function thingOf(raw: Readonly<Record<string, unknown>>, at: number, field: string): Thing {
  const where = `${field}[${String(at)}]`
  const kind = raw.kind as Kind
  if (!kinds.includes(kind)) refuse(`${where}.kind`, `give kind as one of ${kinds.join(", ")}`)
  const extra = kind === "shape" ? undefined : Object.keys(raw).find((key) => !fields.has(key))
  if (extra !== undefined)
    refuse(`${where}.${extra}`, `${quote(extra)} is not an object field; use ${[...fields].join(", ")}`)
  const name = raw.name ?? `${kind[0]!.toUpperCase()}${kind.slice(1)} ${String(at + 1)}`
  if (typeof name !== "string" || name.trim() === "" || name.length > caps.nameLength)
    refuse(`${where}.name`, `give name as 1 to ${String(caps.nameLength)} characters`)
  const spot = raw.at
  if (
    !(
      Array.isArray(spot) &&
      spot.length >= 2 &&
      spot.length <= f.axes &&
      spot.every((n) => isNumber(n) && Math.abs(n) <= caps.reach)
    )
  )
    refuse(`${where}.at`, `give at as [x, y] or [x, y, z] in metres within ${String(caps.reach)}`)
  const given = raw.size ?? sizes.get(kind)
  if (
    !(
      Array.isArray(given) &&
      given.length >= 2 &&
      given.length <= f.axes &&
      given.every((n) => isNumber(n) && n >= 0 && n <= caps.reach)
    )
  )
    refuse(`${where}.size`, `give size as [width, depth, height] in metres from 0 to ${String(caps.reach)}`)
  const size: Point = [given[0], given[1], flatKinds.includes(kind) ? 0 : (given[2] ?? sizes.get(kind)![2])]
  const empty =
    kind === "fence" || kind === "lanterns"
      ? size[0] + size[1] < f.smallest || size[2] < f.smallest
      : flatKinds.includes(kind)
        ? size[0] < f.smallest || size[1] < f.smallest
        : size.some((n) => n < f.smallest)
  if (empty)
    refuse(`${where}.size`, `${quote(name)} needs a size of at least ${String(f.smallest)} m on each side it has`)
  const every = numberIn(`${where}.every`, raw.every, f.smallestEvery, caps.reach, kind === "fence" ? f.bars : f.tile)
  const steps = raw.steps === undefined ? undefined : numberIn(`${where}.steps`, raw.steps, 2, caps.steps, 2)
  if (steps !== undefined && !Number.isInteger(steps)) refuse(`${where}.steps`, "give steps as a whole number")
  const lanes = raw.lanes === undefined ? undefined : numberIn(`${where}.lanes`, raw.lanes, 1, caps.lanes, 1)
  const crossing = raw.crossing === undefined ? undefined : numberIn(`${where}.crossing`, raw.crossing, 0, size[1], 0)
  const windows = pairOf(`${where}.windows`, raw.windows)
  const grid = pairOf(`${where}.grid`, raw.grid)
  const door = sideOf(`${where}.door`, raw.door)
  const front = sideOf(`${where}.front`, raw.front)
  const wall = sideOf(`${where}.wall`, raw.wall)
  const board = sideOf(`${where}.board`, raw.board)
  const drawn = kind === "shape" ? shapeValues(raw) : undefined
  if (drawn !== undefined && "note" in drawn) refuse(`${where}.${drawn.field}`, drawn.note)
  return {
    kind,
    name: name.trim(),
    at: [spot[0], spot[1], spot[2] ?? 0],
    size,
    every,
    ...(windows === undefined ? {} : { windows }),
    ...(grid === undefined ? {} : { grid }),
    ...(door === undefined ? {} : { door }),
    ...(front === undefined ? {} : { front }),
    ...(wall === undefined ? {} : { wall }),
    ...(board === undefined ? {} : { board }),
    ...(steps === undefined ? {} : { steps }),
    ...(lanes === undefined ? {} : { lanes }),
    ...(crossing === undefined ? {} : { crossing }),
    ...(drawn === undefined ? {} : drawn),
  }
}

const inside = (thing: Thing, eye: Point) =>
  (solidKinds as readonly Kind[]).includes(thing.kind) &&
  [0, 1, 2].every((axis) => eye[axis]! > thing.at[axis]! && eye[axis]! < thing.at[axis]! + thing.size[axis]!)

type Read = {
  readonly pieces: readonly Piece[]
  readonly camera: Camera
  readonly ground: number
  readonly outdoor: boolean
}

export function readBackdrop({ setting, camera, objects }: Backdrop): Read {
  const preset = setting === "none" ? undefined : settingFor(setting)
  if (objects.length > caps.objects) refuse("objects", `a backdrop holds ${String(caps.objects)} objects`)
  const sent: readonly Readonly<Record<string, unknown>>[] = [...(preset?.objects ?? []), ...objects]
  const things = sent.map((raw, at) =>
    at < sent.length - objects.length
      ? thingOf(raw, at, "setting")
      : thingOf(raw, at - (sent.length - objects.length), "objects"),
  )
  const base: Camera = preset?.camera ?? cameraFrom(defaults.camera)
  const chosen = cameraOf(camera, base)
  const ground = preset?.ground ?? 0
  const eye: Point = [chosen.at[0], chosen.at[1], ground + chosen.height]
  const blocked = things.find((thing) => inside(thing, eye))
  if (blocked !== undefined)
    refuse("camera", `the camera stands inside ${quote(blocked.name)}; move camera.at or change its height`)
  const pieces = piecesOf(things)
  if (pieces.length > caps.pieces)
    refuse(
      "objects",
      `this backdrop draws ${String(pieces.length)} pieces and holds ${String(caps.pieces)}; use fewer desks, chairs or buildings`,
    )
  return { pieces, camera: chosen, ground, outdoor: !things.some((thing) => thing.kind === "room") }
}

export function inkBackdrop(backdrop: Backdrop, w: number, h: number, lines: readonly number[]): readonly Inked[] {
  const read = readBackdrop(backdrop)
  const angle = (backdrop.light * Math.PI) / f.halfTurn
  const shot = inkShot({
    pieces: read.pieces,
    view: viewOf(read.camera, w, h, read.ground),
    light: [Math.sin(angle), Math.cos(angle)],
    time: backdrop.time,
    outdoor: read.outdoor,
    lines,
  })
  return backdrop.script === undefined ? shot : coloured(shot, backdrop.script, read.outdoor, w, h)
}
