export type Vector = readonly [number, number, number]

export type Hints = {
  readonly wide: number
  readonly high: number
  readonly up: Float32Array
  readonly upSure: Float32Array
  readonly rise: Float32Array
  readonly riseSure: Float32Array
}

export type Camera = { readonly tilt: number; readonly roll: number; readonly focal: number }

export const dot = (a: Vector, b: Vector): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: Vector, b: Vector): Vector => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
export const unit = (a: Vector): Vector => {
  const long = Math.hypot(...a) || 1
  return [a[0] / long, a[1] / long, a[2] / long]
}

export const upOf = (tilt: number, roll: number): Vector => [
  Math.sin(roll) * Math.cos(tilt),
  Math.cos(roll) * Math.cos(tilt),
  Math.sin(tilt),
]

const usualLens = 0.82
const looked = 2_600
const gentle = 0.06
const turnCounts = 0.7
const lensHolds = 0.012
const rollHolds = 0.01
const rounds = 30
const nudge = 1e-3
const steepest = 1.5
const starts = [0, 0.35, 0.8]
const misled = 0.35

export function solved(rows: readonly (readonly number[])[], answers: readonly number[]): readonly number[] {
  const size = answers.length
  const table = rows.map((row, at) => [...row, answers[at]!])
  for (let at = 0; at < size; at += 1) {
    let best = at
    for (let row = at; row < size; row += 1) if (Math.abs(table[row]![at]!) > Math.abs(table[best]![at]!)) best = row
    ;[table[at], table[best]] = [table[best]!, table[at]!]
    const head = table[at]![at]! || 1e-12
    for (let row = 0; row < size; row += 1) {
      if (row === at) continue
      const share = table[row]![at]! / head
      for (let column = at; column <= size; column += 1) table[row]![column]! -= share * table[at]![column]!
    }
  }
  return table.map((row, at) => row[size]! / (row[at]! || 1e-12))
}

const softened = (error: number, sure: number): number => error * Math.sqrt(sure / (1 + (error / gentle) ** 2))
const squares = (errors: readonly number[]) => errors.reduce((sum, error) => sum + error * error, 0)

function errorsOf({ wide, high, up, upSure, rise, riseSure }: Hints) {
  const count = wide * high
  const step = Math.max(1, Math.round(Math.sqrt(count / looked)))
  const usual = Math.log(Math.max(wide, high) * usualLens)
  return ([tilt, roll, lens]: readonly number[]): readonly number[] => {
    const focal = Math.exp(lens!)
    const top = upOf(tilt!, roll!)
    const errors: number[] = []
    for (let row = step >> 1; row < high; row += step)
      for (let column = step >> 1; column < wide; column += step) {
        const at = row * wide + column
        const x = (column + 0.5 - wide / 2) / focal
        const y = (high / 2 - row - 0.5) / focal
        const above = Math.asin(Math.min(1, Math.max(-1, dot(unit([x, y, -1]), top))))
        const [upX, upY] = [top[0] + x * top[2], top[1] + y * top[2]]
        const [seenX, seenY] = [up[at]!, -up[count + at]!]
        const turn = Math.atan2(upX * seenY - upY * seenX, upX * seenX + upY * seenY)
        errors.push(
          softened(above - rise[at]!, riseSure[at]!),
          softened(turn * Math.min(1, Math.hypot(seenX, seenY)), upSure[at]!) * turnCounts,
        )
      }
    const weight = Math.sqrt(errors.length / 2)
    errors.push((lens! - usual) * lensHolds * weight, roll! * rollHolds * weight)
    return errors
  }
}

function solvedFrom(tilt: number, hints: Hints) {
  const errorsAt = errorsOf(hints)
  const { wide, high } = hints
  let held: readonly number[] = [tilt, 0, Math.log(Math.max(wide, high) * usualLens)]
  let errors = errorsAt(held)
  let cost = squares(errors)
  let damp = 0.01
  for (let round = 0; round < rounds && damp <= 1e6; round += 1) {
    const slopes = held.map((_, part) => {
      const moved = errorsAt(held.map((value, at) => (at === part ? value + nudge : value)))
      return moved.map((error, at) => (error - errors[at]!) / nudge)
    })
    const product = (one: readonly number[], other: readonly number[]) =>
      one.reduce((sum, value, at) => sum + value * other[at]!, 0)
    const rows = slopes.map((one, row) =>
      slopes.map((other, column) => product(one, other) * (row === column ? 1 + damp : 1)),
    )
    const step = solved(
      rows,
      slopes.map((slope) => -product(slope, errors)),
    )
    const [nextTilt, nextRoll, nextLens] = held.map((value, at) => value + step[at]!)
    const next = [
      Math.min(steepest, Math.max(-steepest, nextTilt!)),
      nextRoll!,
      Math.min(Math.log(wide * 4), Math.max(Math.log(wide * 0.35), nextLens!)),
    ]
    const found = errorsAt(next)
    const after = squares(found)
    if (!(after < cost)) {
      damp *= 8
      continue
    }
    const done = cost - after < 1e-6 * cost
    held = next
    errors = found
    cost = after
    damp *= 0.3
    if (done) break
  }
  return { held, cost }
}

function solvedCamera(hints: Hints): Camera {
  const [best] = starts.map((tilt) => solvedFrom(tilt, hints)).sort((one, other) => one.cost - other.cost)
  const [tilt, roll, lens] = best!.held
  return { tilt: tilt!, roll: roll!, focal: Math.exp(lens!) }
}

export function cameraOf(hints: Hints): Camera {
  const surest = solvedCamera(hints)
  const calm = (sure: Float32Array) => sure.map((value) => value + 0.02)
  const whole = solvedCamera({ ...hints, upSure: calm(hints.upSure), riseSure: calm(hints.riseSure) })
  const apart = Math.max(Math.abs(surest.tilt - whole.tilt), Math.abs(surest.roll - whole.roll))
  return apart > misled ? whole : surest
}
