import type { Cell, Link, Wire } from "./stage-wires.js"

type Leg = Record<"start" | "end" | "at" | "left" | "right" | "dy" | "span" | "head" | "berth", number> & {
  readonly side: "left" | "right" | "longer"
}

export function labelOn(clearance: number, { start, end, at, left, right, dy, side, span, head, berth }: Leg) {
  const total = left + dy + right
  if (dy < 1) return ((start + end) / 2 - (at - left)) / total
  const fits = (room: number) => span + 2 * clearance <= room
  const [leftRoom, rightRoom] = [Math.min(at, end) - start, end - Math.max(at, start) - head]
  const prefer = side === "right" || (side === "longer" && rightRoom >= leftRoom)
  const onRight = prefer ? fits(rightRoom) || !fits(leftRoom) : !fits(leftRoom) && fits(rightRoom)
  const [low, high] = [Math.max(at, start), end - head]
  const onward = Math.min(Math.max((low + high) / 2, low + berth + span / 2), high - span / 2)
  const near = Math.min(at, end)
  const leftOf = Math.max(Math.min((start + near) / 2, near - berth - span / 2), start + span / 2)
  return onRight ? (left + dy + onward - at) / total : (leftOf - (at - left)) / total
}

export const fans = (wire: Link, group: readonly Link[]) => ({
  out: group.filter(({ from }) => from === wire.from).length > 1,
  into: group.filter(({ to }) => to === wire.to).length > 1,
})

export function bendAt(wire: Link, group: readonly Link[], room: number, clearance: number) {
  const { out, into } = fans(wire, group)
  return into ? room - 2 * clearance : out ? 2 * clearance : room / 2
}

export function liftedReturns(
  wires: readonly Wire[],
  y: (cell: Cell) => number,
  height: number,
  need: (wire: Wire) => number,
  { top, bottom }: { readonly top: number; readonly bottom: number },
): readonly Wire[] {
  return wires.map((wire) => {
    if (wire.from.frame !== true || wire.from.stage < wire.to.stage) return wire
    const own = y(wire.to) + height * wire.end
    const levels = wires
      .filter((each) => each !== wire)
      .flatMap((each) => [y(each.from) + height * each.start, y(each.to) + height * each.end])
      .sort((a, b) => a - b)
    const room = need(wire)
    if (levels.every((level) => Math.abs(level - own) >= room / 2)) return wire
    const spots = [
      ...levels.slice(1).flatMap((level, at) => (level - levels[at]! >= room ? [(level + levels[at]!) / 2] : [])),
      ...(levels.length === 0 ? [] : [levels[0]! - room / 2, levels.at(-1)! + room / 2]),
    ].filter((spot) => spot - room / 2 >= top && spot + room / 2 <= bottom)
    const spot = spots.sort((a, b) => Math.abs(a - own) - Math.abs(b - own))[0]
    return spot === undefined ? wire : { ...wire, start: (spot - y(wire.from)) / height }
  })
}
