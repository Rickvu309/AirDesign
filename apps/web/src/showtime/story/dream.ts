import { back, clamp, hump, inout, lerp, out, smooth } from "../curves"
import type { Framed } from "../first-slide"
import { planted } from "../house/aira"
import { pictureTexture } from "../house/screens"
import { perchOf, slowly, type Cast } from "./cast"
import type { ScreenGlow } from "./entrance"
import type { Asked } from "./question"

const turnAround = Math.PI * 2
const longestWait = 9_000

export async function lightsOut(cast: Cast, { picture }: Asked, glow: ScreenGlow): Promise<void> {
  const { reel, house, board, sound, spot } = cast
  const { aira, cam, lamps, mood, main, beams, screen, tall } = house
  await slowly(cast, 160)
  sound.play("out")
  sound.crowd(0, 0.1)
  board.set({ asking: undefined, clock: undefined, cough: undefined })
  glow.on = false
  lamps.uScreenPos.value.set(0, screen.y, main.group.position.z + 0.02)
  main.face.a.value = pictureTexture(picture)
  main.face.on.value = 0
  main.face.wipe.value = 0
  main.face.ink.value = 1.3
  lamps.uScreen.value.setRGB(0.05, 0.08, 0.16)
  lamps.uBack.value.multiplyScalar(0.06)
  beams.side = 0
  spot.power = 0
  spot.wants = undefined
  for (const { watt } of house.letters) watt.value = 0
  cam.shake = reel.still ? 0 : 0.7
  Object.assign(mood, { bored: 0, wide: 1 })
  mood.look.set(0, 2, 11)
  Object.assign(aira, { lean: 0, squash: 0, yaw: 0 })
  const { z } = cam
  void reel.tween(5200, (t) => (cam.z = lerp(z, z - (tall ? 0.6 : 0.9), inout(t))))
  await slowly(cast, 900, 500)
}

async function tapFoot({ reel, house, sound }: Cast, step: number): Promise<void> {
  const { aira } = house
  aira.lean = -0.6
  await reel.tween(140, (t) => (aira.feet = [0, 0, 0, hump(t) * 3.4]))
  sound.play("tap", step)
  await reel.tween(90, (t) => (aira.hot = lerp(1.5, 1.05, t)))
}

export async function haveIdea(cast: Cast, drawn: Promise<Framed | undefined>): Promise<Framed | undefined> {
  const { reel, house, sound } = cast
  const { aira, cam, mood } = house
  mood.wide = 0
  mood.look.set(aira.x * 0.9, 1.3, 6)
  sound.play("spark")
  aira.hands = "think"
  await reel.tween(460, (t) => {
    aira.hot = 1.05 * back(t)
    aira.squash = 0.4 * hump(t)
  })
  await slowly(cast, 120)
  const from = { x: aira.x, y: aira.y, z: aira.z }
  aira.hands = "rest"
  if (reel.still) Object.assign(aira, { x: 0, y: 0, z: 0.35 })
  else {
    await reel.tween(230, (t) => (aira.squash = 0.75 * out(t)))
    await reel.tween(620, (t) => {
      aira.x = lerp(from.x, 0, t)
      aira.z = lerp(from.z, 0.35, t)
      aira.y = lerp(from.y, 0, t * t) + hump(t) * 1.05
      aira.squash = -0.3 * hump(t)
      aira.spin = turnAround * inout(t)
      mood.look.set(aira.x, 1 + aira.y, 5)
    })
    Object.assign(aira, { spin: 0, y: 0 })
    cam.shake = 0.18
    sound.play("step", 0)
    await reel.tween(240, (t) => (aira.squash = 0.6 * (1 - out(t))))
    await reel.wait(90)
  }
  let settled = false
  let slide: Framed | undefined
  void drawn
    .catch(() => undefined)
    .then((made) => {
      slide = made
      settled = true
    })
  let waited = 0
  reel.frame((dt) => {
    waited += (dt * 1000) / reel.speed
    return !settled && waited < longestWait
  })
  for (let taps = 0; taps < 3 || (!settled && waited < longestWait); taps += 1)
    await (reel.still ? reel.wait(100) : tapFoot(cast, taps % 3))
  aira.lean = 0
  return slide
}

function showSlide(cast: Cast, { picture }: Framed): void {
  const { face } = cast.house.main
  face.ink.value = 0
  face.a.value = pictureTexture(picture)
  face.on.value = 1
  face.wipe.value = 1
}

export async function starsBecomeSlide(cast: Cast, slide: Framed, { sparks }: Asked): Promise<void> {
  const { reel, house, sound } = cast
  const { aira, cam, mood, lamps, main } = house
  aira.hands = "raise"
  if (reel.still) {
    mood.stars = 1
    await reel.wait(700)
    showSlide(cast, slide)
    Object.assign(aira, perchOf(house))
    return
  }
  const swarm = house.release(slide.picture, sparks)
  const before = { ...cam }
  let flying = false
  sound.play("swell")
  void gather(cast).then(() => (flying = true))
  void reel.wait(1420).then(() => reel.tween(600, (t) => (mood.spent = t)))
  await reel.wait(1380)
  const top = perchOf(house)
  const { heart, go } = swarm
  const [fromX, fromZ] = [aira.x, aira.z]
  const middle = heart.y - 0.78 * aira.s
  let landed = false
  reel.frame((_, time) => {
    if (landed) return false
    if (!flying) return true
    const up = smooth(0.04, 0.42, go.value)
    const home = smooth(0.66, 0.86, go.value)
    const drop = clamp((go.value - 0.86) / 0.085)
    const loose = 1 - drop
    aira.x = lerp(lerp(fromX, heart.x, up), top.x, home)
    aira.z = lerp(lerp(fromZ, heart.z, up), top.z, home)
    aira.y = lerp(lerp(0.75, middle, up) + Math.sin(time * 3) * 0.05, top.y + 0.5, home) - 0.5 * drop * drop
    aira.spin = turnAround * (3 * smooth(0.02, 0.44, go.value) + smooth(0.64, 0.9, go.value))
    aira.hot = 1.05 + 0.35 * smooth(0.3, 0.5, go.value)
    aira.squash = -0.2 * loose
    aira.feet = [-2.4 * loose, 1.4 * loose, 2.4 * loose, 1.4 * loose]
    return true
  })
  const land = () => {
    landed = true
    sound.play("land")
    cam.shake = 1.1
    Object.assign(aira, { ...top, feet: planted, spin: 0 })
    void reel.tween(420, (t) => (aira.squash = 0.95 * (1 - back(t))))
    showSlide(cast, slide)
    void reel.tween(420, (t) => (swarm.fade.value = 1 - out(t)))
    void reel.tween(900, (t) => {
      const left = (1 - t) ** 3
      main.face.on.value = 1 + 0.7 * left
      main.face.wob.value = (1 - t) ** 2
      house.bloom.value = 0.55 + 0.8 * left
    })
  }
  await reel.tween(4300, (t) => {
    go.value = t
    const lift = smooth(0.04, 0.4, t)
    const home = smooth(0.64, 0.92, t)
    const glow = Math.max(0, hump(clamp(t * 1.2))) ** 0.7
    cam.x = before.x + hump(lift) * 0.4
    cam.y = before.y + lift * 0.4 - home * 0.35
    cam.z = before.z + lift * 1.7 - home * 1.6
    cam.aimY = before.aimY + lift * 0.62 - home * 0.4
    cam.roll = hump(lift) * 0.03 - hump(home) * 0.025
    lamps.uBack.value.setRGB(0.12, 0.34, 1.05).multiplyScalar(0.1 + 0.6 * glow)
    lamps.uScreen.value.setRGB(0.35, 0.6, 1.3).multiplyScalar(0.12 + home * 1.7)
    if (!landed) main.face.ink.value = 1.3 * (1 - smooth(0.02, 0.16, t)) + 0.0002
    house.stir.value = t * 1.4
    if (t > 0.945 && !landed) land()
  })
  await reel.wait(420)
  swarm.end()
}

async function gather({ reel, house, sound }: Cast): Promise<void> {
  const { aira, mood } = house
  let sparks = 0
  await reel.tween(1000, (t) => {
    mood.stars = t * 1.05
    aira.squash = 0.7 * smooth(0.75, 1, t)
    if (Math.floor(t * 12) === sparks) return
    sparks = Math.floor(t * 12)
    sound.play("spark", sparks)
  })
  await reel.wait(380)
  await reel.tween(260, (t) => {
    aira.squash = lerp(0.7, -0.35, out(t))
    aira.y = 0.75 * out(t)
    aira.feet = [-3.4 * t, 2 * t, 3.4 * t, 2 * t]
  })
}
