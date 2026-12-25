import { between, clamp, lerp } from "../motion/curves"

type Point = { x: number; y: number }
type End = Point & { wasX: number; wasY: number }
type Room = { readonly width: number; readonly height: number }
type Knob = Point & { readonly radius: number }
export type Rod = { readonly radius: number; readonly arm: number; readonly ends: readonly [End, End] }
export type Hold = { readonly rod: Rod; readonly share: number; to: Point }

export const heapStep = 1 / 120

const gravity = 2600
const fastest = 26
const freeDrag = 0.998
const calmDrag = 0.9
const calmsFrom = 3

export const restsAfter = 5

const floorGrip = 0.09
const floorBounce = 0.1
const touchGrip = 0.012
const holdPull = 0.22
const pushApart = 0.6
const roundsPerStep = 5
const along = [0, 0.5, 1] as const

export function layRod(radius: number, arm: number, { x, y }: Point, turn: number): Rod {
  const across = Math.cos(turn) * arm
  const down = Math.sin(turn) * arm
  const end = (endX: number, endY: number): End => ({ x: endX, y: endY, wasX: endX, wasY: endY })
  return { radius, arm, ends: [end(x - across, y - down), end(x + across, y + down)] }
}

export function pointOn({ ends: [one, other] }: Rod, share: number): Point {
  return { x: one.x + (other.x - one.x) * share, y: one.y + (other.y - one.y) * share }
}

export function nearestShare({ ends: [one, other], arm }: Rod, { x, y }: Point): number {
  return clamp(((x - one.x) * (other.x - one.x) + (y - one.y) * (other.y - one.y)) / (4 * arm * arm))
}

export const turnOf = ({ ends: [one, other] }: Rod) => Math.atan2(other.y - one.y, other.x - one.x)

export function hop({ ends }: Rod, sideways: number): void {
  ends.forEach((end, index) => {
    end.wasY = end.y + 9 + index * 2
    end.wasX = end.x + sideways
  })
}

const weight = ({ radius, arm }: Rod) => radius * (radius + arm)

function push({ ends: [one, other] }: Rod, share: number, x: number, y: number): void {
  const whole = (1 - share) ** 2 + share ** 2
  one.x += (x * (1 - share)) / whole
  one.y += (y * (1 - share)) / whole
  other.x += (x * share) / whole
  other.y += (y * share) / whole
}

function fall({ ends }: Rod, drag: number): void {
  for (const end of ends) {
    const speedX = clamp((end.x - end.wasX) * drag, -fastest, fastest)
    const speedY = clamp((end.y - end.wasY) * drag, -fastest, fastest)
    end.wasX = end.x
    end.wasY = end.y
    end.x += speedX
    end.y += speedY + gravity * heapStep ** 2
  }
}

function keepLength({ ends: [one, other], arm }: Rod): void {
  const x = other.x - one.x
  const y = other.y - one.y
  const length = Math.hypot(x, y) || 1
  const off = (length - arm * 2) / length / 2
  one.x += x * off
  one.y += y * off
  other.x -= x * off
  other.y -= y * off
}

function keepInside({ ends, radius }: Rod, { width, height }: Room): void {
  for (const end of ends) {
    if (end.y > height - radius) {
      end.y = height - radius
      end.wasX += (end.x - end.wasX) * floorGrip
      end.wasY = end.y - (end.y - end.wasY) * floorBounce
    }
    end.x = clamp(end.x, radius, width - radius)
  }
}

function keepOff(rod: Rod, knob: Knob): void {
  for (const share of along) {
    const { x, y } = pointOn(rod, share)
    const awayX = x - knob.x || 0.01
    const awayY = y - knob.y
    const far = Math.hypot(awayX, awayY)
    const deep = rod.radius + knob.radius - far
    if (deep > 0) push(rod, share, (awayX / far) * deep, (awayY / far) * deep)
  }
}

function keepApart(one: Rod, other: Rod): void {
  const reach = one.radius + other.radius
  let closest: { a: number; b: number; x: number; y: number; far: number } | undefined
  for (const a of along) {
    const from = pointOn(one, a)
    for (const b of along) {
      const to = pointOn(other, b)
      const far = Math.hypot(to.x - from.x, to.y - from.y)
      if (far < (closest?.far ?? reach)) closest = { a, b, x: to.x - from.x, y: to.y - from.y, far }
    }
  }
  if (closest === undefined) return
  const far = closest.far || 1
  const deep = (reach - far) * pushApart
  const share = weight(other) / (weight(one) + weight(other))
  const x = (closest.x / far) * deep
  const y = (closest.y / far) * deep
  push(one, closest.a, -x * share, -y * share)
  push(other, closest.b, x * (1 - share), y * (1 - share))
  for (const end of [...one.ends, ...other.ends]) {
    end.wasX += (end.x - end.wasX) * touchGrip
    end.wasY += (end.y - end.wasY) * touchGrip
  }
}

export function settle(rods: readonly Rod[], room: Room, untouched: number, knob?: Knob, hold?: Hold): void {
  const calm = between(untouched, calmsFrom, restsAfter)
  const before = calm > 0 ? rods.flatMap(({ ends }) => ends.map(({ x, y }) => ({ x, y }))) : []
  rods.forEach((rod) => fall(rod, lerp(freeDrag, calmDrag, calm)))
  if (hold !== undefined) {
    const at = pointOn(hold.rod, hold.share)
    push(hold.rod, hold.share, (hold.to.x - at.x) * holdPull, (hold.to.y - at.y) * holdPull)
  }
  for (let round = 0; round < roundsPerStep; round += 1) {
    for (const rod of rods) {
      keepLength(rod)
      keepInside(rod, room)
      if (knob !== undefined && rod !== hold?.rod) keepOff(rod, knob)
    }
    rods.forEach((rod, index) => rods.slice(index + 1).forEach((other) => keepApart(rod, other)))
  }
  const ends = rods.flatMap((rod) => rod.ends)
  before.forEach(({ x, y }, index) => {
    const end = ends[index]
    if (end === undefined) return
    end.x = lerp(end.x, x, calm)
    end.y = lerp(end.y, y, calm)
  })
}
