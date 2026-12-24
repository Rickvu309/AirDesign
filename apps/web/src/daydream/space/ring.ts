import type { Room } from "@/daydream/figures/figure"
import { clamp } from "@/daydream/measure"

export type Clear = { readonly box: Room; readonly headline: Room }
export type Size = { readonly width: number; readonly height: number }

export type Stop = {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly depth: number
  readonly tiltX: number
  readonly tiltY: number
  readonly tiltZ: number
  readonly solid: number
}

export type Ring = { readonly stops: readonly Stop[]; readonly homes: readonly number[] }

const wide = 16 / 9
const seatsByWorth = [0, 1, 3, 6, 7, 2, 4, 5]

const shownShare = ({ x, y, width }: Stop, stage: Size): number => {
  const height = width / wide
  const across = Math.min(stage.width, x + width / 2) - Math.max(0, x - width / 2)
  const down = Math.min(stage.height, y + height / 2) - Math.max(0, y - height / 2)
  return (Math.max(0, across) / width) * (Math.max(0, down) / height)
}

const mirrored = (stop: Stop, stage: Size, tiltZ: number): Stop => ({
  ...stop,
  x: stage.width - stop.x,
  tiltY: -stop.tiltY,
  tiltZ,
})

export function ringFor(stage: Size, { box, headline }: Clear): Ring {
  const middle = stage.width / 2
  const low = box.y + box.height
  const below = stage.height - low
  const front = clamp(Math.min(stage.width * 0.435, (below - 56) * wide), 230, 620)
  const frontY = low + 44 + front / wide / 2
  const apart = front / 2 + 14 + Math.max(0, stage.width - 1040) * 0.07

  const margin = stage.width - box.x - box.width
  const side = clamp(margin * 1.15, 230, 500)
  const sideHeight = side / wide
  const sideX = box.x + box.width + 30 + side * 0.48
  const sideY = Math.min(low + 4 - sideHeight / 2, frontY - front / wide / 2 - 26 - sideHeight / 2)

  const headlineEnd = headline.x + headline.width
  const corner = clamp((stage.width - headlineEnd) * 1.02, 230, 420)
  const above = clamp((headline.y - 6) * 1.45, 190, stage.width * 0.27)
  const cornerX = Math.max(
    headlineEnd + 34 + corner / 2,
    Math.min(stage.width - corner * 0.36, middle + above + 34 + corner * 0.48),
  )
  const cornerY = Math.min(
    Math.max(corner * 0.2, sideY - sideHeight / 2 - 22 - corner * 0.28),
    box.y - 14 - corner * 0.32,
  )
  const aboveY = headline.y - 22 - above * 0.28

  const flat = { depth: 0, tiltX: 0, solid: 1 }
  const right: Stop = { ...flat, x: sideX, y: sideY, width: side, tiltY: -24, tiltZ: 1.4 }
  const rightCorner: Stop = {
    x: cornerX,
    y: cornerY,
    width: corner,
    depth: -140,
    tiltX: -5,
    tiltY: -20,
    tiltZ: -2,
    solid: 0.95,
  }
  const rightAbove: Stop = {
    x: middle + above / 2 + 14,
    y: aboveY,
    width: above,
    depth: -380,
    tiltX: -12,
    tiltY: -6,
    tiltZ: 1.2,
    solid: 0.86,
  }
  const stops: readonly Stop[] = [
    { x: middle - apart, y: frontY, width: front, depth: 30, tiltX: 7, tiltY: 5, tiltZ: -1.4, solid: 1 },
    { x: middle + apart, y: frontY + 4, width: front * 1.03, depth: 80, tiltX: 7, tiltY: -6, tiltZ: 1.6, solid: 1 },
    right,
    rightCorner,
    rightAbove,
    mirrored(rightAbove, stage, -1.6),
    mirrored(rightCorner, stage, 2.2),
    mirrored(right, stage, -1.6),
  ]
  const homes = stops.flatMap((stop, index) => (shownShare(stop, stage) >= (index < 2 ? 0.8 : 0.7) ? [index] : []))
  return { stops, homes: homes.includes(0) ? homes : [] }
}

export function seatsFor(count: number, homes: readonly number[]): readonly number[] {
  return seatsByWorth
    .slice(1)
    .filter((seat) => homes.includes(seat))
    .slice(0, count)
    .sort((left, right) => left - right)
}

const keys = ["x", "y", "width", "depth", "tiltX", "tiltY", "tiltZ", "solid"] as const

export function stopAt(stops: readonly Stop[], place: number): Stop {
  const count = stops.length
  const at = ((place % count) + count) % count
  const index = Math.floor(at)
  const part = at - index
  const before = stops[(index + count - 1) % count]!
  const from = stops[index % count]!
  const to = stops[(index + 1) % count]!
  const after = stops[(index + 2) % count]!
  const between = (key: (typeof keys)[number]): number => {
    const [a, b, c, d] = [before[key], from[key], to[key], after[key]]
    return b + 0.5 * part * (c - a + part * (2 * a - 5 * b + 4 * c - d + part * (3 * (b - c) + d - a)))
  }
  return {
    x: between("x"),
    y: between("y"),
    width: between("width"),
    depth: between("depth"),
    tiltX: between("tiltX"),
    tiltY: between("tiltY"),
    tiltZ: between("tiltZ"),
    solid: between("solid"),
  }
}

export function nearestPlace(stops: readonly Stop[], x: number, y: number): number {
  let best = 0
  let least = Infinity
  for (let place = 0; place < stops.length; place += 0.05) {
    const stop = stopAt(stops, place)
    const far = (stop.x - x) ** 2 + (stop.y - y) ** 2
    if (far < least) {
      least = far
      best = place
    }
  }
  return best
}
