import { Euler, Matrix4, Quaternion, Vector3 } from "three"
import type { Actor } from "../film.js"
import { circle, dice, fract } from "./numbers.js"
import { pointsInWord } from "./word-points.js"

export type Spot = { readonly at: Vector3; readonly turn: Quaternion; size: number }
export const spot = (): Spot => ({ at: new Vector3(), turn: new Quaternion(), size: 1 })

const up = new Vector3(0, 1, 0)
const toward = new Vector3(0, 0, 1)
const euler = new Euler()
const matrix = new Matrix4()
const nose = new Vector3()
const side = new Vector3()
const roof = new Vector3()
const here = new Vector3()
const ahead = new Vector3()
const wing = new Vector3()
const roll = new Quaternion()
const ownNose = new Vector3(1, 0, 0)

export const turned = (into: Quaternion, x: number, y: number, z: number): Quaternion =>
  into.setFromEuler(euler.set(x, y, z, "YXZ"))

function facing(into: Quaternion, heading: Vector3, bank: number) {
  nose.copy(heading).normalize().negate()
  side.crossVectors(nose, up)
  if (side.lengthSq() < 1e-4) side.set(0, 0, 1)
  side.normalize()
  roof.crossVectors(side, nose)
  into.setFromRotationMatrix(matrix.makeBasis(nose, roof, side))
  if (bank !== 0) into.multiply(roll.setFromAxisAngle(ownNose, bank))
}

const ribbon = (u: number, into: Vector3) =>
  into.set((u - 0.35) * 13, Math.sin(u * 3.6 + 0.4) * 2.1 + (u - 0.4) * 1.6, Math.sin(u * 3.1 - 0.5) * 3.4 - 1.6)

export function flock(into: Spot, index: number, count: number, time: number, gap: number): void {
  const lane = index / count
  const along = time * 0.2 - lane * 1.5 + dice(index, 1) * 0.12 + 0.3
  ribbon(along, here)
  ribbon(along + 0.02, ahead).sub(here)
  const wide = (0.7 + 1.1 * Math.sin(lane * Math.PI)) * gap
  const off = Math.sqrt(dice(index, 2)) * wide
  const angle = dice(index, 3) * circle + time * 0.35 * (dice(index, 4) - 0.5)
  wing.crossVectors(ahead, up).normalize()
  into.at
    .copy(here)
    .addScaledVector(wing, Math.cos(angle) * off * 1.4)
    .addScaledVector(up, Math.sin(angle) * off + Math.sin(time * 2.2 + index) * 0.08)
  facing(into.turn, ahead, -Math.cos(along * 3.4) * 0.75 + (dice(index, 5) - 0.5) * 0.5)
  into.size = 0.36 + 0.26 * dice(index, 6)
}

type Cell = { readonly x: number; readonly y: number }
const grids = new Map<string, readonly Cell[]>()

function gridOf(count: number, ratio: number, across: number, down: number): readonly Cell[] {
  const key = [count, ratio.toFixed(2), across, down].join("|")
  const found = grids.get(key)
  if (found !== undefined) return found
  const reach = Math.ceil(Math.sqrt(count)) + 3
  const cells: (Cell & { far: number })[] = []
  for (let row = -reach; row <= reach; row++)
    for (let column = -reach * 2; column <= reach * 2; column++) {
      const x = (column + (row & 1 ? 0.5 : 0)) * across
      const y = row * down
      cells.push({ x, y, far: Math.hypot(x / ratio, y) + (column < 0 ? 1e-4 : 0) })
    }
  const grid = cells.sort((a, b) => a.far - b.far).slice(0, count)
  if (grids.size > 40) grids.clear()
  grids.set(key, grid)
  return grid
}

export type Room = { readonly ratio: number; readonly foot: number; readonly tall: number }
type Clone = Actor["clone"]

export const countOf = ({ how, n, word }: Clone, { ratio, tall }: Room): number => {
  if (how === "one") return 1
  return how === "word" ? pointsInWord(word || "AIR", n, ratio, tall).length : n
}

export function arrange(into: Spot, clone: Clone, index: number, count: number, time: number, room: Room): void {
  const { at, turn } = into
  const { gap } = clone
  into.size = 1
  switch (clone.how) {
    case "one":
      at.set(0, 0, 0)
      turn.identity()
      return
    case "ring": {
      const radius = Math.max(1.7, (count * 1.02) / circle) * gap
      const angle = (index / count) * circle + time * 0.16
      at.set(Math.cos(angle) * radius, Math.sin(angle * 2 + time * 0.3) * 0.12, Math.sin(angle) * radius)
      facing(turn, ahead.set(-Math.sin(angle), 0, Math.cos(angle)), 0.35)
      into.size = 0.62
      return
    }
    case "rows": {
      const { x, y } = gridOf(count, 1.25, 1.12 * gap, 0.78 * gap)[index]!
      into.size = 0.5
      at.set(x, -room.foot * 0.5, y)
      turn.identity()
      return
    }
    case "sun": {
      const place = index + 1.4
      const radius = 0.645 * Math.sqrt(place) * gap
      const angle = index * 2.39996 + time * 0.05
      into.size = 0.24 + 0.21 * Math.sqrt(place / count)
      at.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0)
      turned(turn, 0, 0, angle + Math.PI)
      return
    }
    case "wall": {
      const { x, y } = gridOf(count, Math.max(1, room.ratio), 1.24 * gap, 0.86 * gap)[index]!
      into.size = 0.6
      at.set(x, y, 0)
      turn.identity()
      return
    }
    case "tunnel": {
      const around = 11
      const ring = Math.floor(index / around)
      const angle = ((index % around) / around) * circle + ring * 0.29 + time * 0.1
      const radius = 2.5 * gap
      into.size = 0.72
      at.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 5 - ring * 1.15)
      here.set(Math.cos(angle), Math.sin(angle), 0)
      ahead.crossVectors(here, toward).negate()
      turn.setFromRotationMatrix(matrix.makeBasis(toward, ahead, here.negate()))
      return
    }
    case "word": {
      const point = pointsInWord(clone.word || "AIR", clone.n, room.ratio, room.tall)[index]
      if (point === undefined) {
        into.size = 0
        return
      }
      into.size = point.step * 0.7
      at.set(point.x, point.y, (dice(index, 9) - 0.5) * 0.36 * point.step)
      turned(turn, 0.1 * (dice(index, 7) - 0.5), 0.35 * (dice(index, 8) - 0.5), 0.12 * (dice(index, 6) - 0.5))
      return
    }
    case "swarm":
      flock(into, index, count, time, gap)
      return
    case "rain": {
      const high = 11
      const fallen = fract((time * (0.5 + dice(index, 1) * 0.5) * 1.5) / high + dice(index, 2)) * high
      into.size = 0.34 + 0.3 * dice(index, 3)
      at.set(
        (dice(index, 4) - 0.5) * 13 * Math.max(0.6, room.ratio / 1.78) * gap,
        high / 2 - fallen,
        (dice(index, 5) - 0.7) * 7,
      )
      turned(
        turn,
        time * (dice(index, 6) - 0.5) * 1.2,
        dice(index, 7) * circle + time * 0.4,
        (dice(index, 8) - 0.5) * 2,
      )
      return
    }
  }
}
