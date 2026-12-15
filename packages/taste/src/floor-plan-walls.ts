import { accent, data, fine, ink, wood, type Drawing, type Frame } from "./floor-plan-ink.js"
import { PlanError, type Room, type Opening, type Point, type Piece, type Side } from "./floor-plan-input.js"

type Share = { start: number; end: number; depth: number; owner: boolean; other: Wall }
type Wall = {
  at: Frame
  along: (p: Point) => number
  out: (p: Point) => number
  length: number
  angle: number
  index: number
  room: Room
  shares: Share[]
  openings: Opening[]
}

function walls(room: Room): Wall[] {
  return room.outline.map(([x, y], index) => {
    const [u, v] = room.outline[(index + 1) % room.outline.length]!
    const length = room.lengths[index]!,
      a = (u - x) / length,
      b = (v - y) / length
    return {
      room,
      index,
      length,
      angle: Math.atan2(b, a),
      shares: [],
      openings: room.openings.filter((o) => o.wall === index),
      at: (s, t) => [x + a * s - b * t, y + b * s + a * t],
      along: ([i, j]) => (i - x) * a + (j - y) * b,
      out: ([i, j]) => (j - y) * a - (i - x) * b,
    }
  })
}

function share(a: Wall, b: Wall) {
  if (Math.cos(a.angle - b.angle) > -0.98) return
  const depth = a.out(b.at(0, 0))
  if (depth < 0.04 || depth > 0.4) return
  const start = Math.max(0, a.along(b.at(b.length, 0))),
    end = Math.min(a.length, a.along(b.at(0, 0)))
  if (end - start < 0.05) return
  a.shares.push({ start, end, depth, owner: true, other: b })
  b.shares.push({ start: b.along(a.at(end, 0)), end: b.along(a.at(start, 0)), depth, owner: false, other: a })
}

export function partitions(rooms: Room[]) {
  const all = rooms.map(walls)
  all.forEach((row, i) => {
    for (const a of row) for (const later of all.slice(i + 1)) for (const b of later) share(a, b)
  })
  return all
}

export function facade(rows: Wall[][], street: Side | undefined, party: Side[]) {
  const doors: { side: Side; at: Point; text: string; kind: string }[] = []
  const windows: { side: Side; room: string; width: number }[] = []
  for (const wall of rows.flat()) {
    const [nx, ny] = wall.at(0, 1),
      [x, y] = wall.at(0, 0)
    const side = Math.abs(nx - x) > Math.abs(ny - y) ? (nx > x ? "right" : "left") : ny > y ? "bottom" : "top"
    for (const o of wall.openings) {
      if (o.kind === "door") continue
      const field = o.field + ".wall"
      if (wall.shares.some((s) => s.start < o.at + o.width - 0.001 && s.end > o.at + 0.001))
        throw new PlanError(field, "Move the " + o.kind + " to an outside wall, clear of the partition.")
      if (party.includes(side))
        throw new PlanError(field, "Move the " + o.kind + " off the " + side + " party wall. Use an exposed facade.")
      if (o.kind === "window") {
        windows.push({ side, room: wall.room.name, width: o.width })
        continue
      }
      if (street && side !== street)
        throw new PlanError(field, "Move the " + o.kind + " door to the street on the " + street + ".")
      const label = o.kind === "front" ? "Front entry" : "Overhead door " + o.width.toFixed(2) + " m"
      doors.push({ side, at: wall.at(o.at + o.width / 2, wall.room.wall), kind: o.kind, text: o.name ?? label })
    }
  }
  if (street && !doors.some((d) => d.kind === "front"))
    throw new PlanError("doors", "Add a front door on the " + street + " street facade with kind 'front'.")
  if (
    street &&
    !doors.some((d) => d.kind === "garage") &&
    rows.some((row) => row[0]!.room.furniture.some((piece) => piece.kind === "car"))
  )
    throw new PlanError("doors", "Add a garage door on the " + street + " street facade with kind 'garage'.")
  return { doors, windows }
}

const shared = (wall: Wall, x: number) => wall.shares.find((s) => x >= s.start - 0.001 && x <= s.end + 0.001)
const depthAt = (wall: Wall, x: number) => shared(wall, x)?.depth ?? wall.room.wall
export const clamp = (x: number, limit: number) => Math.max(0, Math.min(x, limit))

export function masonry(drawing: Drawing, row: Wall[], extend: (p: Point) => void) {
  for (const wall of row) {
    const { index, shares, length, at } = wall
    const before = row.at(index - 1)!,
      after = row[(index + 1) % row.length]!
    const cuts = wall.openings.map((o) => [o.at, o.at + o.width] as const)
    for (const { other } of shares)
      for (const o of other.openings)
        cuts.push([wall.along(other.at(o.at + o.width, 0)), wall.along(other.at(o.at, 0))])
    const ends = [0, length, ...shares.flatMap((s) => [s.start, s.end]), ...cuts.flat()]
      .map((x) => clamp(x, length))
      .sort((a, b) => a - b)
    for (let i = 1; i < ends.length; i++) {
      let a = ends[i - 1]!,
        b = ends[i]!
      const middle = (a + b) / 2,
        part = shared(wall, middle)
      if (b - a < 0.001 || part?.owner === false || cuts.some(([lo, hi]) => lo < middle && hi > middle)) continue
      if (a === 0 && Math.sin(wall.angle - before.angle) <= 0) a -= depthAt(before, before.length)
      if (b === length && Math.sin(after.angle - wall.angle) <= 0) b += depthAt(after, 0)
      const depth = depthAt(wall, middle)
      const start = at(a, depth),
        end = at(b, depth)
      drawing.paint(data([at(a, 0), at(b, 0), end, start], true), ink)
      if (!part) {
        extend(start)
        extend(end)
      }
    }
  }
}

export function inside(outline: Point[], [x, y]: Point) {
  let odd = false
  outline.forEach(([u, v], i) => {
    const [a, b] = outline.at(i - 1)!
    if (v > y !== b > y && u + ((y - v) * (a - u)) / (b - v) > x) odd = !odd
  })
  return odd
}

export function clearance(piece: Piece, [x, y]: Point) {
  const a = (piece.turn * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a),
    dx = x - piece.at[0],
    dy = y - piece.at[1]
  const u = dx * c + dy * s,
    v = dy * c - dx * s,
    [w, d] = piece.size
  const outer = Math.max(Math.abs(u) - w / 2, Math.abs(v) - d / 2)
  return piece.kind === "stairL" ? Math.max(outer, Math.min(u + w / 2 - 1, v + d / 2 - 1)) : outer
}

function swing(wall: Wall, o: Opening, into: boolean) {
  const end = o.hinge === "end",
    width = o.width
  const [hx, hy] = wall.at(o.at + (end ? width : 0), 0)
  const cang = wall.angle + (end ? Math.PI : 0),
    sweep = ((into === end ? 1 : -1) * Math.PI) / 2
  const pts = Array.from({ length: 9 }, (_, i): Point => {
    const a = cang + (sweep * i) / 8
    return [hx + Math.cos(a) * width, hy + Math.sin(a) * width]
  })
  return { room: wall.room.name, wall: wall.index, hx, hy, cang, sweep, width, pts, into, asked: o.into }
}

export type Swing = ReturnType<typeof swing>

export function joinery(drawing: Drawing, rows: Wall[][], pieces: Piece[]) {
  const swings: Swing[] = []
  for (const wall of rows.flat())
    for (const o of wall.openings) {
      const { width, at, kind } = o
      const mid = at + width / 2,
        depth = depthAt(wall, mid)
      const frame: Frame = (x, y) => wall.at(at + x, y)
      const { rect, path, shape } = drawing.local(frame)
      if (kind === "window") {
        for (const y of [0, depth / 2, depth])
          path(
            [
              [0, y],
              [width, y],
            ],
            ink,
            0.025,
          )
        const panes = Math.max(2, Math.ceil(width / 1.4))
        for (let i = 1; i < panes; i++)
          path(
            [
              [(width * i) / panes, 0],
              [(width * i) / panes, depth],
            ],
            ink,
            0.025,
          )
        continue
      }
      if (kind === "garage") {
        rect(0, depth * 0.25, width, depth * 0.5, wood)
        for (const x of [0, width - 0.08]) rect(x, 0, 0.08, depth, ink)
        path(
          [
            [0, 0],
            [0, -2.1],
            [width, -2.1],
            [width, 0],
          ],
          fine,
          0.018,
          "dash",
        )
        continue
      }
      if (kind === "front") {
        rect(0, 0, width, depth, wood)
        const x = width / 2
        shape(
          [
            [x, depth + 0.05],
            [x - 0.16, depth + 0.33],
            [x + 0.16, depth + 0.33],
          ],
          accent,
          accent,
        )
      }
      function conflicts(leaf: Swing) {
        let score = 0
        for (const [x, y] of leaf.pts.slice(3)) {
          if (leaf.into && !inside(wall.room.outline, [x, y])) score++
          for (const other of swings) if (other.pts.some(([u, v]) => Math.hypot(x - u, y - v) < 0.25)) score++
          for (const piece of pieces) if (piece.kind !== "rug" && clearance(piece, [x, y]) <= 0.05) score++
        }
        return score
      }
      const asked = swing(wall, o, o.into),
        other = swing(wall, o, !o.into)
      const leaf = kind === "front" || conflicts(asked) <= conflicts(other) ? asked : other
      swings.push(leaf)
      drawing.line([leaf.hx, leaf.hy], leaf.pts.at(-1)!, ink, kind === "front" ? 0.06 : 0.036)
      drawing.paint(data(leaf.pts), "none", fine, 0.015)
    }
  return swings
}
