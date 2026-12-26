import { type Camera, cross, dot, unit, upOf, type Vector } from "./camera.ts"
import type { Kinds } from "./kinds.ts"

export type Space = {
  readonly wide: number
  readonly high: number
  readonly at: Float32Array
  readonly face: Float32Array
  readonly far: Float32Array
  readonly focal: number
  readonly up: Vector
  readonly right: Vector
  readonly ahead: Vector
}

export type Seen = { readonly wide: number; readonly high: number; readonly far: Float32Array }

const oneSurface = 0.25
const level = 0.88
const eyeOverGround = 1.5
const eyeOverTable = 0.45
const lowerPart = 0.45
const enough = 0.02

export function spaceOf({ wide, high, far }: Seen, { tilt, roll, focal }: Camera): Space {
  const up = upOf(tilt, roll)
  const ahead = unit([up[0] * up[2], up[1] * up[2], up[2] * up[2] - 1])
  const right = cross(ahead, up)
  const at = new Float32Array(far.length * 3)
  for (let each = 0; each < far.length; each += 1) {
    const x = (((each % wide) + 0.5 - wide / 2) / focal) * far[each]!
    const y = ((high / 2 - Math.floor(each / wide) - 0.5) / focal) * far[each]!
    const point: Vector = [x, y, -far[each]!]
    at[each * 3] = dot(point, right)
    at[each * 3 + 1] = dot(point, up)
    at[each * 3 + 2] = -dot(point, ahead)
  }
  return { wide, high, at, face: facesOf(at, far, wide, high), far, focal, up, right, ahead }
}

function facesOf(at: Float32Array, far: Float32Array, wide: number, high: number): Float32Array {
  const reach = Math.max(2, Math.round(wide / 130))
  const face = new Float32Array(at.length)
  const between = (own: number, from: number, to: number): Vector => {
    const before = Math.abs(far[from]! / far[own]! - 1)
    const after = Math.abs(far[to]! / far[own]! - 1)
    const first = before > oneSurface && after <= before ? own : from
    const last = after > oneSurface && before < after ? own : to
    return [
      at[last * 3]! - at[first * 3]!,
      at[last * 3 + 1]! - at[first * 3 + 1]!,
      at[last * 3 + 2]! - at[first * 3 + 2]!,
    ]
  }
  for (let row = 0; row < high; row += 1)
    for (let column = 0; column < wide; column += 1) {
      const own = row * wide + column
      const across = between(
        own,
        row * wide + Math.max(0, column - reach),
        row * wide + Math.min(wide - 1, column + reach),
      )
      const upward = between(
        own,
        Math.min(high - 1, row + reach) * wide + column,
        Math.max(0, row - reach) * wide + column,
      )
      face.set(unit(cross(across, upward)), own * 3)
    }
  return face
}

export type Stood = { readonly scale: number; readonly on: "ground" | "table" | null }

export function scaleOf({ wide, high, at, face }: Space, kinds: Kinds): Stood {
  const count = wide * high
  const below = (kind: Float32Array) => {
    const heights: number[] = []
    for (let each = Math.floor(count * lowerPart); each < count; each += 1)
      if (face[each * 3 + 1]! > level && at[each * 3 + 1]! < 0 && kind[each]! > 0.5) heights.push(-at[each * 3 + 1]!)
    return heights.sort((one, other) => one - other)
  }
  const middle = (heights: readonly number[]) => heights[heights.length >> 1]!
  const ground = below(kinds.ground)
  const table = below(kinds.table)
  if (ground.length > count * enough && ground.length > table.length * 0.4)
    return { scale: eyeOverGround / middle(ground), on: "ground" }
  if (table.length > count * enough) return { scale: eyeOverTable / middle(table), on: "table" }
  return { scale: ground.length > 20 ? eyeOverGround / middle(ground) : 1, on: null }
}
