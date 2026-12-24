import type { AiraBody } from "@/christmas/season"
import { arc, at, between, clamp, during, easeInOut, easeOut, hump, lerp, type Point } from "@/motion/motion"
import { blockPiece, bump, cue, lands, lifts, pieces, movingSlide, topBar, topOf } from "./pieces"
import { baseline, lineBaseline, middle, type Stage } from "./stage"

type Body = {
  readonly at: Point
  readonly spin: number
  readonly size: number
  readonly hip: number
  readonly feet: readonly [Point, Point]
  readonly star: { readonly lean: number; readonly turn: number; readonly size: number }
}

export type Pose = {
  readonly size: number
  readonly spin: number
  readonly legs: readonly { readonly hip: Point; readonly foot: Point }[]
  readonly star: Point & { readonly turn: number; readonly size: number }
}

const size = 4
const halfLeg = 9.45
const hipDrop = -0.85
const footSpread = 7.5
const center = halfLeg * size
const full = Math.PI * 2
const restAt = { x: middle, y: 118 }
const calmStar = { lean: 0, turn: 0, size: 1 }

const ground = ({ x, y }: Point): Point => ({ x, y: y - size })

function tumbling(place: Point, spin: number, scale: number, tuck = 0): Body {
  const x = footSpread * scale * (1 - tuck * 0.25)
  const y = (halfLeg - tuck * 4) * scale
  const feet = [
    { x: -x, y },
    { x, y },
  ] as const
  return { at: place, spin, size: scale, hip: hipDrop * scale, feet, star: calmStar }
}

function onFeet(hip: Point, left: Point, right: Point, star: Partial<Body["star"]> = {}): Body {
  const feet = [
    { x: left.x - hip.x, y: left.y - hip.y },
    { x: right.x - hip.x, y: right.y - hip.y },
  ] as const
  return { at: hip, spin: 0, size, hip: 0, feet, star: { ...calmStar, ...star } }
}

type Stance = { spread?: number; crouch?: number; sway?: number; star?: Partial<Body["star"]> }
function standing({ x, y }: Point, { spread = 30, crouch = 0, sway = 0, star }: Stance = {}) {
  const reach = spread + crouch * 0.3
  return onFeet({ x: x + sway, y: y - 10.3 * size + crouch }, { x: x - reach, y }, { x: x + reach, y }, star)
}

const landing = (since: number) => 28 * Math.exp(-8 * since) * Math.sin(14 * since)
const above = ({ x, y }: Point): Point => ({ x, y: y - center })

const topAt = (stage: Stage, index: number, time: number) => ground(topOf(stage, index, time))

function firstStep(stage: Stage): Point {
  const left = topAt(stage, 0, 0)
  const right = topAt(stage, 1, 0)
  return { x: (left.x + right.x) / 2, y: baseline - at(stage.headline, 0).rise - size - center }
}

function atHome({ home }: Stage, time: number): Body {
  const crouch = hump(during(time, 0.55, cue.jump)) * 6
  const x = footSpread * home.size + crouch * 0.5
  const y = halfLeg * home.size
  return {
    at: home,
    spin: 0,
    size: home.size,
    hip: hipDrop * home.size + crouch,
    feet: [
      { x: -x, y },
      { x, y },
    ],
    star: { ...calmStar, turn: easeOut(during(time, 0.15, 0.6)) * (Math.PI / 2) },
  }
}

function jumpingDown(stage: Stage, time: number) {
  const part = during(time, cue.jump, cue.walk)
  const scale = lerp(stage.home.size, size, easeOut(part))
  return tumbling(arc(stage.home, firstStep(stage), part, 55), -part * full, scale, hump(part))
}

function footAt(stage: Stage, first: 0 | 1, time: number): Point {
  const steps = pieces.filter((step) => step % 2 === first)
  const last = steps.findLast((step) => lands(step) <= time) ?? first
  const here = topAt(stage, last, time)
  const next = last + 2
  if (next > topBar || time <= lifts(next)) return here
  const part = easeInOut(during(time, lifts(next), lands(next)))
  return between(here, topAt(stage, next, time), part, hump(part) * (next < 15 ? 24 : 34))
}

function walking(stage: Stage, time: number) {
  const left = footAt(stage, 0, time)
  const right = footAt(stage, 1, time)
  const climbing = time > cue.climb - 0.2
  const moving = climbing || time < cue.kick
  const step = climbing ? Math.max(0, (time - cue.climb + 0.2) / 0.2) : (time - cue.walk) / 0.13
  const bob = moving ? Math.abs(Math.sin(step * Math.PI)) * 5 : 0
  const settle = time < 2 ? landing(time - cue.walk) : 0
  const hip = { x: (left.x + right.x) / 2 + 4, y: (left.y + right.y) / 2 - 9.6 * size - bob + settle }
  const lean = 3 + (moving ? 3 * Math.sin(step * Math.PI) : 0)
  return onFeet(hip, left, right, { lean, turn: moving ? step * 0.35 : 0 })
}

function kicking(stage: Stage, time: number) {
  const left = footAt(stage, 0, time)
  const right = footAt(stage, 1, time)
  const back = easeInOut(during(time, cue.kick - 0.42, cue.kick - 0.12))
  const forth = easeInOut(during(time, cue.kick - 0.11, cue.kick + 0.06))
  const settle = easeInOut(during(time, cue.kick + 0.17, cue.kick + 0.52))
  const swung = { x: left.x - 62 * back + 150 * forth, y: left.y - 22 * back - 22 * forth }
  const foot = between(swung, left, settle)
  const lean = lerp(12 - 14 * back + 22 * forth, (left.x - right.x) / 2, settle)
  return onFeet({ x: right.x + lean, y: lerp(right.y, (left.y + right.y) / 2, settle) - 9.8 * size }, foot, right, {
    lean: (-7 * back + 12 * forth) * (1 - settle),
    turn: -0.5 * back + 1.2 * forth,
  })
}

function reachingTop(stage: Stage, time: number) {
  const part = during(time, 6.05, 6.4)
  const from = walking(stage, 6.05)
  const to = standing(topAt(stage, topBar, time), { spread: 10 })
  const global = ({ at: hip, feet }: Body, side: 0 | 1) => ({ x: hip.x + feet[side].x, y: hip.y + feet[side].y })
  const eased = easeInOut(part)
  const lift = 34 * hump(part)
  return onFeet(
    between(from.at, to.at, eased, lift),
    between(global(from, 0), global(to, 0), eased, lift),
    between(global(from, 1), global(to, 1), eased, lift),
  )
}

function riding(stage: Stage, time: number) {
  const wobble = time > cue.pull ? hump(during(time, cue.pull, 8.1)) * Math.sin(time * 17) * 9 : 0
  return standing(topAt(stage, topBar, time), {
    spread: 10,
    sway: wobble,
    crouch: easeInOut(during(time, 8.1, 8.3)) * 14,
    star: { lean: wobble * 0.7, turn: easeOut(during(time, 6.45, 6.9)) * Math.PI },
  })
}

const surfAt = (time: number): Point => ({
  x: lerp(890, 200, during(time, cue.surf, 11)),
  y: 246 - 13 * Math.abs(Math.sin(time * 8.5)),
})

function divingIn(stage: Stage, time: number) {
  const part = during(time, 8.3, cue.surf)
  const from = above(topAt(stage, topBar, 8.3))
  return tumbling(arc(from, surfAt(cue.surf), part, 56), -part * (full + Math.PI / 2), size, hump(part) * 0.8)
}

const surfing = (time: number) =>
  tumbling(surfAt(time), -Math.PI / 2 + Math.sin(time * 8.5) * 0.16, size, 0.2 + 0.2 * Math.sin(time * 17))

function slideTop(stage: Stage, time: number): Point {
  const { y, height } = time < cue.grow ? movingSlide(stage, 2, time) : blockPiece(stage, time)
  return ground({ x: middle, y: y - height / 2 })
}

function divingOut(stage: Stage, time: number) {
  const part = during(time, 11, 12.05)
  const place = arc(surfAt(11), above(slideTop(stage, 12.05)), part, 95)
  return tumbling(place, -Math.PI / 2 + part * full * 1.25, size, hump(part) * 0.8)
}

function onSlide(stage: Stage, time: number) {
  return standing(slideTop(stage, time), {
    crouch: landing(time - 12.05) + easeInOut(during(time, 12.9, 13.1)) * 12,
    star: { lean: -8 + 16 * easeInOut(during(time, 12.2, 12.7)) },
  })
}

function perch({ line }: Stage, time: number): Point {
  const { x, width, rise } = at(line, 7)
  const spot = x + width / 2
  return ground({ x: spot, y: lineBaseline - rise + bump(spot, time) })
}

function toWords(stage: Stage, time: number) {
  const part = during(time, 13.1, 13.95)
  const place = arc(above(slideTop(stage, 13.1)), above(perch(stage, 13.95)), part, 62)
  return tumbling(place, part * full, size, hump(part) * 0.8)
}

function onWords(stage: Stage, time: number) {
  const startled = during(time, 15, 15.35)
  const { x, y } = perch(stage, time)
  return standing(
    { x: x - startled * 10, y: y - hump(startled) * 30 },
    {
      crouch: landing(time - 13.95) + easeInOut(during(time, 16.2, 16.38)) * 13,
      star: { lean: 9 * easeInOut(during(time, 14.3, 14.6)) },
    },
  )
}

const cheerFrom = 16.38
const cheerTo = 16.9
const cheerSpot = (stage: Stage) => {
  const { x, y } = above(perch(stage, cheerFrom))
  return { x: x - 10, y }
}

function cheering(stage: Stage, time: number) {
  const part = during(time, cheerFrom, cheerTo)
  const from = cheerSpot(stage)
  const reach = hump(during(time, 16.45, 16.85))
  const crouch = 13 * (1 - during(part, 0, 0.25))
  const x = from.x + 6 * part
  const y = from.y - hump(part) * 34
  return onFeet(
    { x: x - 4 * reach, y: y + hipDrop * size + crouch },
    { x: x - 30, y: y + center },
    { x: x + lerp(30, 58, reach), y: y + lerp(center, -4, reach) },
    { turn: part * Math.PI },
  )
}

const restSize = 3.1
function flyingHome(stage: Stage, time: number) {
  const part = during(time, cheerTo, cue.home)
  const { x, y } = cheerSpot(stage)
  const eased = easeInOut(part)
  return tumbling(arc({ x: x + 6, y }, restAt, part, 26), eased * full, lerp(size, restSize, eased), hump(part))
}

function resting(time: number): Body {
  const since = time - cue.home
  const wave = during(time, 17.9, 18.5)
  const body = tumbling(restAt, 0, restSize)
  return {
    ...body,
    hip: body.hip + 7 * Math.exp(-7 * since) * Math.sin(16 * since),
    star: { lean: 0, turn: easeOut(wave) * (Math.PI / 2), size: 1 + 0.4 * hump(wave) },
  }
}

const phases: readonly (readonly [from: number, body: (stage: Stage, time: number) => Body])[] = [
  [0, atHome],
  [cue.jump, jumpingDown],
  [cue.walk, walking],
  [cue.kick - 0.42, kicking],
  [cue.kick + 0.52, walking],
  [6.05, reachingTop],
  [6.4, riding],
  [8.3, divingIn],
  [cue.surf, (_, time) => surfing(time)],
  [11, divingOut],
  [12.05, onSlide],
  [13.1, toWords],
  [13.95, onWords],
  [cheerFrom, cheering],
  [cheerTo, flyingHome],
  [cue.home, (_, time) => resting(time)],
]
const blend = 0.14

function placedPose({ at: place, spin, size: scale, hip, feet, star }: Body): Pose {
  const world = ({ x, y }: Point): Point => ({
    x: place.x + x * Math.cos(spin) - y * Math.sin(spin),
    y: place.y + x * Math.sin(spin) + y * Math.cos(spin),
  })
  const spread = 2.6 * scale * clamp((feet[1].x - feet[0].x) / (9 * scale), -1, 1)
  return {
    size: scale,
    spin,
    legs: feet.map((foot, side) => ({ hip: world({ x: side === 0 ? -spread : spread, y: hip }), foot: world(foot) })),
    star: { ...world({ x: star.lean, y: hip - 4.6 * scale }), turn: spin + star.turn, size: scale * star.size },
  }
}

const quarter = Math.PI / 2
const nearestTurn = (apart: number) => apart - Math.round(apart / quarter) * quarter

const leftover = (apart: number) => apart - Math.round(apart / full) * full

function mixPose(from: Pose, to: Pose, part: number, twist: number): Pose {
  return {
    size: lerp(from.size, to.size, part),
    spin: to.spin + leftover(from.spin - to.spin) * (1 - part),
    legs: to.legs.map(({ hip, foot }, side) => {
      const before = at(from.legs, side)
      return { hip: between(before.hip, hip, part), foot: between(before.foot, foot, part) }
    }),
    star: {
      ...between(from.star, to.star, part),
      turn: to.star.turn + twist * (1 - part),
      size: lerp(from.star.size, to.star.size, part),
    },
  }
}

export function bodyOf({ size: unit, spin, legs, star }: Pose): AiraBody {
  const [left, right] = [at(legs, 0), at(legs, 1)]
  const hip = between(left.hip, right.hip, 0.5)
  return {
    unit,
    head: { x: star.x, y: star.y, tilt: spin, radius: 4 * star.size },
    neck: { x: hip.x + Math.sin(spin) * 0.6 * unit, y: hip.y - Math.cos(spin) * 0.6 * unit, lean: spin },
    feet: [left.foot, right.foot],
  }
}

export function poseAt(stage: Stage, time: number): Pose {
  const index = phases.findLastIndex(([from]) => time >= from)
  const [from, body] = at(phases, Math.max(0, index))
  const pose = placedPose(body(stage, time))
  const left = 1 - (time - from) / blend
  if (index <= 0 || left <= 0) return pose
  const [, bodyBefore] = at(phases, index - 1)
  const before = (when: number) => placedPose(bodyBefore(stage, when))
  const twist = nearestTurn(before(from).star.turn - placedPose(body(stage, from)).star.turn)
  return mixPose(before(time), pose, 1 - left ** 3, twist)
}
