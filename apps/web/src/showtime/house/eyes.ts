import { DynamicDrawUsage, InstancedMesh, Matrix4, SphereGeometry, Vector3 } from "three"
import { clamp, lerp, rand, toward } from "../curves"
import { eyeFragment, eyeVertex } from "./eyes-art"
import type { Guest } from "./folk"
import { perCopy, type House } from "./set"

export type Eye = {
  readonly guest: Guest
  readonly x: number
  readonly y: number
  readonly r: number
  readonly at: Vector3
}

export type Mood = {
  open: number
  wide: number
  bored: number
  stars: number
  spent: number
  hop: number
  readonly look: Vector3
}

const faces: Record<number, readonly Omit<Eye, "guest" | "at">[]> = {
  1: [{ x: 0, y: 0.4, r: 0.44 }],
  2: [
    { x: -0.37, y: 0.4, r: 0.31 },
    { x: 0.37, y: 0.4, r: 0.31 },
  ],
  3: [
    { x: -0.52, y: 0.4, r: 0.235 },
    { x: 0, y: 0.66, r: 0.235 },
    { x: 0.52, y: 0.4, r: 0.235 },
  ],
}

export function openEyes({ paint, crowd, still, half }: House, folk: readonly Guest[], mood: Mood) {
  const eyes: readonly Eye[] = folk.flatMap((guest) =>
    faces[guest.eyes]!.map((eye) => ({ ...eye, guest, at: new Vector3() })),
  )
  const uniforms = {
    look: { value: new Vector3(0, 2, 8) },
    wide: { value: 0 },
    bored: { value: 0 },
    glow: { value: 1 },
  }
  const balls = new InstancedMesh(new SphereGeometry(1, 28, 20), paint(eyeVertex, eyeFragment, uniforms), eyes.length)
  balls.frustumCulled = false
  crowd.add(balls)
  perCopy(balls, "hue", 3, (index) => eyes[index]!.guest.fur.toArray())
  const state = perCopy(balls, "state", 4, () => [0, 0, 0, 0])
  state.setUsage(DynamicDrawUsage)
  const own = new Matrix4()
  const whole = new Matrix4()
  const draw = (dt: number, time: number, gaze: Vector3) => {
    uniforms.wide.value = lerp(uniforms.wide.value, mood.wide, still ? 1 : toward(16, dt))
    uniforms.bored.value = lerp(uniforms.bored.value, mood.bored, still ? 1 : toward(5, dt))
    for (const [index, { guest, x, y, r, at }] of eyes.entries()) {
      const z = Math.sqrt(Math.max(0.05, 1 - x * x - y * y)) * 0.98 + 0.2 * guest.fluff + 0.06
      own.makeScale(r, r / guest.stretch, r).setPosition(x * 1.04, y, z)
      balls.setMatrixAt(index, whole.multiplyMatrices(guest.placed, own))
      at.setFromMatrixPosition(whole)
      const dart = still ? 0 : (rand(Math.floor(time * 0.7 + guest.at * 9) + guest.id) - 0.5) * 0.09
      const fromMiddle = Math.min(1, Math.abs(guest.x) / half)
      state.setXYZW(
        index,
        guest.lid * (1 - clamp(mood.spent * 1.6 - guest.at * 0.6)),
        clamp((mood.stars * 1.75 - fromMiddle * 0.95 - guest.at * 0.08) * 1.6),
        clamp((gaze.x - at.x) / 5.2, -0.62, 0.62) + dart,
        clamp((gaze.y - at.y) / 7 + 0.02, -0.5, 0.6),
      )
    }
    balls.instanceMatrix.needsUpdate = true
    state.needsUpdate = true
  }
  return { eyes, draw }
}
