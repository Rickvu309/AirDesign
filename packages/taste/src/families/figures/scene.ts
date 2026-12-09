import { figureCaps, figureFacts as f } from "./facts.js"
import { BlockPropertyError, spellingDistance } from "../../tree/index.js"
import type { Camera } from "./camera.js"

export type Tone = "base" | "structure" | "subject" | "lit"
export type Triple = readonly [number, number, number]

type Named = { readonly name: string; readonly tone: Tone; readonly group?: string }
export type Box = Named & {
  readonly kind: "box"
  readonly at: Triple
  readonly size: Triple
  readonly round: number
  readonly bevel: number
}
export type Cylinder = Named & {
  readonly kind: "cylinder"
  readonly at: Triple
  readonly radius: number
  readonly height: number
}
export type Rod = Named & {
  readonly kind: "rod"
  readonly at: Triple
  readonly axis: "x" | "y"
  readonly length: number
  readonly radius: number
}
export type SolidPart = Box | Cylinder | Rod
export type Turned = Named & {
  readonly kind: "turned"
  readonly at: Triple
  readonly axis: "x" | "y" | "z"
  readonly profile: readonly (readonly [number, number])[]
}
export type Ball = Named & { readonly kind: "ball"; readonly at: Triple; readonly radius: number }
export type Collar = { readonly at: number; readonly radius: number; readonly length: number }
export type Pipe = Named & {
  readonly kind: "pipe"
  readonly points: readonly Triple[]
  readonly radius: number
  readonly bend: number
  readonly collars: readonly Collar[]
}
export type RoundPart = Turned | Ball | Pipe
type On = Named & { readonly on: string }
export type Ticks = On & {
  readonly kind: "ticks"
  readonly at: Triple
  readonly major: number
  readonly mark: number
} & (
    | { readonly axis: "x" | "y"; readonly length: number; readonly every: number }
    | { readonly axis: "round"; readonly radius: number; readonly count: number }
  )
export type Knurl = On & { readonly kind: "knurl"; readonly count: number }
export type Ring = On & { readonly kind: "ring"; readonly at: Triple; readonly radius: number }
export type Dots = On & {
  readonly kind: "dots"
  readonly at: Triple
  readonly columns: number
  readonly rows: number
  readonly gap: number
}
export type Needle = On & {
  readonly kind: "needle"
  readonly at: Triple
  readonly length: number
  readonly turn: number
}
export type Detail = Ticks | Knurl | Ring | Dots | Needle
export type Part = SolidPart | RoundPart | Detail
export type Group = { readonly name: string; readonly apart: Triple }
export type Pin = { readonly on: string; readonly label: string }
export type Scene = {
  readonly camera: Camera
  readonly pose: { readonly apart: number }
  readonly groups: readonly Group[]
  readonly parts: readonly Part[]
  readonly highlight?: string
  readonly pins: readonly Pin[]
}

const { reach } = f
const kinds = ["box", "cylinder", "rod", "turned", "ball", "pipe", "ticks", "knurl", "ring", "dots", "needle"] as const
const tones = ["base", "structure", "subject", "lit"] as const
const solids: ReadonlySet<string> = new Set(["box", "cylinder", "rod"])
const bodies: ReadonlySet<string> = new Set([...solids, "turned", "ball", "pipe"])

const grouped = (value: number) => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",")
const listed = (words: readonly string[]) =>
  words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} or ${words.at(-1)!}`
const fail = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `figure: ${note}`)
}
const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

type Read<T> = (value: unknown, where: string) => T

const number =
  (low: number, high: number, whole = false): Read<number> =>
  (value, where) =>
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= low &&
    value <= high &&
    (!whole || Number.isInteger(value))
      ? value
      : fail("parts", `${where} is ${whole ? "a whole number" : "a number"} from ${grouped(low)} to ${grouped(high)}`)
const size = number(f.smallest, reach)
const triple =
  (each: Read<number>): Read<Triple> =>
  (value, where) =>
    Array.isArray(value) && value.length === f.triple
      ? [each(value[0], `${where} x`), each(value[1], `${where} y`), each(value[2], `${where} z`)]
      : fail("parts", `${where} is three numbers, [x, y, z]`)
const choice =
  <const T extends string>(options: readonly T[]): Read<T> =>
  (value, where) =>
    options.find((option) => option === value) ?? fail("parts", `${where} is ${listed(options)}`)
const nameRule = /^[\p{L}\p{N}](?:[\p{L}\p{M}\p{N} .,'()/#&+:-]*[\p{L}\p{M}\p{N}.)])?$/u
const nameWords = `a name of 1 to ${String(f.nameLength)} letters, digits, spaces and . , ' ( ) / # & + : -, starting with a letter or digit`
const named =
  (field: string): Read<string> =>
  (value, where) =>
    typeof value === "string" && value.length <= f.nameLength && nameRule.test(value)
      ? value
      : fail(field, `${where} is ${nameWords}; ${JSON.stringify(value)} is not`)
const nameOf = named("parts")
const exact = (raw: Readonly<Record<string, unknown>>, field: string, keys: readonly string[], shape: string) => {
  const extra = Object.keys(raw).filter((key) => !keys.includes(key))
  if (extra.length > 0) fail(field, `${shape}; drop ${listed(extra)}`)
}

const shared = { name: nameOf, tone: choice(tones) }
const place = triple(number(-reach, reach))
const groupPlace: Read<Triple> = (value, where) => {
  try {
    return place(value, where)
  } catch (error) {
    if (error instanceof BlockPropertyError) throw new BlockPropertyError("groups", error.message)
    throw error
  }
}
const listOf =
  <T>(each: Read<T>, least: number, most: number, shape: string): Read<readonly T[]> =>
  (value, where) =>
    Array.isArray(value) && value.length >= least && value.length <= most
      ? value.map((item: unknown, at) => each(item, `${where} ${String(at + 1)}`))
      : fail("parts", `${where} is a list of ${String(least)} to ${String(most)} ${shape}`)
const pairOf: Read<readonly [number, number]> = (value, where) =>
  Array.isArray(value) && value.length === 2
    ? [number(-reach, reach)(value[0], `${where} position`), number(0, reach)(value[1], `${where} radius`)]
    : fail("parts", `${where} is two numbers, [position, radius]`)
const profileOf: Read<readonly (readonly [number, number])[]> = (value, where) => {
  const profile = listOf(pairOf, 2, figureCaps.profile, "[position, radius] pairs")(value, `${where} point`)
  profile.forEach(([position], at) => {
    const before = profile[at - 1]?.[0]
    if (before !== undefined && position < before)
      fail(
        "parts",
        `${where} positions only rise: point ${String(at + 1)} at ${String(position)} comes after ${String(before)}`,
      )
  })
  const solid = profile.some(([s0, r0], at) => {
    const next = profile[at + 1]
    return next !== undefined && next[0] - s0 >= f.smallest && Math.max(r0, next[1]) >= f.smallest
  })
  return solid
    ? profile
    : fail("parts", `${where} has no volume: give two points ${String(f.smallest)} or more apart with a radius above 0`)
}
const routeOf: Read<readonly Triple[]> = (value, where) => {
  const points = listOf(place, 2, figureCaps.route, "[x, y, z] points")(value, `${where} point`)
  points.forEach((point, at) => {
    const before = points[at - 1]
    if (before !== undefined && Math.hypot(...point.map((each, axis) => each - before[axis]!)) < f.smallest)
      fail("parts", `${where} points ${String(at)} and ${String(at + 1)} are the same point; drop one`)
  })
  return points
}
const collarKeys = ["at", "radius", "length"]
const collarOf: Read<Collar> = (value, where) => {
  if (!isRecord(value)) return fail("parts", `${where} is { at: 0 to 1 along the pipe, radius, length }`)
  exact(value, "parts", collarKeys, `${where} takes at, radius and length`)
  return {
    at: number(0, 1)(value.at, `${where} at`),
    radius: size(value.radius, `${where} radius`),
    length: size(value.length, `${where} length`),
  }
}
const fields = {
  box: { ...shared, at: place, size: triple(size), round: number(0, reach), bevel: number(0, reach) },
  cylinder: { ...shared, at: place, radius: size, height: size },
  rod: { ...shared, at: place, axis: choice(["x", "y"]), length: size, radius: size },
  turned: { ...shared, at: place, axis: choice(["x", "y", "z"]), profile: profileOf },
  ball: { ...shared, at: place, radius: size },
  pipe: {
    ...shared,
    points: routeOf,
    radius: size,
    bend: size,
    collars: listOf(collarOf, 0, figureCaps.collars, "collars"),
  },
  ticks: {
    ...shared,
    on: nameOf,
    at: place,
    axis: choice(["x", "y", "round"]),
    length: size,
    every: size,
    radius: size,
    count: number(f.fewestMarks, figureCaps.marks, true),
    major: number(0, figureCaps.marks, true),
    mark: number(-f.markLength, f.markLength),
  },
  knurl: { ...shared, on: nameOf, count: number(f.fewestKnurl, f.mostKnurl, true) },
  ring: { ...shared, on: nameOf, at: place, radius: size },
  dots: {
    ...shared,
    on: nameOf,
    at: place,
    columns: number(1, f.mostGrid, true),
    rows: number(1, f.mostGrid, true),
    gap: size,
  },
  needle: { ...shared, on: nameOf, at: place, length: size, turn: number(0, 1) },
} satisfies Record<(typeof kinds)[number], Record<string, Read<unknown>>>
const optional: Readonly<Record<string, number | readonly never[]>> = {
  round: 0,
  bevel: 0,
  major: 0,
  bend: 0,
  collars: [],
}
const needed = {
  ticks: { x: ["length", "every"], y: ["length", "every"], round: ["radius", "count"] },
} as const

function readPart(raw: unknown, at: number): Part {
  if (!isRecord(raw)) return fail("parts", `part ${String(at + 1)} is an object with a name, a kind and a tone`)
  const label = typeof raw.name === "string" ? `"${raw.name}"` : `part ${String(at + 1)}`
  const kind = kinds.find((each) => each === raw.kind)
  if (kind === undefined)
    return fail("parts", `${label} has kind ${JSON.stringify(raw.kind)}; a figure draws ${listed(kinds)}`)
  const table: Readonly<Record<string, Read<unknown>>> = fields[kind]
  const extra = Object.keys(raw).filter((key) => key !== "kind" && !Object.hasOwn(table, key) && key !== "group")
  if (extra.length > 0)
    return fail(
      "parts",
      `${label} is a ${kind}, which takes ${listed(["kind", ...Object.keys(table), "group"])}; drop ${listed(extra)}`,
    )
  const axis = raw.axis === "round" ? "round" : "x"
  const skip: ReadonlySet<string> =
    kind === "ticks" ? new Set(axis === "round" ? needed.ticks.x : needed.ticks.round) : new Set()
  const read: Record<string, unknown> = { kind }
  for (const [key, reader] of Object.entries(table)) {
    if (skip.has(key)) continue
    if (raw[key] === undefined && Object.hasOwn(optional, key)) read[key] = optional[key]
    else read[key] = reader(raw[key], `${label} ${key}`)
  }
  if (raw.group !== undefined) read.group = nameOf(raw.group, `${label} group`)
  return kind === "pipe" ? pipeOf(read as Pipe & { bend?: number }, raw.bend === undefined, label) : (read as Part)
}

function pipeOf(pipe: Pipe, bendless: boolean, label: string): Pipe {
  const bend = bendless ? pipe.radius * 2 + pipe.radius / 2 : pipe.bend
  if (bend / pipe.radius < f.tightest)
    fail(
      "parts",
      `${label} bend is the radius its centre line turns on, at least ${String(f.tightest)} times the pipe radius of ${String(pipe.radius)}`,
    )
  pipe.collars.forEach(({ radius }, at) => {
    if (radius <= pipe.radius)
      fail("parts", `${label} collar ${String(at + 1)} radius is wider than the pipe's ${String(pipe.radius)}`)
  })
  return { ...pipe, bend }
}

function readCamera(raw: unknown): Camera {
  if (raw === undefined) return { azimuth: f.startAzimuth, elevation: f.startElevation }
  if (!isRecord(raw)) return fail("camera", "camera is { azimuth, elevation } in degrees")
  exact(raw, "camera", ["azimuth", "elevation"], "camera takes azimuth and elevation in degrees")
  const angle = (value: unknown, field: string, low: number, high: number) =>
    typeof value === "number" && Number.isFinite(value) && value >= low && value <= high
      ? value
      : fail("camera", `camera ${field} is a number of degrees from ${String(low)} to ${String(high)}`)
  return {
    azimuth: angle(raw.azimuth, "azimuth", -f.azimuthLimit, f.azimuthLimit),
    elevation: angle(raw.elevation, "elevation", f.lowestElevation, f.highestElevation),
  }
}

function readPose(raw: unknown) {
  if (raw === undefined) return { apart: 0 }
  if (isRecord(raw)) exact(raw, "pose", ["apart"], "pose takes apart, a number from 0 to 1")
  const apart = isRecord(raw) ? raw.apart : undefined
  if (typeof apart !== "number" || !(apart >= 0 && apart <= 1))
    return fail("pose", "pose apart is a number from 0 to 1: 0 assembled, 1 taken apart by each group's apart")
  return { apart }
}

function readGroups(raw: unknown): readonly Group[] {
  if (raw === undefined) return []
  if (!Array.isArray(raw) || raw.length > figureCaps.groups)
    return fail("groups", `groups is a list of up to ${String(figureCaps.groups)} { name, apart: [x, y, z] }`)
  const seen = new Set<string>()
  return raw.map((group: unknown, at) => {
    const label = `group ${String(at + 1)}`
    if (!isRecord(group)) return fail("groups", `${label} is { name, apart: [x, y, z] }`)
    exact(group, "groups", ["name", "apart"], `${label} takes name and apart`)
    const name = named("groups")(group.name, `${label} name`)
    if (seen.has(name)) fail("groups", `two groups are named "${name}"; give each group its own name`)
    seen.add(name)
    const apart = group.apart === undefined ? ([0, 0, 0] as const) : groupPlace(group.apart, `${label} apart`)
    return { name, apart }
  })
}

function linesOf(part: Part): number {
  if (part.kind === "knurl") return part.count
  if (part.kind === "needle") return 1
  if (part.kind !== "ticks") return 0
  if (part.axis === "round") return part.count
  return Math.min(Math.floor(part.length / part.every + f.level) + 1, figureCaps.marks)
}

function settled(parts: readonly Part[], groups: readonly Group[]): readonly Part[] {
  const byName = new Map<string, Part>()
  const groupNames = new Set(groups.map(({ name }) => name))
  for (const part of parts)
    if (part.group !== undefined && bodies.has(part.kind) && !groupNames.has(part.group))
      fail(
        "parts",
        `"${part.name}" is in group "${part.group}", which groups does not name: add { name: "${part.group}" } to groups, or leave group out for a part that stays put`,
      )
  const dots = parts.reduce((sum, part) => sum + (part.kind === "dots" ? part.columns * part.rows : 0), 0)
  if (dots > figureCaps.dots)
    fail("parts", `a figure draws at most ${String(figureCaps.dots)} dots; these dot grids hold ${grouped(dots)}`)
  const lines = parts.reduce((sum, part) => sum + linesOf(part), 0)
  if (lines > figureCaps.lines)
    fail(
      "parts",
      `a figure draws at most ${grouped(figureCaps.lines)} ticks, knurl lines and needles; these details draw ${grouped(lines)}: space the ticks wider or use fewer`,
    )
  for (const part of parts) {
    if (byName.has(part.name)) fail("parts", `two parts are named "${part.name}"; give each part its own name`)
    byName.set(part.name, part)
  }
  const litHost = (part: Part) => ("on" in part && byName.get(part.on)?.tone === "lit" ? part.on : part.name)
  const lit = [...new Set(parts.filter((part) => part.tone === "lit").map(litHost))].map((name) => `"${name}"`)
  const lead = "give exactly one part the tone lit, the part the slide is about"
  if (lit.length === 0) fail("parts", `${lead}; none is lit`)
  if (lit.length === 2) fail("parts", `${lead}; ${lit[0]!} and ${lit[1]!} are both lit`)
  if (lit.length > 2) fail("parts", `${lead}; ${listed(lit).replace(/ or /, " and ")} are all lit`)
  return parts.map((part) => {
    if (!("on" in part)) return part
    const host = byName.get(part.on)
    if (host === undefined || !solids.has(host.kind))
      return fail("parts", `"${part.name}" sits on "${part.on}", but no box, cylinder or rod has that name`)
    if (part.kind === "knurl" && host.kind === "box")
      return fail("parts", `"${part.name}" is a knurl, which sits on a cylinder or a rod; "${host.name}" is a box`)
    if (part.group !== undefined && part.group !== host.group)
      return fail(
        "parts",
        `"${part.name}" moves with "${host.name}": give it ${host.group === undefined ? "no group" : `the group ${host.group}`} or none`,
      )
    return host.group === undefined ? part : { ...part, group: host.group }
  })
}

const nearest = (wanted: string, names: readonly string[]) => {
  const low = wanted.toLowerCase()
  const score = (name: string) =>
    name.toLowerCase().includes(low) || low.includes(name.toLowerCase()) ? 0 : spellingDistance(low, name.toLowerCase())
  return [...names]
    .sort((a, b) => score(a) - score(b) || a.localeCompare(b))
    .slice(0, f.suggestions)
    .map((name) => `"${name}"`)
}

const labelRule = /^[\p{L}\p{N}](?:[\p{L}\p{M}\p{N} .,'()/#&+:;%?!-]*[\p{L}\p{M}\p{N}.)%?!])?$/u

function readHighlight(raw: unknown, parts: readonly Part[], groups: readonly Group[]): string | undefined {
  if (raw === undefined || raw === "") return undefined
  const names = [
    ...parts.filter((part) => bodies.has(part.kind)).map(({ name }) => name),
    ...groups.map(({ name }) => name),
  ]
  if (typeof raw === "string" && names.includes(raw)) return raw
  return fail(
    "highlight",
    `highlight names a part or a group, or is empty; ${JSON.stringify(raw)} is neither: it could be ${listed(nearest(String(raw), names))}`,
  )
}

function readPins(raw: unknown, parts: readonly Part[]): readonly Pin[] {
  if (raw === undefined) return []
  if (!Array.isArray(raw) || raw.length > figureCaps.pins)
    return fail("pins", `pins is a list of up to ${String(figureCaps.pins)} { on: a part's name, label }`)
  const names = parts.filter((part) => bodies.has(part.kind)).map(({ name }) => name)
  return raw.map((pin: unknown, at) => {
    const label = `pin ${String(at + 1)}`
    if (!isRecord(pin)) return fail("pins", `${label} is { on: a part's name, label }`)
    exact(pin, "pins", ["on", "label"], `${label} takes on and label`)
    if (typeof pin.on !== "string" || !names.includes(pin.on))
      return fail(
        "pins",
        `${label} sits on a part by its name; ${JSON.stringify(pin.on)} is not one: it could be ${listed(nearest(String(pin.on), names))}`,
      )
    if (typeof pin.label !== "string" || pin.label.length > f.labelLength || !labelRule.test(pin.label))
      return fail(
        "pins",
        `${label} label is 1 to ${String(f.labelLength)} letters, digits, spaces and . , ' ( ) / # & + : ; % ? ! -`,
      )
    return { on: pin.on, label: pin.label }
  })
}

export function readScene(raw: unknown): Scene {
  const given = isRecord(raw) ? raw : {}
  const { camera, pose, groups, parts, highlight, pins } = given
  if (!Array.isArray(parts) || parts.length === 0)
    return fail("parts", "parts is a list of boxes, cylinders, rods, turned parts, balls and pipes, with their details")
  if (parts.length > figureCaps.parts)
    return fail(
      "parts",
      `a figure holds at most ${String(figureCaps.parts)} parts; this one has ${String(parts.length)}`,
    )
  const bytes = JSON.stringify({ camera, pose, groups, parts, highlight, pins }).length
  if (bytes > figureCaps.bytes)
    return fail(
      "parts",
      `the scene is ${grouped(bytes)} bytes and a figure holds at most ${grouped(figureCaps.bytes)}: use fewer parts, shorter names or rounder numbers`,
    )
  const keys = ["camera", "pose", "groups", "parts", "highlight", "pins"]
  const extra = Object.keys(given).filter((key) => !keys.includes(key))
  if (extra.length > 0) fail("parts", `a scene takes ${listed(keys).replace(/ or /, " and ")}; drop ${listed(extra)}`)
  const read = readGroups(groups)
  const all = settled(parts.map(readPart), read)
  const lit = readHighlight(highlight, all, read)
  return {
    camera: readCamera(camera),
    pose: readPose(pose),
    groups: read,
    parts: all,
    ...(lit === undefined ? {} : { highlight: lit }),
    pins: readPins(pins, all),
  }
}
