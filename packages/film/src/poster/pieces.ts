import { Euler, type Matrix4, Quaternion, Vector3 } from "three"
import { circle } from "../pose/numbers.js"
import { along, type Along, awayAt, enter, posterFar, type Room, spaceOf } from "./hang.js"
import { bell, noise, type Random, seeded } from "../pose/noise.js"

const corners = [
  [-0.93, -0.86, 1],
  [0.97, 0.3, 1.25],
  [0.9, -0.95, 1.15],
  [-0.98, 0.72, 1.3],
  [-0.42, -1.02, 0.95],
  [-0.3, 1, 1.35],
  [1.02, -0.4, 1.6],
  [-1.02, -0.2, 1.7],
  [0.3, -1.03, 1.4],
] as const
const mostMissed = 60_000

export type Rest = { readonly at: Vector3; readonly after: number }

type Piece = {
  readonly hangs: Vector3
  readonly flies: Vector3
  readonly turn: Quaternion
  readonly axis: Vector3
  readonly spin: number
  readonly size: number
  readonly along: Along | null
}

export type Pieces = {
  readonly near: number
  readonly all: readonly Piece[]
  readonly pose: (time: number, since: number, put: (place: Matrix4, index: number) => void, into: Matrix4) => void
}

function spread(cell: number) {
  const cells = new Map<string, Vector3[]>()
  const around = [-1, 0, 1]
  const cellOf = ({ x, y, z }: Vector3) =>
    [x, y, z].map((value) => Math.floor(value / cell)) as [number, number, number]
  return {
    free(at: Vector3, gap: number): boolean {
      const [x, y, z] = cellOf(at)
      return around.every((a) =>
        around.every((b) =>
          around.every((c) =>
            (cells.get([x + a, y + b, z + c].join()) ?? []).every((other) => other.distanceTo(at) >= gap),
          ),
        ),
      )
    },
    add(at: Vector3) {
      const key = cellOf(at).join()
      cells.set(key, [...(cells.get(key) ?? []), at])
    },
  }
}

const thrownFrom = (random: Random, hangs: Vector3, size: number, on: Along | null): Piece => ({
  hangs,
  flies: new Vector3(hangs.x * 0.2 + (random() - 0.5) * 2, 1 + random() * 2.4, hangs.z * 0.2 + (random() - 0.5) * 2),
  turn: new Quaternion().setFromEuler(new Euler(random() * circle, random() * circle, random() * circle)),
  axis: new Vector3(random() - 0.5, random() - 0.5, random() - 0.5).normalize(),
  spin: (random() - 0.5) * 5,
  size,
  along: on,
})

export function piecesOf(room: Room, rest: Rest | null): Pieces {
  const { plan, tall, half, stop, home } = room
  const { thin, seed } = plan
  const unit = (plan.piece * tall) / 2
  const random = seeded(seed)
  const space = spaceOf(room)
  const cells = spread(unit * 1.5)
  const sun = room.sun.clone().normalize()
  const all: Piece[] = []
  const add = (hangs: Vector3, size: number, on: Along | null) => {
    cells.add(hangs)
    all.push(thrownFrom(random, hangs, size, on))
  }
  const shades = (at: Vector3) => {
    const toward = at.dot(sun)
    if (toward < 0) return false
    const [x, y, z] = [at.x - sun.x * toward, at.y - sun.y * toward, at.z - sun.z * toward]
    return Math.hypot(x, z) < half + unit * 1.7 && Math.abs(y) < tall * 0.52 + unit * 1.7
  }

  const far = Math.min(46, Math.max(36, unit * 26))
  for (const [x, y, z] of corners) {
    const deep = far * z
    const at = new Vector3(x * deep * 0.3 - home.x, y * deep * 0.169 - home.y, posterFar - deep)
    if (thin || !space.blocks(at, unit)) add(at, unit * (0.95 + 0.25 * random()), null)
  }
  const last = all.length
  add(new Vector3(), unit * (thin ? 1.05 : 1.3), null)
  const near = all.length
  const gap = unit * (thin ? 0.85 : 1.32)
  for (let missed = 0; all.length < near + plan.many && missed < mostMissed;) {
    const loose = random() < 0.2
    const u = loose ? random() * 1.1 : random() ** 0.8
    const wide = (0.08 + 0.17 * Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.07))) * tall
    const clump = 0.75 + 0.6 * noise(u * 9, seed, 2)
    const on = {
      u,
      out: bell(random) * wide * 0.55 * (loose ? 3.4 : 1) + (loose ? 2.5 : 0.8),
      up: bell(random) * wide * clump * (loose ? 3.2 : 1),
    }
    const at = along(room, on, new Vector3())
    const inside = Math.abs(at.x) < half + unit * 0.4 && Math.abs(at.z) < 4.5
    const before = loose && Math.abs(at.x) < half && at.z > 0
    if (
      inside ||
      before ||
      at.z < unit - 11.5 ||
      shades(at) ||
      space.hides(at, unit) ||
      space.blocks(at, unit) ||
      !cells.free(at, gap)
    )
      missed++
    else add(at, unit * (0.82 + 0.34 * random()), on)
  }

  const [at, scale, turn, euler] = [new Vector3(), new Vector3(), new Quaternion(), new Euler()]
  const swirls = plan.arrives === "swirl"

  function fall({ flies, spin }: Piece, since: number) {
    const top = thin ? 30 + 14 * (spin + 2.5) : 210
    const lag = top / 300
    at.addScaledVector(flies, 5 * ((1 - Math.exp(-since * 4)) / 4))
    if (thin) at.x += Math.sin(since * 3.4 + spin * 3) * since * 2
    at.y -= top * (since - lag * (1 - Math.exp(-since / lag)))
  }

  function settle({ at: spot, after }: Rest, since: number, away: number) {
    const share = Math.min(1, since / after)
    const past = since - after
    const swing = thin ? Math.sin(share * 8.6 + 0.6) * (1 - share) ** 0.55 : 0.5 * (1 - share)
    const hop = thin ? 0 : 1.1 * Math.abs(Math.sin(past * 13)) * Math.exp(-7 * past)
    const rock = past > 0 ? 0.3 * Math.exp(-4.5 * past) * Math.sin(past * 13) : 0
    const above = thin ? 8.5 * (1 - share) : 16 * (1 - share * share)
    at.set(
      spot.x + 7 * swing,
      spot.y + above + (past > 0 ? hop : 1.2 * swing * swing) + 30 * away,
      spot.z + 7 * (1 - share) + 30 * away,
    )
    euler.set(0.5 * swing + rock - 0.62, 0.5 + 1.5 * (1 - share), 0.35 + 1.1 * swing + 0.5 * rock)
    turn.setFromEuler(euler)
  }

  return {
    all,
    near,
    pose(time, since, put, into) {
      const away = awayAt(room, time)
      const swirl = swirls ? away : 0
      const spun = 2 * (time - stop) + 2.2 * since
      for (const [index, piece] of all.entries()) {
        const { hangs, spin, size, axis } = piece
        if (index === last) {
          if (rest === null) continue
          settle(rest, since, away)
        } else {
          if (piece.along === null) at.set(hangs.x - 44 * swirl, hangs.y - 18 * swirl, hangs.z)
          else along(room, { ...piece.along, u: piece.along.u - 1.5 * swirl }, at)
          if (!swirls) enter(plan.arrives, half, at, away, (spin + 2.5) / 5)
          if (since > 0) fall(piece, since)
          turn.setFromAxisAngle(axis, spin * spun).multiply(piece.turn)
        }
        put(into.compose(at, turn, scale.setScalar(size)), index)
      }
    },
  }
}
