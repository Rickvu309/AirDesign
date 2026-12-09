import { figureCaps, figureFacts as f } from "./facts.js"
import { BlockPropertyError } from "../../tree/index.js"
import type { Camera } from "./camera.js"

export type Tone = "base" | "structure" | "subject" | "lit"
export type Triple = readonly [number, number, number]

type Named = { readonly name: string; readonly tone: Tone; readonly group: string }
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
export type Part = SolidPart | Detail
export type Group = { readonly name: string; readonly apart: Triple }
export type Scene = {
  readonly camera: Camera
  readonly pose: { readonly apart: number }
  readonly groups: readonly Group[]
  readonly parts: readonly Part[]
}

const { reach } = f
const kinds = ["box", "cylinder", "rod", "ticks", "knurl", "ring", "dots", "needle"] as const
const tones = ["base", "structure", "subject", "lit"] as const
const solids: ReadonlySet<string> = new Set(["box", "cylinder", "rod"])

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
const nameOf: Read<string> = (value, where) =>
  typeof value === "string" && value.trim() !== "" && value.length <= f.nameLength && !/[\u0000-\u001f]/.test(value)
    ? value.trim()
    : fail("parts", `${where} is a name of 1 to 40 characters`)

const shared = { name: nameOf, tone: choice(tones) }
const place = triple(number(-reach, reach))
const fields = {
  box: { ...shared, group: nameOf, at: place, size: triple(size), round: number(0, reach), bevel: number(0, reach) },
  cylinder: { ...shared, group: nameOf, at: place, radius: size, height: size },
  rod: { ...shared, group: nameOf, at: place, axis: choice(["x", "y"]), length: size, radius: size },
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
const optional: Readonly<Record<string, number>> = { round: 0, bevel: 0, major: 0 }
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
      `${label} is a ${kind}, which takes ${listed(["kind", ...Object.keys(table)])}; drop ${listed(extra)}`,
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
  if (!solids.has(kind) && raw.group !== undefined) read.group = nameOf(raw.group, `${label} group`)
  return read as Part
}

function readCamera(raw: unknown): Camera {
  if (raw === undefined) return { azimuth: f.startAzimuth, elevation: f.startElevation }
  if (!isRecord(raw)) return fail("camera", "camera is { azimuth, elevation } in degrees")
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
  const apart = isRecord(raw) ? raw.apart : undefined
  if (typeof apart !== "number" || !(apart >= 0 && apart <= 1))
    return fail("pose", "pose apart is a number from 0 to 1: 0 assembled, 1 taken apart by each group's apart")
  return { apart }
}

function readGroups(raw: unknown): readonly Group[] {
  if (raw === undefined) return []
  if (!Array.isArray(raw) || raw.length > figureCaps.groups)
    return fail("groups", `groups is a list of up to ${String(figureCaps.groups)} { name, apart: [x, y, z] }`)
  return raw.map((group: unknown, at) =>
    isRecord(group)
      ? {
          name: nameOf(group.name, `group ${String(at + 1)} name`),
          apart: place(group.apart, `group ${String(at + 1)} apart`),
        }
      : fail("groups", `group ${String(at + 1)} is { name, apart: [x, y, z] }`),
  )
}

function settled(parts: readonly Part[]): readonly Part[] {
  const byName = new Map<string, Part>()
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
    if ((part.group as string | undefined) !== undefined && part.group !== host.group)
      return fail("parts", `"${part.name}" moves with "${host.name}": give it the group ${host.group} or none`)
    return { ...part, group: host.group }
  })
}

export function readScene(raw: unknown): Scene {
  const given = isRecord(raw) ? raw : {}
  const { camera, pose, groups, parts } = given
  if (!Array.isArray(parts) || parts.length === 0)
    return fail("parts", "parts is a list of boxes, cylinders and rods, with their details")
  if (parts.length > figureCaps.parts)
    return fail(
      "parts",
      `a figure holds at most ${String(figureCaps.parts)} parts; this one has ${String(parts.length)}`,
    )
  const bytes = JSON.stringify({ camera, pose, groups, parts }).length
  if (bytes > figureCaps.bytes)
    return fail(
      "parts",
      `the scene is ${grouped(bytes)} bytes and a figure holds at most ${grouped(figureCaps.bytes)}: use fewer parts, shorter names or rounder numbers`,
    )
  return {
    camera: readCamera(camera),
    pose: readPose(pose),
    groups: readGroups(groups),
    parts: settled(parts.map(readPart)),
  }
}
