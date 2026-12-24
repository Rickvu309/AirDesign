import { clamp, lerp, type Point } from "@/motion/motion"
import { pull, spring } from "@/motion/springs"
import { chestRise, iconHands } from "./shape"

type Pose = { readonly angle: number; readonly open: number; readonly point?: number; readonly thumbIn?: boolean }
type OwnHand = Pose & Point & { readonly from?: "chest" | "star" }
type HeldHand = Pose & { readonly holds: Point }
type HandWish = OwnHand | HeldHand
export type HandWishes = readonly [HandWish | undefined, HandWish | undefined]

export type Bearer = Point & {
  readonly unit: number
  readonly spin: number
  readonly turn: number
  readonly speed: number
  readonly inAir: boolean
  readonly star: Point
  readonly feet: readonly [Point, Point]
}

const up = -Math.PI / 2
const sideOn = 0.45

export const wavingHands = (time: number): HandWishes => {
  const sway = Math.sin(time * 15)
  return [iconHands[0], { x: 8.4 + sway * 0.9, y: -5.9, angle: up + 0.3 + sway * 0.45, open: 1.1 }]
}

export const raisedHands = (time: number): HandWishes => {
  const sway = Math.sin(time * 13)
  return [
    { x: -8 - sway, y: -7, angle: up - 0.3 - sway * 0.3, open: 1.1 },
    { x: 8 - sway, y: -7, angle: up + 0.3 - sway * 0.3, open: 1.1 },
  ]
}

export function thinkingHands(side: 1 | -1): HandWishes {
  const finger = { from: "star", x: side * 5, y: 4.6, angle: up - side * 0.8, open: 0.2, point: 1 } as const
  return side > 0 ? [undefined, finger] : [finger, undefined]
}

const newHand = (side: 1 | -1) => ({
  side,
  x: spring(),
  y: spring(),
  angle: spring(),
  open: spring(0.3),
  point: spring(),
  thumb: 1,
  beats: 5,
})
type Hand = ReturnType<typeof newHand>

function fromChest({ x, y, unit, spin }: Bearer, own: Point): Point {
  const across = own.x * unit
  const down = (own.y - chestRise) * unit
  return {
    x: x + across * Math.cos(spin) - down * Math.sin(spin),
    y: y + across * Math.sin(spin) + down * Math.cos(spin),
  }
}

function placeOf(bearer: Bearer, wish: HandWish): Point {
  if ("holds" in wish) return wish.holds
  if (wish.from !== "star") return fromChest(bearer, wish)
  const { star, unit, spin } = bearer
  return {
    x: star.x + (wish.x * Math.cos(spin) - wish.y * Math.sin(spin)) * unit,
    y: star.y + (wish.x * Math.sin(spin) + wish.y * Math.cos(spin)) * unit,
  }
}

export function createHands() {
  const hands = [newHand(-1), newHand(1)] as const
  let last: Point | undefined
  let air = 0

  function freePose(bearer: Bearer, { side, x, y }: Hand, running: number, falling: number): HandWish {
    const { unit, turn } = bearer
    const way = Math.sign(turn) || 1
    const swing = clamp((bearer.feet[side > 0 ? 0 : 1].x - bearer.x) / unit / 8, -1, 1)
    const narrow = clamp(Math.abs(turn) * 1.3 - 0.1)
    const pumped = 3.2 - Math.abs(swing) * 1.8 - Math.max(0, swing * way) * 2 + side * way * 1.1
    const own = {
      x: lerp(lerp(side * lerp(9, 7, narrow), swing * 7.6, running), side * lerp(7, 8, falling), air),
      y: lerp(lerp(2.6, pumped, running), lerp(3, -6.5, falling), air),
    }
    const open = lerp(lerp(0.6, 0, running), 1, air)
    const chest = fromChest(bearer, { x: 0, y: 1 })
    if (running > 0.4) return { ...own, open, angle: way > 0 ? -0.4 : Math.PI + 0.4 }
    if (air > 0.4) return { ...own, open, angle: Math.atan2(y.at - chest.y, x.at - chest.x) }
    return { ...own, open, angle: side > 0 ? 1.05 : Math.PI - 1.05, thumbIn: true }
  }

  function beatsFor({ inAir }: Bearer, wish: HandWish | undefined, running: number) {
    if (wish !== undefined && "holds" in wish) return 10
    if (inAir) return 11
    return running > 0.3 ? 9 : 4.6
  }

  function step(dt: number, bearer: Bearer, wishes?: HandWishes) {
    const { unit, turn, speed, inAir } = bearer
    const moved = last === undefined ? { x: 0, y: 0 } : { x: bearer.x - last.x, y: bearer.y - last.y }
    const running = clamp(Math.abs(turn) * 1.3 - 0.1) * clamp(Math.abs(speed) / unit / 14)
    const falling = clamp(0.5 + moved.y / dt / unit / 90)
    air = lerp(air, inAir ? 1 : 0, 1 - Math.exp(-dt * 16))
    for (const [index, hand] of hands.entries()) {
      const wish = wishes?.[index]
      const pose = wish ?? freePose(bearer, hand, running, falling)
      const place = placeOf(bearer, pose)
      if (last === undefined) {
        Object.assign(hand, { x: spring(place.x), y: spring(place.y), angle: spring(pose.angle) })
      } else if (!("holds" in pose)) {
        hand.x.at += moved.x * 0.86
        hand.y.at += moved.y * 0.86
      }
      hand.beats = lerp(hand.beats, beatsFor(bearer, wish, running), 1 - Math.exp(-dt * 12))
      pull(hand.x, place.x, hand.beats, 0.6, dt)
      pull(hand.y, place.y, hand.beats, 0.6, dt)
      const apart = pose.angle - hand.angle.at
      pull(hand.angle, hand.angle.at + Math.atan2(Math.sin(apart), Math.cos(apart)), 6, 0.8, dt)
      pull(hand.open, pose.open, 6, 0.7, dt)
      pull(hand.point, pose.point ?? 0, 7, 0.7, dt)
      hand.thumb = lerp(hand.thumb, pose.thumbIn === true ? -1 : 1, 1 - Math.exp(-dt * 14))
    }
    last = { x: bearer.x, y: bearer.y }
  }

  function draw(pen: CanvasRenderingContext2D, unit: number, index: 0 | 1, ink: string) {
    const { side, x, y, angle, open, point, thumb } = hands[index]
    const spread = clamp(open.at, 0, 1.2)
    const pointing = clamp(point.at)
    const line = (width: number, from: Point, to: Point) => {
      pen.lineWidth = width
      pen.beginPath()
      pen.moveTo(from.x, from.y)
      pen.lineTo(to.x + 0.001, to.y)
      pen.stroke()
    }
    pen.save()
    pen.translate(x.at, y.at)
    pen.rotate(angle.at)
    pen.scale(unit * 0.94, side * unit * 0.94)
    pen.strokeStyle = ink
    pen.lineCap = "round"
    line(3.3, { x: -0.35, y: 0 }, { x: -0.35 + 1.5 * spread * (1 - pointing), y: 0 })
    if (spread > 0.05)
      line(1.55, { x: -0.6, y: -0.5 * thumb }, { x: lerp(-0.3, 0.5, spread), y: lerp(-0.6, -2.5, spread) * thumb })
    if (pointing > 0.05) line(1.45, { x: 0, y: -0.75 * thumb }, { x: 3.4 * pointing, y: -0.75 * thumb })
    pen.restore()
  }

  return {
    step,
    drawBehind: (pen: CanvasRenderingContext2D, { unit, turn }: Bearer, ink: string) => {
      if (Math.abs(turn) > sideOn) draw(pen, unit, turn >= 0 ? 0 : 1, ink)
    },
    drawInFront: (pen: CanvasRenderingContext2D, { unit, turn }: Bearer, ink: string) => {
      const near = turn >= 0 ? 1 : 0
      if (Math.abs(turn) <= sideOn) draw(pen, unit, near === 1 ? 0 : 1, ink)
      draw(pen, unit, near, ink)
    },
    letGo: () => {
      last = undefined
    },
    shift: (x: number, y: number) => {
      if (last !== undefined) last = { x: last.x + x, y: last.y + y }
      for (const hand of hands) {
        hand.x.at += x
        hand.y.at += y
      }
    },
    calm: () => hands.every(({ x, y, angle }) => Math.hypot(x.speed, y.speed) < 1.2 && Math.abs(angle.speed) < 0.05),
  }
}
