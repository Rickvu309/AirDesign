import type { playArrival } from "@/editing/trace-spark"

const edge = 3
const labelRoom = 29
const labelWidth = 100
const easeOut = "cubic-bezier(0.22, 1, 0.36, 1)"
const flightSegments = 32

type Point = { readonly x: number; readonly y: number }
type Landing = Point & { readonly above: boolean }
type CanvasSize = { readonly clientWidth: number; readonly clientHeight: number }

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export function cursorFlight(from: Point, to: Point, size: CanvasSize, velocity?: Point) {
  const distance = Math.hypot(to.x - from.x, to.y - from.y)
  const duration = Math.min(280, 160 + distance * 0.32)
  const lift = Math.min(32, distance * 0.18)
  const middleY = (from.y + to.y) / 2
  const bend = middleY >= lift ? -lift : Math.min(lift, size.clientHeight - middleY)
  const speed = velocity === undefined ? 0 : Math.hypot(velocity.x, velocity.y)
  const carry = Math.min(velocity === undefined ? 0 : duration / 3, speed === 0 ? 0 : 44 / speed)
  const turn =
    velocity === undefined || carry === 0
      ? undefined
      : {
          x: clamp(from.x + velocity.x * carry, 0, size.clientWidth),
          y: clamp(from.y + velocity.y * carry, 0, size.clientHeight),
        }
  return {
    duration,
    points: Array.from({ length: flightSegments + 1 }, (_, step) => {
      const t = step / flightSegments
      const remaining = 1 - t
      const progress = 1 - remaining ** 3
      if (turn !== undefined) {
        const influence = 3 * remaining ** 2 * t
        return {
          x: from.x + (to.x - from.x) * (progress - influence) + (turn.x - from.x) * influence,
          y: from.y + (to.y - from.y) * (progress - influence) + (turn.y - from.y) * influence,
        }
      }
      return {
        x: from.x + (to.x - from.x) * progress,
        y: from.y + (to.y - from.y) * progress + 2 * bend * progress * (1 - progress),
      }
    }),
  }
}

const translated = ({ x, y }: Point) => `translate(${x}px, ${y}px)`

function directionOf(animation: Animation | undefined): Point | undefined {
  const effect = animation?.effect
  if (!(effect instanceof KeyframeEffect)) return
  const { progress, duration } = effect.getComputedTiming()
  if (typeof progress !== "number" || progress >= 1 || typeof duration !== "number" || duration <= 0) return
  const frames = effect.getKeyframes()
  const index = Math.floor(progress * (frames.length - 1))
  const from = frames[index]?.transform
  const to = frames[index + 1]?.transform
  if (typeof from !== "string" || typeof to !== "string") return
  const first = new DOMMatrix(from)
  const next = new DOMMatrix(to)
  const perMillisecond = (frames.length - 1) / duration
  return { x: (next.e - first.e) * perMillisecond, y: (next.f - first.f) * perMillisecond }
}

export function hideAgentCursor(cursor: HTMLDivElement | null) {
  if (cursor === null || !cursor.hasAttribute("data-target")) return
  cursor.style.transform = getComputedStyle(cursor).transform
  const label = cursor.lastElementChild
  if (label instanceof HTMLElement) label.style.opacity = getComputedStyle(label).opacity
  const tip = cursor.querySelector("svg")
  if (tip !== null) tip.style.rotate = getComputedStyle(tip).rotate
  for (const animation of cursor.getAnimations({ subtree: true }))
    if (!(animation instanceof CSSTransition)) animation.cancel()
  delete cursor.dataset.target
}

const reach = (offset: number) => Math.sqrt(Math.max(0, 1 - offset * offset))

export function cursorLanding(
  { box, round }: Pick<ReturnType<typeof playArrival>, "box" | "round">,
  { clientWidth, clientHeight }: { readonly clientWidth: number; readonly clientHeight: number },
): Landing | undefined {
  const left = Math.max(box.left, 0)
  const right = Math.min(box.left + box.width, clientWidth)
  const top = Math.max(box.top, 0)
  const bottom = Math.min(box.top + box.height, clientHeight)
  if (left >= right || top >= bottom) return

  const rx = box.width / 2
  const ry = box.height / 2
  const cx = box.left + rx
  const cy = box.top + ry
  const middle = (left + right) / 2
  const nearLeft = Math.min(left + edge, middle)
  const columns = round ? [Math.min(Math.max(cx, left), right), nearLeft, Math.max(right - edge, middle)] : [nearLeft]
  let interior: Landing | undefined
  for (const x of columns) {
    const vertical = round ? ry * reach((x - cx) / rx) : ry
    const upper = cy - vertical
    const lower = cy + vertical
    if (lower >= top && lower + labelRoom <= clientHeight) {
      return { x, y: lower, above: false }
    }
    if (upper >= labelRoom && upper <= bottom) {
      return { x, y: upper, above: true }
    }
    if (interior === undefined) {
      if (upper >= top && upper + labelRoom <= clientHeight) interior = { x, y: upper, above: false }
      else if (lower >= labelRoom && lower <= bottom) interior = { x, y: lower, above: true }
    }
  }
  const y = Math.min(Math.max(cy, top), bottom)
  const horizontal = round ? rx * reach((y - cy) / ry) : rx
  const side = [cx - horizontal, cx + horizontal].find((at) => at >= left && at <= right && at < clientWidth)
  if (side !== undefined) return { x: side, y, above: y + labelRoom > clientHeight }
  return interior
}

export function pointAgentCursor(
  cursor: HTMLDivElement,
  target: string,
  name: string,
  { x, y, above }: Landing,
  size: CanvasSize,
  stroke?: ReturnType<ReturnType<typeof playArrival>["strokeFrom"]>,
) {
  const { clientWidth, clientHeight } = size
  const style = getComputedStyle(cursor)
  const matrix = new DOMMatrix(style.transform === "none" ? undefined : style.transform)
  const from =
    style.visibility === "hidden"
      ? {
          x: Math.min(clientWidth, Math.max(0, x + (x < clientWidth / 2 ? 28 : -28))),
          y: Math.min(clientHeight, Math.max(0, y + (above ? -30 : 30))),
        }
      : { x: matrix.e, y: matrix.f }
  const movement = cursor.getAnimations().filter((animation) => animation.id === "travel" || animation.id === "draw")
  const velocity = movement.map(directionOf).find((direction) => direction !== undefined)
  for (const animation of movement) animation.cancel()
  const contact = stroke?.points[0] ?? { x, y }
  const finish = stroke?.points.at(-1) ?? contact
  cursor.style.transform = translated(finish)
  cursor.dataset.target = target
  cursor.dataset.vertical = above ? "above" : "below"
  cursor.dataset.side = finish.x + labelWidth > clientWidth && finish.x > labelWidth ? "left" : "right"
  const label = cursor.lastElementChild
  if (label !== null) label.textContent = name
  const flight = cursorFlight(from, contact, size, velocity)
  const travel = cursor.animate(
    flight.points.map((point) => ({ transform: translated(point) })),
    {
      duration: flight.duration,
    },
  )
  travel.id = "travel"
  if (stroke !== undefined) {
    const drawing = cursor.animate(
      stroke.points.map((point) => ({ transform: translated(point) })),
      {
        delay: flight.duration,
        duration: stroke.duration,
        easing: easeOut,
      },
    )
    drawing.id = "draw"
  }
  const tip = cursor.querySelector("svg")
  if (tip !== null) {
    const rotation = Number.parseFloat(getComputedStyle(tip).rotate) || 0
    const bank = clamp((x - from.x) / 4, -12, 12)
    for (const animation of tip.getAnimations()) animation.cancel()
    tip.style.removeProperty("rotate")
    tip.animate([{ rotate: `${rotation}deg` }, { rotate: `${bank}deg`, offset: 0.22 }, { rotate: "0deg" }], {
      duration: flight.duration,
      easing: easeOut,
    })
  }
  if (label instanceof HTMLElement) {
    label.style.removeProperty("opacity")
    for (const animation of label.getAnimations()) animation.cancel()
    label.animate([{ opacity: 0 }, { opacity: 1 }], {
      delay: flight.duration + (stroke?.duration ?? 0) - 40,
      duration: 125,
      fill: "backwards",
      easing: easeOut,
    })
  }
  const landing = cursor.querySelector("[data-agent-landing]")
  if (landing === null) return flight.duration
  for (const animation of landing.getAnimations()) animation.cancel()
  if (stroke !== undefined) return flight.duration
  landing.animate(
    [
      { opacity: 0.55, scale: 0.65 },
      { opacity: 0, scale: 1.45 },
    ],
    {
      delay: flight.duration,
      duration: 180,
      easing: easeOut,
    },
  )
  return flight.duration
}
