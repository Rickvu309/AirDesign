import design from "./furniture.json" with { type: "json" }
import type { Point } from "./camera.js"
import type { Build } from "./furniture-kit.js"
import { exact, fail, isRecord } from "./scene-read.js"
import { figureFacts as f } from "./facts.js"
import { counts } from "../../tree/index.js"

type Pair = readonly [number, number]
type Hole = {
  readonly kind: "door" | "window"
  readonly wall: number
  readonly at: number
  readonly width: number
  readonly base: number
  readonly head: number
  readonly hinge: "start" | "end"
  readonly into: boolean
}
type Room = { readonly name: string; readonly outline: readonly Pair[]; readonly holes: readonly Hole[] }
type Edge = {
  readonly room: number
  readonly index: number
  readonly a: Pair
  readonly u: Pair
  readonly n: Pair
  readonly len: number
  readonly shares: { lo: number; hi: number; half: number }[]
  readonly cuts: { lo: number; hi: number; hole: Hole; own: boolean }[]
}

const c = counts(design.rooms)
const degrees = (radians: number) => (radians * f.halfTurn) / Math.PI
const radians = (turn: number) => (turn * Math.PI) / f.halfTurn
const where = (room: number, more = "") => "rooms[" + String(room) + "]" + more
const refuse = (note: string) => fail("parts", "a rooms shape needs " + note)
const finite = (value: unknown, low: number, high: number) =>
  typeof value === "number" && Number.isFinite(value) && value >= low && value <= high

function readHole(raw: unknown, kind: Hole["kind"], room: number, at: number, outline: readonly Pair[], H: number) {
  const name = where(room, "." + kind + "s[" + String(at) + "]")
  if (!isRecord(raw)) return refuse(name + " as { wall, at, width }")
  const window = kind === "window"
  exact(
    raw,
    "parts",
    window ? ["wall", "at", "width", "sill", "height"] : ["wall", "at", "width", "height", "hinge", "into", "name"],
    name +
      (window ? " takes wall, at, width, sill and height" : " takes wall, at, width, height, hinge, into and name"),
  )
  const { wall } = raw
  if (typeof wall !== "number" || !Number.isInteger(wall) || wall < 0 || wall >= outline.length)
    return refuse(
      name +
        ".wall as the outline side it sits on, from 0 to " +
        String(outline.length - 1) +
        "; side 0 runs from point 0 to point 1",
    )
  const [a, b] = [outline[wall]!, outline[(wall + 1) % outline.length]!]
  const len = Math.hypot(b[0] - a[0], b[1] - a[1])
  if (!finite(raw.width, c.least, len))
    return refuse(name + ".width in centimetres, at most the side's " + String(Math.round(len)))
  const width = raw.width as number
  if (!finite(raw.at, 0, len - width))
    return refuse(
      name +
        ".at as the distance from the side's start point to the opening, from 0 to " +
        String(Math.floor(len - width)),
    )
  const foot = window ? (raw.sill ?? c.sill) : 0
  if (!finite(foot, 0, H - c.least)) return refuse(name + ".sill in centimetres above the floor, below the room height")
  const tall = raw.height ?? (window ? c.glazing : c.doorway)
  if (!finite(tall, c.least, H - (foot as number)))
    return refuse(
      name +
        ".height in centimetres, at most " +
        String(Math.floor(H - (foot as number))) +
        " to fit under the ceiling",
    )
  if (raw.hinge !== undefined && raw.hinge !== "start" && raw.hinge !== "end")
    return refuse(name + '.hinge as "start" or "end"')
  if (raw.into !== undefined && typeof raw.into !== "boolean") return refuse(name + ".into as true or false")
  return {
    kind,
    wall,
    at: raw.at as number,
    width,
    base: foot as number,
    head: (foot as number) + (tall as number),
    hinge: raw.hinge === "end" ? "end" : "start",
    into: raw.into !== false,
  } satisfies Hole
}

function readRoom(raw: unknown, room: number, H: number): Room {
  if (!isRecord(raw)) return refuse(where(room) + " as { name, outline, doors, windows }")
  exact(raw, "parts", ["name", "outline", "doors", "windows"], where(room) + " takes name, outline, doors and windows")
  const { outline } = raw
  if (
    !Array.isArray(outline) ||
    outline.length < f.triple ||
    outline.length > c.corners ||
    !outline.every((p) => Array.isArray(p) && p.length === 2 && p.every((n) => finite(n, -c.reach, c.reach)))
  )
    return refuse(
      where(room, ".outline") +
        " as 3 to " +
        String(c.corners) +
        " [x, y] corners in centimetres on the inside face of the walls",
    )
  const corners = outline as Pair[]
  if (Math.abs(area(corners)) < 1)
    return refuse(where(room, ".outline") + " to enclose a floor; its corners lie on one line")
  const listed = (key: "doors" | "windows") => {
    const value = raw[key] ?? []
    if (!Array.isArray(value)) return refuse(where(room, "." + key) + " as a list")
    return value.map((each, at) => readHole(each, key === "doors" ? "door" : "window", room, at, corners, H))
  }
  const name = raw.name ?? "Room " + String(room + 1)
  if (typeof name !== "string" || !name.trim()) return refuse(where(room, ".name") + " as words")
  return { name, outline: corners, holes: [...listed("doors"), ...listed("windows")] }
}

const area = (outline: readonly Pair[]) =>
  outline.reduce((sum, [x, y], i) => {
    const [p, q] = outline[(i + 1) % outline.length]!
    return sum + x * q - p * y
  }, 0) / 2

function edgesOf(room: Room, at: number): Edge[] {
  const turn = Math.sign(area(room.outline))
  return room.outline.map((a, index) => {
    const b = room.outline[(index + 1) % room.outline.length]!
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const u: Pair = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
    return { room: at, index, a, u, n: [turn * u[1], -turn * u[0]], len, shares: [], cuts: [] }
  })
}

const along = (edge: Edge, [x, y]: Pair) => (x - edge.a[0]) * edge.u[0] + (y - edge.a[1]) * edge.u[1]
const out = (edge: Edge, [x, y]: Pair) => (x - edge.a[0]) * edge.n[0] + (y - edge.a[1]) * edge.n[1]
const point = (edge: Edge, s: number, off = 0): Pair => [
  edge.a[0] + edge.u[0] * s + edge.n[0] * off,
  edge.a[1] + edge.u[1] * s + edge.n[1] * off,
]

function share(edge: Edge, other: Edge) {
  if (edge.u[0] * other.u[0] + edge.u[1] * other.u[1] > -c.parallel) return
  const gap = out(edge, other.a)
  if (gap < c.least || gap > c.share) return
  const ends = [along(edge, other.a), along(edge, point(other, other.len))]
  const lo = Math.max(0, Math.min(...ends)),
    hi = Math.min(edge.len, Math.max(...ends))
  if (hi - lo > c.least) edge.shares.push({ lo, hi, half: gap / 2 })
}

function cut(edge: Edge, owner: Edge, hole: Hole) {
  const own = edge === owner
  if (!own) {
    if (Math.abs(edge.u[0] * owner.u[0] + edge.u[1] * owner.u[1]) < c.parallel) return
    const gap = out(edge, point(owner, hole.at))
    if (gap < c.least || gap > c.share) return
  }
  const ends = [along(edge, point(owner, hole.at)), along(edge, point(owner, hole.at + hole.width))]
  const lo = Math.max(0, Math.min(...ends)),
    hi = Math.min(edge.len, Math.max(...ends))
  if (hi - lo > c.least) edge.cuts.push({ lo, hi, hole, own })
}

export const rooms: Build = ({ raw, size, add, box, allow }) => {
  const H = size("height", c.storey, c.lowest, c.highest)
  const T = size("wall", c.wall, c.thinnest, c.thickest)
  const floor = size("slab", c.slab, c.least, c.deepest)
  const low = raw("cut")
  if (low !== undefined && !finite(low, 0, H))
    refuse("cut as the height in centimetres of the walls cut for a dollhouse, from 0 to the room height")
  const toward = raw("toward")
  if (toward !== undefined && !finite(toward, -f.azimuthLimit, f.azimuthLimit))
    refuse("toward as the camera azimuth, so only the walls facing the camera are cut")
  const list = raw("rooms")
  if (!Array.isArray(list) || list.length < 1 || list.length > c.most)
    refuse("rooms as a list of 1 to " + String(c.most) + " rooms, each { name, outline, doors, windows }")
  const all = (list as unknown[]).map((each, at) => readRoom(each, at, H))
  const names = all.map((room) => room.name)
  const show = raw("show") ?? names
  if (!Array.isArray(show) || show.length < 1 || !show.every((name) => names.includes(name as string)))
    refuse("show as a list of room names from " + names.map((name) => '"' + name + '"').join(", "))
  allow("cut", "floor", "skirting", "frames", "glass", "doors")
  const edges = all.map(edgesOf)
  const shown = edges.filter((_, at) => (show as string[]).includes(names[at]!)).flat()
  for (const edge of shown) for (const other of shown) if (other.room !== edge.room) share(edge, other)
  all.forEach((room, at) => {
    for (const hole of room.holes) for (const edge of shown) cut(edge, edges[at]![hole.wall]!, hole)
  })
  const view: Pair | undefined =
    toward === undefined ? undefined : [Math.cos(radians(toward as number)), Math.sin(radians(toward as number))]
  for (const room of all.filter((each) => (show as string[]).includes(each.name)))
    add("floor", { kind: "extrude", outline: room.outline, height: floor, bevel: 0 }, [0, 0, -floor])
  for (const edge of shown) build(edge, edges[edge.room]!, { H, T, low: low as number | undefined, view, box })
}

type Draw = {
  readonly H: number
  readonly T: number
  readonly low: number | undefined
  readonly view: Pair | undefined
  readonly box: (role: string, at: Point, size: Point, bevel?: number, rotate?: Point) => void
}

function build(edge: Edge, ring: readonly Edge[], { H, T, low, view, box }: Draw) {
  const count = ring.length
  const thick = (e: Edge, s: number) => e.shares.find((each) => s >= each.lo - 1 && s <= each.hi + 1)?.half ?? T
  const prev = ring[(edge.index + count - 1) % count]!,
    next = ring[(edge.index + 1) % count]!
  const convex = (a: Edge, b: Edge) => a.u[0] * b.n[0] + a.u[1] * b.n[1] > 0
  const start = convex(prev, edge) ? -thick(prev, prev.len) : 0,
    end = edge.len + (convex(edge, next) ? thick(next, 0) : 0)
  const dot = view ? edge.n[0] * view[0] + edge.n[1] * view[1] : 1
  const lowered = low !== undefined && (edge.shares.length > 0 ? Math.abs(dot) : dot) > c.facing
  const top = lowered ? (low as number) : H
  const role = lowered ? "cut" : ""
  const stops = new Set([start, end])
  for (const each of edge.shares) stops.add(each.lo).add(each.hi)
  for (const each of edge.cuts) stops.add(each.lo).add(each.hi)
  const marks = [...stops].filter((s) => s >= start && s <= end).sort((p, q) => p - q)
  const turn: Point = [0, 0, degrees(Math.atan2(edge.u[1], edge.u[0]))]
  const slab = (role: string, s0: number, s1: number, z0: number, z1: number, off: number, deep: number) => {
    if (s1 - s0 < c.least || z1 - z0 < c.least || deep < c.least / 2) return
    const [x, y] = point(edge, (s0 + s1) / 2, off)
    box(role, [x, y, (z0 + z1) / 2], [s1 - s0, deep, z1 - z0], 0, turn)
  }
  for (let k = 0; k + 1 < marks.length; k++) {
    const [s0, s1] = [marks[k]!, marks[k + 1]!]
    const mid = (s0 + s1) / 2
    const t = thick(edge, Math.min(Math.max(mid, 0), edge.len))
    const hole = edge.cuts.find((each) => mid > each.lo && mid < each.hi)?.hole
    if (!hole) slab(role, s0, s1, 0, top, t / 2, t)
    else {
      slab(role, s0, s1, 0, Math.min(hole.base, top), t / 2, t)
      if (hole.head < top) slab(role, s0, s1, hole.head, top, t / 2, t)
    }
    if (!hole || hole.base > 0)
      slab("skirting", Math.max(s0, 0), Math.min(s1, edge.len), 0, Math.min(c.skirting, top), -c.trim / 2, c.trim)
  }
  for (const { lo, hi, hole, own } of edge.cuts) {
    const t = thick(edge, (lo + hi) / 2)
    if (!own || lowered) continue
    if (hole.kind === "window") {
      const f = c.frame
      const span = (deep: number) => t + deep
      slab("frames", lo - f, lo, hole.base - f, hole.head + f, t / 2, span(2))
      slab("frames", hi, hi + f, hole.base - f, hole.head + f, t / 2, span(2))
      slab("frames", lo, hi, hole.base - f, hole.base, t / 2, span(2))
      slab("frames", lo, hi, hole.head, hole.head + f, t / 2, span(2))
      if (hi - lo > c.split)
        slab(
          "frames",
          (lo + hi) / 2 - c.mullion / 2,
          (lo + hi) / 2 + c.mullion / 2,
          hole.base,
          hole.head,
          t / 2,
          c.mullion,
        )
      slab("glass", lo, hi, hole.base, hole.head, t / 2, c.glass)
    } else {
      const swing = radians(c.swing) * (hole.into ? -1 : 1)
      const hand = hole.hinge === "start" ? 1 : -1
      const pivot = hand > 0 ? lo : hi
      const leaf = hi - lo - c.frame
      const dir: Pair = [Math.cos(swing) * hand, Math.sin(swing)]
      const [x, y] = point(edge, pivot + (dir[0] * leaf) / 2, (dir[1] * leaf) / 2 + (hole.into ? 0 : t))
      const angle = Math.atan2(edge.u[1] * dir[0] + edge.n[1] * dir[1], edge.u[0] * dir[0] + edge.n[0] * dir[1])
      box("doors", [x, y, hole.head / 2], [leaf, c.mullion, hole.head - 2], 0, [0, 0, degrees(angle)])
    }
  }
}
