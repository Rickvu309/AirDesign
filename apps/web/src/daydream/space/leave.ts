import { clamp } from "@/daydream/measure"
import { layerOf, poseTransform, type Pose } from "@/daydream/space/pose"
import type { Size } from "@/daydream/space/ring"

type Leaver = { readonly element: HTMLElement; readonly pose: Pose }

const leaveMs = 700
const samples = 28

const settle = (part: number): number => 1 - (1 - clamp(part, 0, 1)) ** 3.4
const swing = (part: number): number => {
  const at = clamp(part, 0, 1)
  return at < 0.5 ? 4 * at ** 3 : 1 - (-2 * at + 2) ** 3 / 2
}
const mix = (from: number, to: number, part: number): number => from + (to - from) * part

type Stack = { readonly stage: Size; readonly x: number; readonly y: number; readonly width: number }

function stackedPose(from: Pose, order: number, count: number, { stage, x, y, width }: Stack, ms: number): Pose {
  const gather = settle((ms - order * 8) / 250)
  const stacked: Pose = {
    x: x - 26 * (order - (count - 1) / 2),
    y: y - order * 13,
    width,
    depth: -order * 46,
    tiltX: 6,
    tiltY: -26,
    tiltZ: 0,
    opacity: 1,
  }
  const pose: Pose = {
    x: mix(from.x, stacked.x, gather),
    y: mix(from.y, stacked.y, gather),
    width: mix(from.width, stacked.width, gather),
    depth: mix(from.depth, stacked.depth, gather),
    tiltX: mix(from.tiltX, stacked.tiltX, gather),
    tiltY: mix(from.tiltY, stacked.tiltY, gather),
    tiltZ: mix(from.tiltZ, stacked.tiltZ, gather),
    opacity: mix(from.opacity, 1, gather),
  }
  if (order === count - 1) {
    const forward = swing((ms - 300) / 300)
    return {
      ...pose,
      x: mix(pose.x, x, forward),
      y: mix(pose.y, y, forward),
      width: mix(pose.width, width * 1.5, forward),
      depth: mix(pose.depth, 0, forward),
      tiltX: pose.tiltX * (1 - forward),
      tiltY: pose.tiltY * (1 - forward),
      opacity: pose.opacity * (1 - swing((ms - 540) / 160)),
    }
  }
  const away = clamp((ms - 210 - order * Math.min(40, 200 / count)) / 220, 0, 1)
  const fall = away * away
  return {
    ...pose,
    x: pose.x + fall * stage.width * (order % 2 === 0 ? -0.05 : 0.05),
    y: pose.y - fall * stage.height * 0.34,
    depth: pose.depth + fall * 900,
    tiltX: pose.tiltX + fall * 82,
    tiltY: pose.tiltY * (1 - away),
    opacity: pose.opacity * (1 - clamp((away - 0.84) / 0.16, 0, 1)),
  }
}

let leaving: (() => void) | undefined

export function leavePage(sky: HTMLElement, leavers: readonly Leaver[]): void {
  leaving?.()
  if (leavers.length === 0) return
  const { left, top, width, height } = sky.getBoundingClientRect()
  const stage = { width, height }
  const overlay = document.createElement("div")
  overlay.dataset.daydream = "exit"
  overlay.setAttribute("aria-hidden", "true")
  overlay.style.cssText = `left:${left}px;top:${top}px;width:${width}px;height:${height}px`
  overlay.append(sky)
  const stack: Stack = {
    stage,
    x: window.innerWidth / 2 - left,
    y: window.innerHeight / 2 - top,
    width: Math.min(width * 0.62, 560),
  }
  document.body.append(overlay)
  leavers.forEach(({ element, pose }, order) => {
    const poses = Array.from({ length: samples + 1 }, (_, index) =>
      stackedPose(pose, order, leavers.length, stack, (index / samples) * leaveMs),
    )
    element.animate(
      poses.map((at) => ({ transform: poseTransform(at, stage), opacity: at.opacity, zIndex: layerOf(at) })),
      { duration: leaveMs, fill: "both" },
    )
  })
  const end = () => {
    clearTimeout(timer)
    overlay.remove()
    leaving = undefined
  }
  const timer = setTimeout(end, leaveMs)
  leaving = end
}
