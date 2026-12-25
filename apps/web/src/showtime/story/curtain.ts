import { showtimeCopy } from "@/copy/showtime-copy"
import { clamp, hump, inout, lerp } from "../curves"
import { slowly, type Cast } from "./cast"

const blinks = 7
const signLimit = 40

async function wakeCrowd(cast: Cast): Promise<void> {
  const { reel, house, sound } = cast
  const { mood } = house
  mood.look.set(0, 3, 13)
  if (!reel.still)
    for (let each = 0; each < blinks; each += 1) void reel.wait(each * 190).then(() => sound.play("blink"))
  await reel.tween(1700, (t) => (mood.open = t))
}

export async function lampOn(cast: Cast): Promise<void> {
  const { reel, house, sound, spot } = cast
  const { cam, lamps } = house
  lamps.uBack.value.setRGB(0.04, 0.1, 0.32)
  sound.crowd(0.35, 1.5)
  const near = cam.z
  cam.z += 1.5
  await slowly(cast, 450)
  sound.play("lamp")
  await reel.tween(90, (t) => (spot.power = 4 * t))
  if (!reel.still) {
    spot.power = 1.6
    await reel.wait(70)
  }
  spot.power = 5
  void reel.tween(5200, (t) => (cam.z = near + 1.5 - 1.5 * inout(t)))
  await slowly(cast, 1000)
}

export async function askName(cast: Cast): Promise<string> {
  const { reel, house, board, sound, spot } = cast
  const { mood, lamps } = house
  const waking = wakeCrowd(cast)
  await slowly(cast, 1150)
  board.say(showtimeCopy.soon)
  if (cast.name !== undefined) {
    await waking
    await slowly(cast, 500, 900)
    board.say()
    return cast.name
  }
  const stopWatching = reel.frame(() => {
    const { x, y } = lamps.uKeyAim.value
    mood.look.set(x * 1.2, y + 0.4, 11)
  })
  board.typed = () => {
    sound.play("type")
    mood.wide = 1
    spot.power = 6.5
    void reel.wait(150).then(() => {
      mood.wide = 0
      spot.power = 5
    })
  }
  const name = await board.ask("name")
  await waking
  stopWatching()
  board.set({ asking: undefined })
  board.say()
  return name
}

export async function openCurtain(cast: Cast, name: string): Promise<void> {
  const { reel, house, sound, spot } = cast
  const { mood, cam, lamps, cloth, beams, tall } = house
  const letters = [...name]
  let landed = 0
  house.spell(
    letters.length > signLimit ? `${letters.slice(0, signLimit - 1).join("")}…` : name,
    tall ? 5.95 : 5.08,
    ({ watt }) => {
      sound.play("letter", landed)
      landed += 1
      cam.shake = Math.max(cam.shake, 0.22)
      void reel
        .wait(330)
        .then(() => reel.tween(620, (t) => (watt.value = t < 0.25 ? (Math.sin(t * 90) > 0 ? 0.75 : 0.1) : 1)))
    },
  )
  if (reel.still) for (const { watt } of house.letters) watt.value = 1
  sound.play("curtain")
  sound.crowd(0.55)
  mood.wide = 0.8
  spot.chase = false
  house.sway = 0.7
  spot.wants = () => ({ x: 0, y: 0.1, z: -1.1 })
  void reel.tween(2600, (t) => {
    cloth.open.value = inout(clamp(t * 1.02))
    cloth.billow.value = Math.max(0, hump(t)) ** 1.5 * (1 - t * 0.4)
  })
  void reel.tween(2400, (t) => {
    lamps.uBack.value.setRGB(0.16, 0.4, 1.15).multiplyScalar(1.5 * inout(t))
    beams.side = inout(t)
  })
  const { z, aimY } = cam
  void reel.tween(3000, (t) => {
    cam.z = lerp(z, tall ? 13 : 10.9, inout(t))
    cam.aimY = lerp(aimY, tall ? 2.95 : 2.02, inout(t))
  })
  spot.power = 3.4
  await slowly(cast, 1500, 300)
  mood.wide = 0
  mood.hop = reel.still ? 0 : 0.35
  await slowly(cast, 800, 300)
  mood.hop = 0
  mood.bored = 1
}
