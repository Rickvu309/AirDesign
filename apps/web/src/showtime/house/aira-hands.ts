import { CapsuleGeometry, Group, Mesh, Vector3, type ShaderMaterial } from "three"
import { clamp, lerp, toward } from "../curves"
import type { AiraPose } from "./aira"
import { gestures, type HandWish } from "./aira-gestures"

export type Limb = { readonly mesh: Mesh; readonly long: { value: number }; readonly hot: { value: number } }
type Ends = readonly [x: number, y: number, toX: number, toY: number]

const upright = new Vector3(0, 1, 0)
const quickest = 0.05
const steps = 4
const stiff = 330
const damp = 22

export function makeLimb(radius: number, paint: (long: Limb["long"], hot: Limb["hot"]) => ShaderMaterial): Limb {
  const long = { value: 0 }
  const hot = { value: 0 }
  const mesh = new Mesh(new CapsuleGeometry(radius, 0.001, 10, 20), paint(long, hot))
  mesh.frustumCulled = false
  return { mesh, long, hot }
}

export function reach({ mesh, long }: Limb, way: Vector3): void {
  long.value = way.length()
  mesh.quaternion.setFromUnitVectors(upright, long.value > 0.001 ? way.normalize() : upright)
}

const newHand = (side: 1 | -1, limb: (radius: number) => Limb) => {
  const hold = new Group()
  const [palm, thumb, finger] = [limb(1.65), limb(0.78), limb(0.73)]
  hold.add(palm.mesh, thumb.mesh, finger.mesh)
  return { side, hold, palm, thumb, finger, x: 0, y: 0, vx: 0, vy: 0, angle: 0, open: 0.5, point: 0, thumbSide: 1 }
}
type Hand = ReturnType<typeof newHand>

function catchUp(hand: Hand, wish: HandWish, x: number, y: number, dt: number): void {
  const step = dt / steps
  for (let each = 0; each < steps; each += 1) {
    hand.vx += ((x - hand.x) * stiff - hand.vx * damp) * step
    hand.vy += ((y - hand.y) * stiff - hand.vy * damp) * step
    hand.x += hand.vx * step
    hand.y += hand.vy * step
  }
  const ease = toward(16, dt)
  const apart = wish.angle - hand.angle
  hand.angle += Math.atan2(Math.sin(apart), Math.cos(apart)) * ease
  hand.open = lerp(hand.open, wish.open, ease)
  hand.point = lerp(hand.point, wish.point ?? 0, ease)
  hand.thumbSide = lerp(hand.thumbSide, wish.thumbIn === true ? -1 : 1, ease)
}

export function giveHands(body: Group, limb: (radius: number) => Limb) {
  const hands = [newHand(-1, limb), newHand(1, limb)] as const
  for (const { hold } of hands) body.add(hold)
  const way = new Vector3()
  let last: { readonly time: number; readonly x: number; readonly y: number } | undefined
  const bar = (part: Limb, [x, y, toX, toY]: Ends) => {
    part.mesh.position.set((x + toX) / 2, (y + toY) / 2, 0)
    reach(part, way.set(toX - x, toY - y, 0))
  }
  return {
    letGo: () => {
      last = undefined
    },
    draw(pose: AiraPose, unit: number, time: number) {
      const dt = last === undefined ? 0 : clamp(time - last.time, 0, quickest)
      const movedX = last === undefined ? 0 : (pose.x - last.x) / unit
      const movedY = last === undefined ? 0 : (pose.y - last.y) / unit
      const hip = 10.3 * (1 - pose.squash * 0.32)
      const wishes = gestures[pose.hands](time)
      for (const [index, hand] of hands.entries()) {
        const wish = wishes[index as 0 | 1]
        const swing = pose.hands === "rest" ? pose.feet[index === 0 ? 2 : 0] / 5 : 0
        const stride = Math.abs(swing) > 0.1 ? swing * 3.4 - hand.side * 2 : 0
        const x = wish.x + stride + pose.lean * 0.5
        const y = hip - wish.y + Math.abs(swing) * 1.8
        if (last === undefined) {
          const { angle, open, point = 0, thumbIn = false } = wish
          Object.assign(hand, { x, y, vx: 0, vy: 0, angle, open, point, thumbSide: thumbIn ? -1 : 1 })
        } else if (dt > 0) {
          hand.x -= clamp(movedX * 0.3, -6, 6)
          hand.y -= clamp(movedY * 0.3, -6, 6)
          catchUp(hand, wish, x, y, dt)
        }
        const spread = clamp(hand.open, 0, 1.2)
        const inward = -hand.side * hand.thumbSide
        hand.hold.position.set(hand.x * unit, hand.y * unit, 0.12 * pose.s)
        hand.hold.rotation.set(0, 0, -hand.angle)
        hand.hold.scale.setScalar(unit * 0.98)
        bar(hand.palm, [-0.35, 0, -0.35 + 1.5 * spread * (1 - hand.point), 0])
        bar(hand.thumb, [-0.6, -0.5 * inward, -0.3 + 0.8 * spread, (-0.6 - 1.9 * spread) * inward])
        bar(hand.finger, [0, -0.75 * inward, 3.4 * hand.point, -0.75 * inward])
        hand.finger.mesh.visible = hand.point > 0.05
        for (const part of [hand.palm, hand.thumb, hand.finger]) part.hot.value = pose.hot * 0.36
      }
      last = { time, x: pose.x, y: pose.y }
    },
  }
}
