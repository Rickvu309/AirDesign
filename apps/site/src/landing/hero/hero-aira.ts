import { follow, lerp } from "../motion/curves"
import { partsOf } from "../motion/page-motion"

type Hand = { readonly x: number; readonly y: number; readonly turn: number }
type Pose = { readonly lift: number; readonly tilt: number; readonly hands: readonly [Hand, Hand] }
export type AiraMood = "idle" | "type" | "throw" | "duck" | "cheer"

const up = -Math.PI / 2
const finestStep = 0.008
const damping = 0.55

const poses: Record<AiraMood, (time: number) => Pose> = {
  idle: (time) => ({
    lift: Math.sin(time * 2) * 0.25,
    tilt: Math.sin(time * 1.3) * 3,
    hands: [
      { x: -8.3, y: 2.4, turn: 2.06 },
      { x: 8.4, y: -5.3 + Math.sin(time * 2.2) * 0.5, turn: -1.26 },
    ],
  }),
  type: (time) => {
    const beat = Math.sin(time * 22) * 2.2
    return {
      lift: 0.6,
      tilt: 9 * Math.sin(time * 5),
      hands: [
        { x: -5, y: 6 + Math.max(0, beat), turn: 1.7 },
        { x: 5, y: 6 + Math.max(0, -beat), turn: 1.4 },
      ],
    }
  },
  throw: () => ({
    lift: -5,
    tilt: 0,
    hands: [
      { x: -7.6, y: -10, turn: up - 0.4 },
      { x: 7.6, y: -10, turn: up + 0.4 },
    ],
  }),
  duck: () => ({
    lift: 4,
    tilt: -14,
    hands: [
      { x: -4.4, y: -4.6, turn: -0.9 },
      { x: 4.4, y: -4.6, turn: -2.2 },
    ],
  }),
  cheer: (time) => {
    const sway = Math.sin(time * 13)
    return {
      lift: -Math.abs(Math.sin(time * 6.5)) * 2.2,
      tilt: sway * 8,
      hands: [
        { x: -8 - sway, y: -7, turn: up - 0.3 - sway * 0.3 },
        { x: 8 - sway, y: -7, turn: up + 0.3 - sway * 0.3 },
      ],
    }
  },
}

type Sprung = { at: number; speed: number }

function pull(part: Sprung, to: number, beats: number, seconds: number): void {
  const strength = beats * Math.PI * 2
  part.speed += ((to - part.at) * strength ** 2 - 2 * damping * strength * part.speed) * seconds
  part.at += part.speed * seconds
}

const resting = (at: number): Sprung => ({ at, speed: 0 })

export function moveAira(figure: SVGElement): (seconds: number, mood: AiraMood) => void {
  const part = partsOf(figure)
  const star = part<SVGPathElement>("[data-star]")
  const legs = figure.querySelectorAll<SVGPathElement>("[data-leg]")
  const drawnHands = figure.querySelectorAll<SVGGElement>("[data-hand]")
  const start = poses.idle(0)
  const lift = resting(start.lift)
  const hands = start.hands.map(({ x, y, turn }) => ({ x: resting(x), y: resting(y), turn }))
  let tilt = start.tilt
  let time = 0

  const draw = () => {
    const inAir = Math.max(0, -lift.at - 2.4)
    const hip = 10.2 + lift.at
    const foot = 21.4 - inAir
    const spread = Math.min(0, lift.at) * 0.2
    legs[0]?.setAttribute("d", `M9.4 ${hip}L${4.5 + spread} ${foot}`)
    legs[1]?.setAttribute("d", `M14.6 ${hip}L${19.5 - spread} ${foot}`)
    star.setAttribute("transform", `translate(12 ${5.6 + lift.at * 1.1}) rotate(${tilt})`)
    hands.forEach(({ x, y, turn }, index) =>
      drawnHands[index]?.setAttribute(
        "transform",
        `translate(${12 + x.at} ${9.1 + lift.at + y.at}) rotate(${(turn * 180) / Math.PI})`,
      ),
    )
  }

  return (seconds, mood) => {
    const steps = Math.max(1, Math.ceil(seconds / finestStep))
    const each = seconds / steps
    for (let step = 0; step < steps; step += 1) {
      time += each
      const pose = poses[mood](time)
      pull(lift, pose.lift, 3.6, each)
      tilt = lerp(tilt, pose.tilt, follow(12, each))
      hands.forEach((hand, index) => {
        const wish = pose.hands[index === 0 ? 0 : 1]
        pull(hand.x, wish.x, 4.4, each)
        pull(hand.y, wish.y, 4.4, each)
        hand.turn = lerp(hand.turn, wish.turn, follow(14, each))
      })
    }
    draw()
  }
}
