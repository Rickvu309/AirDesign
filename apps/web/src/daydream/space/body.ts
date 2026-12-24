import type { Room } from "@/daydream/figures/figure"
import { clamp } from "@/daydream/measure"
import type { Pose } from "@/daydream/space/pose"
import type { Stop } from "@/daydream/space/ring"
import { pull, still, type Spring } from "@/daydream/space/spring"

export type Push = { readonly x: number; readonly y: number; readonly speedX: number; readonly speedY: number }

export type Body = {
  readonly element: HTMLElement
  readonly veil: HTMLElement | null
  readonly seat: Spring
  goal: number
  wait: number
  shown: number
  hovered: boolean
  readonly off: { readonly [Side in "x" | "y" | "depth" | "tiltX" | "tiltY" | "tiltZ"]: Spring }
  readonly lift: Spring
  pose: Pose | undefined
  drawn: string
}

export function makeBody(element: HTMLElement, goal: number): Body {
  return {
    element,
    veil: element.querySelector('[data-part="veil"]'),
    seat: still(goal),
    goal,
    wait: 0,
    shown: 1,
    hovered: false,
    off: { x: still(), y: still(), depth: still(), tiltX: still(), tiltY: still(), tiltZ: still() },
    lift: still(),
    pose: undefined,
    drawn: "",
  }
}

export function flyFrom(body: Body, stop: Stop, from: { readonly x: number; readonly y: number }, tilt: number): void {
  body.off.x.value = from.x - stop.x
  body.off.y.value = from.y - stop.y
  body.off.depth.value = -900
  body.off.tiltX.value = 24
  body.off.tiltY.value = from.x < stop.x ? -30 : 30
  body.off.tiltZ.value = tilt
  body.shown = 0
}

const seatPull = { stiffness: 62, damping: 12.5 }
const placePull = { stiffness: 84, damping: 13.5 }
const depthPull = { stiffness: 60, damping: 13 }
const tiltPull = { stiffness: 70, damping: 10 }
const carryPull = { stiffness: 160, damping: 17 }
const liftPull = { stiffness: 190, damping: 17 }

export function settleSeat(body: Body, seconds: number): boolean {
  return pull(body.seat, body.goal, seatPull, seconds, 0.001)
}

export function settleBody(
  body: Body,
  stop: Stop,
  carried: Push | undefined,
  lifted: boolean,
  seconds: number,
): boolean {
  const { off, lift } = body
  let moving = pull(lift, lifted ? 1 : 0, liftPull, seconds, 0.003)
  if (body.shown < 1) {
    body.shown = Math.min(1, body.shown + seconds * 5)
    moving = true
  }
  if (carried !== undefined) {
    off.x.value = carried.x - stop.x
    off.y.value = carried.y - stop.y
    pull(off.depth, 120, carryPull, seconds, 0)
    pull(off.tiltX, clamp(-carried.speedY * 0.02, -26, 26) - stop.tiltX, carryPull, seconds, 0)
    pull(off.tiltY, clamp(carried.speedX * 0.024, -32, 32) - stop.tiltY, carryPull, seconds, 0)
    pull(off.tiltZ, clamp(carried.speedX * 0.006, -9, 9) - stop.tiltZ, carryPull, seconds, 0)
    return true
  }
  moving = pull(off.x, 0, placePull, seconds, 0.05) || moving
  moving = pull(off.y, 0, placePull, seconds, 0.05) || moving
  moving = pull(off.depth, 0, depthPull, seconds, 0.05) || moving
  moving = pull(off.tiltX, 0, tiltPull, seconds, 0.05) || moving
  moving = pull(off.tiltY, 0, tiltPull, seconds, 0.05) || moving
  return pull(off.tiltZ, 0, tiltPull, seconds, 0.05) || moving
}

const gap = (value: number, center: number, reach: number): number => Math.max(0, Math.abs(value - center) - reach)

export function poseOf({ off, lift: { value: lift }, shown }: Body, stop: Stop, headline: Room): Pose {
  const x = stop.x + off.x.value
  const y = stop.y + off.y.value
  const sideways = gap(x, headline.x + headline.width / 2, headline.width / 2 + stop.width / 2)
  const upward = gap(y, headline.y + headline.height / 2, headline.height / 2 + stop.width * 0.28)
  const clear = clamp(Math.hypot(sideways, upward) / 20, 0.26 * lift, 1)
  const small = 1 + Math.min(0, off.depth.value) / 1300
  return {
    x,
    y,
    width: stop.width * small * (1 + lift * 0.035),
    depth: stop.depth + off.depth.value + lift * 46,
    tiltX: stop.tiltX * (1 - lift * 0.5) + off.tiltX.value,
    tiltY: stop.tiltY * (1 - lift * 0.35) + off.tiltY.value,
    tiltZ: stop.tiltZ + off.tiltZ.value,
    opacity: shown * clear,
  }
}

export const hazeOf = (body: Body, stop: Stop): string =>
  (Math.round((1 - stop.solid) * (1 - body.lift.value) * 25) / 25).toFixed(2)
