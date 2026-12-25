import { hump, inout, lerp, clamp, out } from "../curves"
import { planted } from "../house/aira"
import { walker, type Cast } from "./cast"

const turnAround = Math.PI * 2

async function strollOn(cast: Cast): Promise<void> {
  const { reel, house, sound, spot } = cast
  const { aira, mood, lamps, beams, half } = house
  const walk = walker(cast)
  const back = lamps.uBack.value
  const glow = back.clone()
  const from = aira.x
  let lit = 0
  spot.wants = () => ({ x: lit, y: 0.7, z: 0 })
  spot.power = 6
  mood.bored = 0
  void reel.tween(700, (t) => {
    back.copy(glow).multiplyScalar(lerp(1, 0.2, t))
    beams.side = 1 - t
  })
  const stopWatching = reel.frame(() => {
    lit = clamp(aira.x, -half, half * 0.9)
    mood.look.set(aira.x, 0.9, 1)
  })
  await reel.tween(1050, (t) => {
    const along = 1 - (1 - t) ** 1.7
    aira.x = lerp(from, 0, along)
    walk(along * 17, -1, 3, 4.4)
    aira.lean = -1.6 * (1 - t) ** 0.5
    aira.yaw = -0.5 * (1 - t)
  })
  Object.assign(aira, { feet: planted, lean: 0, yaw: 0 })
  await reel.tween(260, (t) => (aira.squash = 0.45 * hump(t)))
  sound.play("spark", 2)
  aira.hands = "wave"
  await reel.wait(620)
  aira.hands = "raise"
  await reel.tween(480, (t) => {
    aira.y = hump(t) * 0.55
    aira.spin = turnAround * inout(t)
    aira.squash = -0.25 * hump(t)
    aira.hot = 0.05 + 0.5 * hump(t)
  })
  Object.assign(aira, { spin: 0, y: 0, hot: 0.05 })
  sound.play("step", 1)
  await reel.tween(240, (t) => (aira.squash = 0.5 * (1 - t)))
  await reel.wait(240)
  await searchAndRemember(cast, from)
  stopWatching()
  mood.bored = 1
  void reel.tween(600, (t) => {
    back.copy(glow).multiplyScalar(lerp(0.2, 1, t))
    beams.side = t
  })
  await reel.wait(260)
}

async function searchAndRemember(cast: Cast, wings: number): Promise<void> {
  const { reel, house, sound } = cast
  const { aira } = house
  const walk = walker(cast)
  aira.hands = "brow"
  await reel.tween(300, (t) => {
    aira.lean = -2.4 * out(t)
    aira.yaw = -0.6 * out(t)
  })
  await reel.wait(170)
  await reel.tween(240, (t) => {
    aira.lean = lerp(-2.4, 2.4, inout(t))
    aira.yaw = lerp(-0.6, 0.6, inout(t))
  })
  await reel.wait(200)
  aira.hands = "raise"
  await reel.tween(150, (t) => {
    aira.y = hump(t) * 0.3
    aira.lean = 2.4 * (1 - t)
    aira.squash = -0.3 * hump(t)
  })
  sound.play("step", 0)
  aira.hands = "rest"
  aira.yaw = 0.6
  aira.y = 0
  await reel.tween(520, (t) => {
    aira.x = lerp(0, wings + 0.6, t * t)
    aira.lean = 3.4 * Math.min(1, t * 3)
    walk(t * 26, 1, 3.4, 5.4)
  })
}

async function pushScreen(cast: Cast, edge: number, grip: number): Promise<void> {
  const { reel, house, sound, spot } = cast
  const { aira, half } = house
  const { group } = house.main
  const walk = walker(cast)
  Object.assign(aira, { hands: "push", z: -1.05, yaw: -0.5, lean: 0, feet: planted, x: edge + grip })
  spot.power = 3.4
  spot.wants = () => ({ x: clamp(group.position.x, -half, half) * 0.75, y: 1.6, z: -1.2 })
  let squeaks = 0
  if (!reel.still)
    await reel.tween(2300, (t) => {
      const along = t < 0.8 ? inout(t / 0.8) * 1.035 : 1.035 - 0.035 * inout((t - 0.8) / 0.2)
      const last = group.position.x
      group.position.x = lerp(edge, 0, along)
      group.rotation.z = Math.sin(t * 46) * 0.004 * (1 - t)
      group.rotation.y = (last - group.position.x) * -0.5
      const heave = Math.min(1, t / 0.8)
      aira.x = group.position.x + grip
      aira.lean = -5.4 * Math.sqrt(Math.max(0, hump(heave)))
      aira.squash = 0.22 + 0.1 * Math.sin(t * 60)
      walk(heave * 40, -1, 2, 5)
      if (Math.floor(t * 26) === squeaks) return
      squeaks = Math.floor(t * 26)
      sound.play("squeak", squeaks)
    })
  group.position.x = 0
  group.rotation.set(0, 0, 0)
  Object.assign(aira, { hands: "raise", x: grip, lean: 0, squash: 0, feet: planted })
}

export async function flourish({ reel, house, sound }: Cast): Promise<void> {
  const { aira } = house
  await reel.tween(420, (t) => {
    aira.yaw = lerp(-0.5, 0, out(t))
    aira.y = hump(t) * 0.34
    aira.spin = -turnAround * inout(t)
    aira.squash = t > 0.85 ? 3 * (1 - t) : -0.15
  })
  Object.assign(aira, { spin: 0, y: 0 })
  sound.play("step", 1)
  await reel.tween(260, (t) => (aira.squash = 0.35 * (1 - t)))
  await reel.wait(500)
  await reel.tween(700, (t) => {
    aira.lean = 2.6 * inout(t)
    aira.squash = 0.34 * inout(t)
  })
}

export async function climb({ reel, house, sound }: Cast): Promise<void> {
  const { aira, screen } = house
  const roof = { x: screen.w * 0.3, y: screen.y + screen.h / 2 + 0.08, z: -1.62 }
  if (reel.still) {
    Object.assign(aira, roof)
    return
  }
  const { x, z } = aira
  await reel.tween(620, (t) => {
    aira.x = lerp(x, roof.x, t)
    aira.z = lerp(z, roof.z, t)
    aira.y = roof.y * out(t) + hump(t) * 0.7
    aira.yaw = lerp(-0.5, 0, t)
    aira.spin = turnAround * inout(t)
    aira.squash = -0.2 * hump(t)
  })
  aira.spin = 0
  sound.play("step", 0)
  await reel.tween(300, (t) => (aira.squash = 0.5 * (1 - out(t))))
}

export type ScreenGlow = { on: boolean }

export async function enterAira(cast: Cast, brisk: boolean): Promise<ScreenGlow> {
  const { reel, house } = cast
  const { aira, main, half, screen, lamps } = house
  const { group, face } = main
  const edge = half + screen.w / 2 + 1.6
  group.visible = true
  group.position.x = edge
  face.a.value = house.blank
  face.on.value = 1.5
  lamps.uScreenW.value = screen.w
  const glow: ScreenGlow = { on: true }
  reel.frame(() => {
    if (!glow.on) return false
    lamps.uScreenPos.value.set(group.position.x, screen.y, group.position.z + 0.02)
    const near = clamp(1.35 - Math.abs(group.position.x) / (half + screen.w * 0.4))
    lamps.uScreen.value.setRGB(0.86, 0.94, 1.12).multiplyScalar(1.6 * near)
    return true
  })
  Object.assign(aira, { on: true, z: 0.1, hot: 0.05, x: half + 1.2 })
  if (!reel.still && !brisk) await strollOn(cast)
  await pushScreen(cast, edge, screen.w / 2 + 0.47 * aira.s)
  return glow
}
