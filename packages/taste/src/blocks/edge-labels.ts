export type Point = { readonly x: number; readonly y: number }
export type Size = { readonly w: number; readonly h: number }
export type Rect = Point & Size

export const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h

export function crosses(a: Point, b: Point, rect: Rect) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const axis = (at: number, delta: number, low: number, span: number) =>
    delta === 0
      ? at > low && at < low + span
        ? [-Infinity, Infinity]
        : [Infinity, -Infinity]
      : [(low - at) / delta, (low + span - at) / delta].sort((low, high) => low - high)
  const [enterX, exitX] = axis(a.x, dx, rect.x, rect.w)
  const [enterY, exitY] = axis(a.y, dy, rect.y, rect.h)
  return Math.max(0, enterX!, enterY!) < Math.min(1, exitX!, exitY!)
}

export function arrangeLabels(choices: readonly (readonly Rect[])[], attempts: number): readonly Rect[] | undefined {
  const ordered = choices.map((rects, index) => ({ rects, index })).toSorted((a, b) => a.rects.length - b.rects.length)
  const placed = new Map<number, Rect>()
  let remaining = attempts
  const arrange = (at: number): boolean => {
    const slot = ordered[at]
    if (slot === undefined) return true
    for (const rect of slot.rects) {
      if (remaining-- <= 0) return false
      if ([...placed.values()].some((other) => overlaps(rect, other))) continue
      placed.set(slot.index, rect)
      if (arrange(at + 1)) return true
      placed.delete(slot.index)
    }
    return false
  }
  return arrange(0) ? choices.map((_, index) => placed.get(index)!) : undefined
}
