import { AiraIcon } from "@/aira-body/aira-icon"
import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { filmCopy } from "@/copy/film-copy"
import { cn } from "@/lib/class-names"
import type { Placed, Point } from "@/editing/slide-geometry"

const size = { width: 164, height: 32 }
const edge = 8
const near = 14
const hands = { mouse: { reach: 24, clear: 28 }, finger: { reach: 36, clear: 40 } } as const
const label = { away: 17, width: 100, height: 22 }

type Bounds = Placed["bounds"]

const drawn = ({ left, top, right, bottom }: Bounds, by: number): Bounds => ({
  left: left * by,
  top: top * by,
  right: right * by,
  bottom: bottom * by,
})
const around = ({ x, y }: Point, wide: number, high: number): Bounds => ({
  left: x - wide / 2,
  top: y - high / 2,
  right: x + wide / 2,
  bottom: y + high / 2,
})
const meets = (one: Bounds, other: Bounds) =>
  one.left < other.right && other.left < one.right && one.top < other.bottom && other.top < one.bottom
const holds = (one: Bounds, other: Bounds) =>
  one.left <= other.left && one.top <= other.top && one.right >= other.right && one.bottom >= other.bottom
const between = (least: number, value: number, most: number) => Math.max(least, Math.min(value, most))

function unionOf(all: readonly Bounds[]): Bounds {
  return {
    left: Math.min(...all.map(({ left }) => left)),
    top: Math.min(...all.map(({ top }) => top)),
    right: Math.max(...all.map(({ right }) => right)),
    bottom: Math.max(...all.map(({ bottom }) => bottom)),
  }
}

function labelOf([, , right, left]: readonly Point[], middle: Point): Bounds {
  const base = { x: (right!.x + left!.x) / 2, y: (right!.y + left!.y) / 2 }
  const [x, y] = [base.x - middle.x, base.y - middle.y]
  const by = label.away / (Math.hypot(x, y) || 1)
  return around({ x: base.x + x * by, y: base.y + y * by }, label.width, label.height)
}

export function askPlace({
  things,
  others,
  scale,
  picture,
  finger,
}: {
  readonly things: readonly Pick<Placed, "bounds" | "corners">[]
  readonly others: readonly Bounds[]
  readonly scale: number
  readonly picture: { readonly width: number; readonly height: number }
  readonly finger: boolean
}): Point | null {
  const [first, ...more] = things
  if (first === undefined) return null
  const whole = drawn(unionOf(things.map(({ bounds }) => bounds)), scale)
  const { left, top, right, bottom } = whole
  const corners =
    more.length === 0
      ? first.corners.map(({ x, y }) => ({ x: x * scale, y: y * scale }))
      : [
          { x: left, y: top },
          { x: right, y: top },
          { x: right, y: bottom },
          { x: left, y: bottom },
        ]
  const { reach, clear } = finger ? hands.finger : hands.mouse
  const [width, height] = [picture.width - edge, picture.height - edge]
  const seen = {
    left: Math.max(left, 0),
    top: Math.max(top, 0),
    right: Math.min(right, picture.width),
    bottom: Math.min(bottom, picture.height),
  }
  if (seen.left >= seen.right || seen.top >= seen.bottom) return null
  const kept = [
    ...corners.map((corner) => around(corner, reach * 2, reach * 2)),
    labelOf(corners, { x: (left + right) / 2, y: (top + bottom) / 2 }),
    ...others.map((each) => drawn(each, scale)).filter((each) => !holds(each, seen)),
  ]
  const x = between(edge, (seen.left + seen.right - size.width) / 2, width - size.width)
  const y = between(edge, (seen.top + seen.bottom - size.height) / 2, height - size.height)
  const above = (gap: number) => ({ x, y: top - gap - size.height })
  const under = (gap: number) => ({ x, y: bottom + gap })
  const beside = (gap: number) => [
    { x: right + gap, y },
    { x: left - gap - size.width, y },
  ]
  const gaps = [near, clear]
  const free = [...gaps.map(above), ...gaps.map(under), ...gaps.flatMap(beside)].find((at) => {
    const box = { left: at.x, top: at.y, right: at.x + size.width, bottom: at.y + size.height }
    return holds({ left: edge, top: edge, right: width, bottom: height }, box) && !kept.some((each) => meets(each, box))
  })
  return free ?? null
}

export function usePressed() {
  const [pressed, setPressed] = useState(false)
  useEffect(() => {
    if (!pressed) return
    const ends = ["pointerup", "pointercancel", "blur"] as const
    const end = () => setPressed(false)
    for (const name of ends) window.addEventListener(name, end)
    return () => {
      for (const name of ends) window.removeEventListener(name, end)
    }
  }, [pressed])
  return [pressed, () => setPressed(true)] as const
}

export function AskHere({
  at,
  away,
  onAsk,
}: {
  readonly at: Point
  readonly away: boolean
  readonly onAsk: () => void
}) {
  return (
    <div
      className={cn("pointer-events-none absolute flex items-center justify-center", away && "invisible")}
      style={{ left: at.x, top: at.y, ...size }}
    >
      <Button
        type="button"
        variant="template-pill"
        size="template-pill"
        data-ask-here
        onPointerDown={(event) => event.stopPropagation()}
        onPointerMove={(event) => event.stopPropagation()}
        onDoubleClick={(event) => event.stopPropagation()}
        onClick={onAsk}
      >
        <AiraIcon size={16} />
        {filmCopy.touch.ask}
      </Button>
    </div>
  )
}
