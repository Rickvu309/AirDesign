import type { playArrival } from "@/editing/trace-spark"

const edge = 3
const labelRoom = 29
const labelWidth = 100
const easeOut = "cubic-bezier(0.22, 1, 0.36, 1)"

type Point = { readonly x: number; readonly y: number }
type Landing = Point & { readonly above: boolean }

export function cursorFlight(from: Point, to: Point, height: number) {
  const distance = Math.hypot(to.x - from.x, to.y - from.y)
  const lift = Math.min(32, distance * 0.18)
  const middleY = (from.y + to.y) / 2
  const bend = middleY >= lift ? -lift : Math.min(lift, height - middleY)
  return {
    duration: Math.min(280, 160 + distance * 0.32),
    points: Array.from({ length: 9 }, (_, step) => {
      const t = step / 8
      return {
        x: from.x + (to.x - from.x) * t,
        y: from.y + (to.y - from.y) * t + 2 * bend * t * (1 - t),
      }
    }),
  }
}

const translated = ({ x, y }: Point) => `translate(${x}px, ${y}px)`

export function hideAgentCursor(cursor: HTMLDivElement | null) {
  if (cursor === null || !cursor.hasAttribute("data-target")) return
  cursor.style.transform = getComputedStyle(cursor).transform
  const label = cursor.lastElementChild
  if (label instanceof HTMLElement) label.style.opacity = getComputedStyle(label).opacity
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
  { clientWidth, clientHeight }: { readonly clientWidth: number; readonly clientHeight: number },
) {
  const style = getComputedStyle(cursor)
  const matrix = new DOMMatrix(style.transform === "none" ? undefined : style.transform)
  const from =
    style.visibility === "hidden"
      ? {
          x: Math.min(clientWidth, Math.max(0, x + (x < clientWidth / 2 ? 28 : -28))),
          y: Math.min(clientHeight, Math.max(0, y + (above ? -30 : 30))),
        }
      : { x: matrix.e, y: matrix.f }
  cursor
    .getAnimations()
    .find((animation) => animation.id === "travel")
    ?.cancel()
  cursor.style.transform = translated({ x, y })
  cursor.dataset.target = target
  cursor.dataset.vertical = above ? "above" : "below"
  cursor.dataset.side = x + labelWidth > clientWidth && x > labelWidth ? "left" : "right"
  const label = cursor.lastElementChild
  if (label !== null) label.textContent = name
  const flight = cursorFlight(from, { x, y }, clientHeight)
  const travel = cursor.animate(
    flight.points.map((point) => ({ transform: translated(point) })),
    {
      duration: flight.duration,
      easing: easeOut,
    },
  )
  travel.id = "travel"
  if (label instanceof HTMLElement) {
    label.style.removeProperty("opacity")
    for (const animation of label.getAnimations()) animation.cancel()
    label.animate([{ opacity: 0 }, { opacity: 1 }], {
      delay: flight.duration - 40,
      duration: 125,
      fill: "backwards",
      easing: easeOut,
    })
  }
  const landing = cursor.querySelector("[data-agent-landing]")
  if (landing === null) return
  for (const animation of landing.getAnimations()) animation.cancel()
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
}
