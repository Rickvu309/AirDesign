type Box = [number, number, number, number, number, number]

const span = (box: Box, axis: number, upper: number) => box[axis + upper]! - box[axis]!

const leadOf = (move: readonly number[]) =>
  move.reduce((best, value, axis) => (Math.abs(value) > Math.abs(move[best]!) ? axis : best), 0)

const between = (
  own: Box,
  axis: number,
  upper: number,
  bodies: readonly { box: Box }[],
  held: ReadonlySet<number>,
  island: Int32Array,
) => {
  const mid = (own[axis]! + own[axis + upper]!) / 2
  let low = Infinity
  let high = Infinity
  for (let at = 0; at < bodies.length; at++) {
    if (!held.has(island[at]!)) continue
    const box = bodies[at]!.box
    if (
      [0, 1, 2].some((side) => side !== axis && (box[side + upper]! <= own[side]! || box[side]! >= own[side + upper]!))
    )
      continue
    const after = box[axis]! - mid
    const before = mid - box[axis + upper]!
    if (after >= 0 && after < low) low = after
    if (before >= 0 && before < high) high = before
  }
  const reach = span(own, axis, upper) / 2
  return low < reach && high < reach
}

export function seated(
  which: number,
  names: readonly string[],
  move: readonly number[],
  gap: number,
  ground: number,
  pinned: ReadonlySet<string>,
  boxes: readonly Box[],
  bodies: readonly { box: Box }[],
  held: ReadonlySet<number>,
  island: Int32Array,
  upper: number,
) {
  const own = boxes[which]!
  const lead = leadOf(move)
  if (
    ground === 0 &&
    lead !== 2 &&
    names.every((name) => pinned.has(name)) &&
    gap < Math.min(span(own, 0, upper), span(own, 1, upper), span(own, 2, upper))
  )
    return true
  return [0, 1, 2].some((axis) => axis !== lead && between(own, axis, upper, bodies, held, island))
}
