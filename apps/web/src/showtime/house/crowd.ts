import { Euler, InstancedMesh, Quaternion, SphereGeometry, Vector3 } from "three"
import { clamp, rand, stepSpring, toward } from "../curves"
import { furFragment, furShape, furVertex } from "./crowd-art"
import { openEyes, type Mood } from "./eyes"
import { seatFolk } from "./folk"
import { dressFolk } from "./horns"
import { perCopy, type Cam, type House } from "./set"

export function seatCrowd(house: House, cam: Cam) {
  const { paint, crowd, lite, still } = house
  const folk = seatFolk(house, cam)
  const shells = lite ? 11 : 18
  const fur = new InstancedMesh(
    new SphereGeometry(1, lite ? 26 : 36, lite ? 18 : 26),
    paint(furShape + furVertex, furFragment),
    folk.length * shells,
  )
  fur.frustumCulled = false
  crowd.add(fur)
  const guestOf = (index: number) => folk[Math.floor(index / shells)]!
  perCopy(fur, "shell", 1, (index) => [(index % shells) / (shells - 1)])
  perCopy(fur, "seed", 1, (index) => [guestOf(index).at])
  perCopy(fur, "fluff", 1, (index) => [guestOf(index).fluff])
  perCopy(fur, "hue", 3, (index) => guestOf(index).fur.toArray())
  const mood: Mood = { open: 0, wide: 0, bored: 0, stars: 0, spent: 0, hop: 0, look: new Vector3(0, 2, 12) }
  const gaze = new Vector3(0, 2, 12)
  const dress = dressFolk(house, folk)
  const eyes = openEyes(house, folk, mood)
  const turn = new Quaternion()
  const angles = new Euler()
  const at = new Vector3()
  const size = new Vector3()
  const swayed = (dt: number, time: number) => {
    for (const [index, guest] of folk.entries()) {
      const { at: own, id } = guest
      guest.nod.to = mood.stars > 0.5 ? 0.12 : 0
      const lift = still ? 0 : Math.abs(Math.sin(time * (5.4 + own * 1.6) + own * 6.3)) ** 0.8 * mood.hop
      const nod = still ? 0 : stepSpring(guest.nod, 90, 9, dt)
      const squash = still ? 0 : lift < 0.08 ? mood.hop * 0.12 : -0.05 * mood.hop
      const breath = still ? 0 : Math.sin(time * (0.9 + own * 0.5) + own * 9) * 0.012
      const drift = still ? 0 : Math.sin(time * 0.5 + own * 12) * 0.03
      angles.set(
        -nod - 0.02,
        clamp((gaze.x - guest.x) * 0.045, -0.32, 0.32),
        drift + (rand(id + 5) - 0.5) * 0.12 + Math.sin(time * 5 + own * 6) * 0.07 * mood.hop,
      )
      guest.placed.compose(
        at.set(guest.x, guest.y + lift * 0.42, guest.z),
        turn.setFromEuler(angles),
        size.set(guest.size * (1 + squash), guest.size * guest.stretch * (1 - squash + breath), guest.size),
      )
      for (let shell = 0; shell < shells; shell += 1) fur.setMatrixAt(index * shells + shell, guest.placed)
      guest.blink -= dt
      if (guest.blink < 0) guest.blink = 1.8 + rand(id + Math.floor(time * 10)) * 5
      const shut = !still && guest.blink < 0.16 ? Math.abs(guest.blink - 0.08) / 0.08 : 1
      guest.lid = clamp(mood.open * 1.7 - own * 0.7) * shut
    }
    fur.instanceMatrix.needsUpdate = true
  }
  return {
    folk,
    mood,
    eyes: eyes.eyes,
    draw(dt: number, time: number) {
      gaze.lerp(mood.look, still ? 1 : toward(7, dt))
      swayed(dt, time)
      dress()
      eyes.draw(dt, time, gaze)
    },
  }
}
