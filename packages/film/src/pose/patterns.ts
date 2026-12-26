import { Euler, Matrix4, Quaternion, Vector3 } from "three"
import type { Actor } from "../film.js"
import type { Letters } from "../letters/letters.js"
import { circle, dice, fract } from "./numbers.js"
import { pointsInWord } from "./word-points.js"

export type Spot = { readonly at: Vector3; readonly turn: Quaternion; size: number; tall: number }
export const spot = (): Spot => ({ at: new Vector3(), turn: new Quaternion(), size: 1, tall: 1 })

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

const oneLap = 40

function lapOf(index: number, count: number) {
  const fullOf = (lap: number) => (count <= oneLap ? count : 18 + lap * 8)
  let lap = 0
  let place = index
  let left = count
  while (place >= fullOf(lap)) {
    place -= fullOf(lap)
    left -= fullOf(lap++)
  }
  return { lap, place, full: fullOf(lap), held: Math.min(left, fullOf(lap)) }
}

function outward(into: Quaternion, heading: Vector3) {
  roof.copy(heading).normalize()
  side.crossVectors(up, roof)
  if (side.lengthSq() < 1e-4) side.set(1, 0, 0)
  side.normalize()
  into.setFromRotationMatrix(matrix.makeBasis(side, nose.crossVectors(roof, side), roof))
}

const fromMiddle = (index: number) => (index % 2 === 1 ? (index + 1) / 2 : -index / 2)
const highest = 9
const sheetsHigh = 40
const sheetStep = 0.012

export type Room = {
  readonly ratio: number
  readonly foot: number
  readonly tall: number
  readonly high: number
  readonly fit: number
  readonly sheet: boolean
  readonly letters: Letters | null
}
type Clone = Actor["clone"]

export const countOf = ({ how, n, word }: Clone, { ratio, tall, letters }: Room): number => {
  if (how === "one") return 1
  return how === "word" ? pointsInWord(letters, word || "AIR", n, ratio, tall).length : n
}

export function arrange(into: Spot, clone: Clone, index: number, count: number, time: number, room: Room): void {
  const { at, turn } = into
  const { gap } = clone
  into.size = 1
  into.tall = 1
  switch (clone.how) {
    case "one":
      at.set(0, 0, 0)
      turn.identity()
      return
    case "ring": {
      const { lap, place, full, held } = lapOf(index, count)
      const way = lap % 2 === 0 ? 1 : -1
      const radius = Math.max(1.7, (full * 1.02) / circle) * gap
      const angle = (place / held) * circle + (way * time * 0.16) / (1 + lap * 0.12)
      const wavy = Math.sin(angle * 2 + time * 0.3 + lap) * 0.12 * (1 + lap * 0.6)
      at.set(Math.cos(angle) * radius, wavy, Math.sin(angle) * radius)
      if (room.sheet) outward(turn, ahead.set(Math.cos(angle), 0, Math.sin(angle)))
      else facing(turn, ahead.set(-Math.sin(angle) * way, 0, Math.cos(angle) * way), 0.35)
      into.size = 0.62
      return
    }
    case "rows": {
      const { x, y } = gridOf(count, 1.25, 1.12 * gap, 0.78 * gap)[index]!
      into.size = 0.5
      at.set(x, -room.foot * room.fit * 0.5, y)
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
      const point = pointsInWord(room.letters, clone.word || "AIR", clone.n, room.ratio, room.tall)[index]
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
    case "spiral": {
      const finer = Math.max(1, Math.sqrt(count * 0.0117))
      const angle = (index * circle) / (14 * finer) + time * 0.12
      const high = (count * 0.9) / (14 * finer * finer)
      at.set(Math.cos(angle) * 1.9, ((index + 0.5) / count - 0.5) * high, Math.sin(angle) * 1.9).multiplyScalar(gap)
      if (room.sheet) outward(turn, ahead.set(Math.cos(angle), 0, Math.sin(angle)))
      else facing(turn, ahead.set(-Math.sin(angle), 0.12, Math.cos(angle)), 0.2)
      into.size = 0.6 / finer
      return
    }
    case "sphere": {
      const radius = 1.9 * gap
      const high = 1 - (2 * (index + 0.5)) / count
      const angle = index * 2.39996 + time * 0.12
      const flat = Math.sqrt(1 - high * high)
      at.set(Math.cos(angle) * flat, high, Math.sin(angle) * flat)
      outward(turn, at)
      at.multiplyScalar(radius)
      into.size = Math.min(0.75, radius * Math.sqrt((2 * circle) / count) * 0.62)
      return
    }
    case "stack": {
      if (room.sheet) {
        const pile = Math.floor(index / sheetsHigh)
        const { x, y } = gridOf(Math.ceil(count / sheetsHigh), 1.25, 1.5 * gap, 1.3 * gap)[pile]!
        into.size = 0.62
        at.set(x + (dice(index, 26) - 0.5) * 0.12, (index % sheetsHigh) * sheetStep, y + (dice(index, 28) - 0.5) * 0.1)
        turned(turn, -Math.PI / 2, 0, 0).multiply(roll.setFromAxisAngle(toward, (dice(index, 27) - 0.5) * 0.4))
        return
      }
      const { x, y } = gridOf(Math.ceil(count / highest), 1.25, 1.1 * gap, 0.95 * gap)[Math.floor(index / highest)]!
      const level = index % highest
      into.size = 0.62
      at.set(
        x + (dice(index, 26) - 0.5) * 0.05,
        level * room.high * room.fit * 0.62 * 0.98 - room.foot * room.fit * 0.62,
        y,
      )
      turned(turn, 0, (dice(index, 27) - 0.5) * 0.5, 0)
      return
    }
    case "line":
      into.size = 0.62
      at.set(fromMiddle(index) * 0.8 * gap, -room.foot * room.fit * 0.62, 0)
      turn.identity()
      return
    case "table": {
      const { x, y } = gridOf(count, 1.5, 0.86 * gap, 0.72 * gap)[index]!
      into.size = 0.6
      at.set(x + (dice(index, 28) - 0.5) * 0.24, 0.12 + dice(index, 29) * 0.03, y + (dice(index, 30) - 0.5) * 0.2)
      turned(turn, -Math.PI / 2, 0, 0).multiply(roll.setFromAxisAngle(toward, (dice(index, 31) - 0.5) * 1.6))
      return
    }
    case "avalanche": {
      const down = fract(time * (0.13 + dice(index, 32) * 0.07) + dice(index, 33))
      const bounce = Math.abs(Math.sin(down * 17 + index)) * (0.25 + dice(index, 34) * 0.5)
      into.size = (0.3 + 0.32 * dice(index, 35)) * Math.min(1, Math.min(down, 1 - down) * 14)
      at.set(
        (dice(index, 36) - 0.5) * (5 + 6 * down) * gap * Math.max(0.6, room.ratio / 1.78),
        5.4 * (1 - down) ** 1.6 - room.foot * room.fit * into.size + bounce,
        -9 + 13 * down,
      )
      turned(turn, down * 22 + index, dice(index, 37) * circle, (dice(index, 38) - 0.5) * 2)
      return
    }
  }
}
