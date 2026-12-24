import { iconHands } from "@/aira-body/shape"
import { createHands, raisedHands, thinkingHands, wavingHands, type Bearer, type HandWishes } from "@/aira-body/hands"
import { at, between, clamp } from "@/motion/motion"
import type { Pose } from "./character"
import { cue } from "./pieces"
import type { Pen } from "./stage"

const settling = 60
const settleStep = 1 / 120
const longestGap = 0.2
const longestStep = 1 / 100

const balancing = (time: number): HandWishes => {
  const sway = Math.sin(time * 17) * 2
  return [
    { x: -9, y: sway - 1, angle: Math.PI, open: 1 },
    { x: 9, y: -sway - 1, angle: 0, open: 1 },
  ]
}

const surfing = (time: number): HandWishes => {
  const sway = Math.sin(time * 8.5) * 0.6
  return [
    { x: -3, y: -9.5 - sway, angle: -Math.PI / 2, open: 0.8 },
    { x: 3, y: -9.5 + sway, angle: -Math.PI / 2, open: 0.8 },
  ]
}

const pointingAtSlide: HandWishes = [undefined, { x: 8.4, y: 3.4, angle: 1.15, open: 0.2, point: 1 }]

const gestures: readonly (readonly [from: number, to: number, hands: (time: number) => HandWishes])[] = [
  [0, 0.15, () => iconHands],
  [0.15, 0.85, wavingHands],
  [6.5, 7, raisedHands],
  [7, 8.15, balancing],
  [cue.surf, 11, surfing],
  [12.2, 12.95, () => pointingAtSlide],
  [14.2, 14.95, () => thinkingHands(1)],
  [15, 15.5, () => raisedHands(0)],
  [16.38, 16.95, raisedHands],
  [cue.home, 18.75, wavingHands],
  [18.75, Infinity, () => iconHands],
]

const flights = [
  [cue.jump, cue.walk],
  [8.3, cue.surf],
  [11, 12.05],
  [13.1, 13.95],
  [16.9, cue.home],
] as const

const wishesAt = (time: number) => gestures.find(([from, to]) => time >= from && time < to)?.[2](time)
const flyingAt = (time: number) => flights.some(([from, to]) => time > from && time < to)

const hipOf = ({ legs }: Pose) => between(at(legs, 0).hip, at(legs, 1).hip, 0.5)

function bearerOf(pose: Pose, time: number, speed: number): Bearer {
  const { size, spin, legs, star } = pose
  const inAir = flyingAt(time)
  const running = !inAir && time < 6.05 && Math.abs(speed) > 60
  return {
    ...hipOf(pose),
    unit: size,
    spin,
    star,
    inAir,
    turn: running ? 0.9 * Math.sign(speed) : 0,
    speed: running ? speed : 0,
    feet: [at(legs, 0).foot, at(legs, 1).foot],
  }
}

export function createShowHands() {
  const hands = createHands()
  let last: { readonly time: number; readonly bearer: Bearer } | undefined

  function follow(pose: Pose, time: number) {
    const gap = last === undefined ? 0 : time - last.time
    const wishes = wishesAt(time)
    if (last === undefined || gap < 0 || gap > longestGap) {
      const bearer = bearerOf(pose, time, 0)
      hands.letGo()
      for (let step = 0; step < settling; step++) hands.step(settleStep, bearer, wishes)
      last = { time, bearer }
      return
    }
    if (gap === 0) return
    const before = last.bearer
    const bearer = bearerOf(pose, time, (hipOf(pose).x - before.x) / gap)
    const steps = Math.ceil(clamp(gap / longestStep, 1, 20))
    for (let step = 1; step <= steps; step++)
      hands.step(gap / steps, { ...bearer, ...between(before, bearer, step / steps) }, wishes)
    last = { time, bearer }
  }

  return {
    follow,
    drawBehind: (pen: Pen, ink: string) => {
      if (last !== undefined) hands.drawBehind(pen, last.bearer, ink)
    },
    drawInFront: (pen: Pen, ink: string) => {
      if (last !== undefined) hands.drawInFront(pen, last.bearer, ink)
    },
  }
}

export type ShowHands = ReturnType<typeof createShowHands>
