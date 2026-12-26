import { Matrix4, Vector3 } from "three"
import { clamp, radians } from "../pose/numbers.js"
import type { Cast } from "./set.js"

export type Side = { readonly cast: Cast; readonly turn: number; readonly place: Matrix4 }

const round = (degrees: number) => ((degrees % 360) + 360) % 360
const high = ({ box: { min, max } }: Cast) => max.y - min.y

export function sidesAround(front: Cast, others: readonly { readonly cast: Cast; readonly turn: number }[]): Side[] {
  const middle = front.box.getCenter(new Vector3())
  return [{ cast: front, turn: 0 }, ...others]
    .map(({ cast, turn }) => {
      const size = high(front) / high(cast)
      const place = new Matrix4()
        .makeTranslation(0, middle.y, 0)
        .multiply(new Matrix4().makeRotationY(round(turn) * radians))
        .multiply(new Matrix4().makeScale(size, size, size))
        .multiply(new Matrix4().makeTranslation(cast.box.getCenter(new Vector3()).negate()))
      return { cast, turn: round(turn), place }
    })
    .sort((one, other) => one.turn - other.turn)
}

const drifts = 0.35

export function passing(share: number, reach: number): number {
  const drift = Math.min(1, reach / drifts)
  const t = clamp((share - drifts) / (1 - 2 * drifts))
  return drift * share + (1 - drift) * t * t * t * (t * (t * 6 - 15) + 10)
}

export type Seen = { readonly side: number; readonly turned: number }

export function sideSeen(sides: readonly Side[], from: number): Seen {
  const seen = round(from)
  const next = sides.findIndex(({ turn }) => turn > seen)
  const after = Math.max(0, next)
  const before = (after + sides.length - 1) % sides.length
  const [near, far] = [sides[before]!, sides[after]!]
  const gap = round(far.turn - near.turn) || 360
  const share = round(seen - near.turn) / gap
  const reach = Math.min(near.cast.reach ?? 0, far.cast.reach ?? 0) / gap
  return { side: share < 0.5 ? before : after, turned: gap * (share - passing(share, reach)) }
}
