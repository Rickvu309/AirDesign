import type { Point } from "./camera.js"
import { figureCaps, figureFacts } from "./facts.js"
import { place } from "./scene.js"
import { exact, fail, isRecord } from "./scene-read.js"

type Turn = (x: number, y: number, z: number) => Point
export type Mover = { readonly turn: (rot: Turn) => Turn; readonly place: (at: Point) => Point }
type Posed = { readonly on: string; readonly offset: Point; readonly turn: Point; readonly about?: Point }
type Member = { readonly name: string; readonly group?: unknown; readonly at?: unknown }

const angle = Math.PI / figureFacts.halfTurn
const origin: Point = [0, 0, 0]
const still: Mover = { turn: (rot) => rot, place: (at) => at }
const shape =
  "pose parts is a list of { on: a part or group, offset: [x, y, z], turn: [x, y, z] degrees, about: [x, y, z] }"

export function rotation([rx, ry, rz]: Point): Turn {
  const sx = Math.sin(angle * rx),
    cx = Math.cos(angle * rx),
    sy = Math.sin(angle * ry),
    cy = Math.cos(angle * ry),
    sz = Math.sin(angle * rz),
    cz = Math.cos(angle * rz)
  return (x, y, z) => {
    const v = y * cx - z * sx,
      w = y * sx + z * cx,
      u = x * cy + w * sy
    return [u * cz - v * sz, u * sz + v * cz, w * cy - x * sy]
  }
}

function triple(raw: unknown, where: string, limit: number): Point {
  const fine = (value: unknown) => typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= limit
  if (Array.isArray(raw) && raw.length === figureFacts.triple && raw.every(fine))
    return [raw[0], raw[1], raw[2]] as Point
  return fail("pose", `${where} is three numbers [x, y, z], each from -${String(limit)} to ${String(limit)}`)
}

function readPoses(raw: unknown, names: readonly string[]): readonly Posed[] {
  if (raw === undefined) return []
  if (!Array.isArray(raw) || raw.length > figureCaps.parts) return fail("pose", shape)
  const seen = new Set<string>()
  return raw.map((item: unknown, at) => {
    const label = `pose part ${String(at + 1)}`
    if (!isRecord(item)) return fail("pose", shape)
    exact(item, "pose", ["on", "offset", "turn", "about"], `${label} takes on, offset, turn and about`)
    if (typeof item.on !== "string" || !names.includes(item.on))
      return fail("pose", `${label} on names a part or a group; ${JSON.stringify(item.on)} is neither`)
    if (seen.has(item.on)) return fail("pose", `${label} poses ${item.on} twice; give each part one entry`)
    seen.add(item.on)
    return {
      on: item.on,
      offset: item.offset === undefined ? origin : triple(item.offset, `${label} offset`, figureFacts.reach),
      turn: item.turn === undefined ? origin : triple(item.turn, `${label} turn`, figureFacts.azimuthLimit),
      ...(item.about === undefined ? {} : { about: triple(item.about, `${label} about`, figureFacts.reach) }),
    }
  })
}

const added = (a: Point, b: Point, by = 1): Point => [a[0] + b[0] * by, a[1] + b[1] * by, a[2] + b[2] * by]

export function partMovers(
  raw: unknown,
  parts: readonly Member[],
  names: readonly string[],
  groups: readonly { readonly name: string; readonly apart: Point }[],
  apart: number,
): (index: number) => Mover {
  const poses = readPoses(raw, [...names, ...groups.map(({ name }) => name)])
  if (poses.length === 0) return () => still
  const standing = parts.map((part, index) => {
    const shift = groups.find(({ name }) => name === part.group)?.apart ?? origin
    return added(part.at === undefined ? origin : place(part.at, `${names[index]!} at`), shift, apart)
  })
  const movers = poses.map(({ on, offset, turn, about }) => {
    const members = parts.flatMap((part, index) => (names[index] === on || part.group === on ? [index] : []))
    const centre =
      about ??
      members.map((index) => standing[index]!).reduce<Point>((sum, at) => added(sum, at, 1 / members.length), origin)
    const spin = rotation(turn)
    const mover: Mover = {
      turn: (rot) => (x, y, z) => spin(...rot(x, y, z)),
      place: (at) => added(added(spin(...added(at, centre, -1)), centre), offset),
    }
    return { members: new Set(members), mover }
  })
  return (index) =>
    movers.reduce<Mover>(
      (inner, { members, mover }) =>
        members.has(index)
          ? { turn: (rot) => mover.turn(inner.turn(rot)), place: (at) => mover.place(inner.place(at)) }
          : inner,
      still,
    )
}
