import type { playArrival } from "@/editing/trace-spark"

const edge = 3
const labelRoom = 29
const labelWidth = 100

type Landing = { readonly x: number; readonly y: number; readonly above: boolean }

export function hideAgentCursor(cursor: HTMLDivElement | null) {
  if (cursor === null) return
  cursor.style.visibility = "hidden"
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
  slideWidth: number,
) {
  const style = getComputedStyle(cursor)
  const from = style.visibility === "hidden" ? `translate(${x}px, ${y + (above ? -16 : 16)}px)` : style.transform
  cursor
    .getAnimations()
    .find((animation) => animation.id === "travel")
    ?.cancel()
  cursor.style.transform = `translate(${x}px, ${y}px)`
  cursor.style.removeProperty("visibility")
  cursor.dataset.target = target
  cursor.dataset.vertical = above ? "above" : "below"
  cursor.dataset.side = x + labelWidth > slideWidth && x > labelWidth ? "left" : "right"
  if (cursor.lastElementChild !== null) cursor.lastElementChild.textContent = name
  const travel = cursor.animate([{ transform: from }, { transform: cursor.style.transform }], {
    duration: 220,
    easing: "cubic-bezier(0.22, 1, 0.36, 1)",
  })
  travel.id = "travel"
}
