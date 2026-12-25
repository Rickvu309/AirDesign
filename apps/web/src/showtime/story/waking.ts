import { showtimeCopy, showtimeSpare } from "@/copy/showtime-copy"
import { back, clamp, inout, lerp, out, smooth } from "../curves"
import type { Framed } from "../first-slide"
import { planted } from "../house/aira"
import { draftSheets } from "../house/drafts"
import { pictureTexture } from "../house/screens"
import type { Box } from "../house/theatre"
import { slowly, type Cast, type Seconds } from "./cast"

const flight = { ms: 750, easing: "cubic-bezier(.65,0,.15,1)" }

export async function houseRises(cast: Cast, { left }: Seconds): Promise<void> {
  const { reel, house, board, sound, spot } = cast
  const { aira, cam, mood, lamps, beams, screen, tall, wings } = house
  Object.assign(mood, { spent: 0, stars: 1.1, wide: 0, hop: reel.still ? 0 : 1 })
  mood.look.set(0, 3, 8)
  sound.play("clap")
  sound.crowd(0.5)
  spot.power = 3
  lamps.uBack.value.setRGB(0.18, 0.44, 1.2).multiplyScalar(1.4)
  lamps.uScreen.value.setRGB(0.5, 0.78, 1.5).multiplyScalar(1.75)
  beams.side = 1
  aira.hands = "raise"
  aira.hot = 0.2
  spot.wants = () => ({ x: aira.x, y: aira.y + 0.5, z: aira.z })
  for (const [at, letter] of house.letters.entries()) {
    letter.watt.value = 1
    letter.swingSpeed += at % 2 === 0 ? -0.45 : 0.45
  }
  const perch = aira.y
  let lift = reel.still && tall ? screen.h * 0.52 : 0
  aira.y = perch + lift
  if (!reel.still) {
    void reel.tween(6000, (t) => (house.party.value = t * 6))
    void reel
      .wait(250)
      .then(() =>
        reel.tween(2600, (t) => {
          aira.y = perch + lift + Math.abs(Math.sin(t * Math.PI * 5)) * 0.24 * (1 - t * 0.6)
          aira.yaw = Math.sin(t * Math.PI * 4) * 0.5
          aira.feet = planted
          aira.squash = Math.cos(t * Math.PI * 10) * 0.16 * (1 - t)
        }),
      )
      .then(() => Object.assign(aira, { y: perch + lift, yaw: 0, squash: 0 }))
  }
  const before = { ...cam }
  void reel.tween(1500, (t) => {
    const along = inout(t)
    cam.x = lerp(before.x, 0, along)
    cam.y = lerp(before.y, 2.05, along)
    cam.z = lerp(before.z, tall ? 13.6 : 11.6, along)
    cam.aimY = lerp(before.aimY, tall ? 2.8 : 2.02, along)
    cam.roll = lerp(before.roll, 0, along)
  })
  if (tall) void reel.tween(700, (t) => (lift = screen.h * 0.52 * back(t)))
  await slowly(cast, 200)
  const sheets = draftSheets().map(pictureTexture)
  await Promise.all(
    wings.map(async ({ group, face }, at) => {
      const side = at === 0 ? -1 : 1
      face.a.value = sheets[at]!
      face.on.value = 0.9
      group.scale.setScalar(0.6)
      group.position.set(0, screen.y, -1.95)
      await slowly(cast, at * 170)
      group.visible = true
      sound.play("slide", at)
      await reel.tween(900, (t) => {
        const along = Math.min(1.02, back(t))
        const near = clamp((along - 0.7) / 0.3)
        group.position.set(
          side * screen.w * (tall ? 0.268 : 0.755) * along,
          screen.y + (tall ? screen.h * 0.776 * along : 0),
          -1.95 + (tall ? 0.1 : 0.95) * near,
        )
        group.rotation.y = -side * (tall ? 0.067 : 0.42) * along
        group.scale.setScalar(lerp(0.6, tall ? 0.5 : 0.62, along))
      })
    }),
  )
  board.set({ clock: { text: left > 0 ? showtimeSpare(left) : showtimeCopy.worthIt, late: false } })
  await slowly(cast, 1700, 900)
}

function eyelids(lids: SVGPathElement | null, { w, h }: { readonly w: number; readonly h: number }, open: number) {
  const middle = h * 0.52
  const reach = h * 1.25 * open * 1.6
  const [left, right] = [-w * 0.5, w * 1.5]
  const outside = `M${String(left)} ${String(-h)}H${String(right)}V${String(2 * h)}H${String(left)}Z`
  const curve = (way: number, to: number) =>
    `Q${String(w / 2)} ${String(middle + way * reach)} ${String(to)} ${String(middle)}`
  lids?.setAttribute("d", `${outside}M${String(left)} ${String(middle)}${curve(1, right)}${curve(-1, left)}Z`)
}

function layCard(card: HTMLCanvasElement, screen: Box, { picture, part }: Framed): Box {
  const box = {
    w: screen.w * part.w,
    h: screen.h * part.h,
    x: screen.x + (screen.w * (1 - part.w)) / 2,
    y: screen.y + (screen.h * (1 - part.h)) / 2,
  }
  card.width = Math.round(picture.width * part.w)
  card.height = Math.round(picture.height * part.h)
  card.getContext("2d")?.drawImage(picture, (card.width - picture.width) / 2, (card.height - picture.height) / 2)
  Object.assign(card.style, {
    left: `${String(box.x)}px`,
    top: `${String(box.y)}px`,
    width: `${String(box.w)}px`,
    height: `${String(box.h)}px`,
  })
  return box
}

export async function wakeUp(cast: Cast, slide: Framed): Promise<void> {
  const { reel, house, board, sound, spot, parts } = cast
  const { cam, screen, view, tall, main, mood } = house
  mood.hop = reel.still ? 0 : 0.4
  sound.crowd(0, 1.2)
  house.sway = 0
  board.set({ clock: undefined, asleep: true })
  const before = { ...cam }
  const lens = Math.tan(((cam.fov / 2) * Math.PI) / 180)
  const across = (screen.w * 0.5) / lens / (view.w / view.h)
  const close = main.group.position.z + Math.max(across * (tall ? 1.08 : 1.5), (screen.h / lens) * 0.62)
  await reel.tween(1500, (t) => {
    const along = inout(t)
    cam.z = lerp(before.z, close, along)
    cam.y = lerp(before.y, screen.y, along)
    cam.aimY = lerp(before.aimY, screen.y, along)
    cam.shake = 0
    const heavy = smooth(0.5, 0.72, t) * 0.6 - smooth(0.7, 0.8, t) * 0.25 + smooth(0.8, 1, t) * 0.65
    eyelids(parts.lids, view, 1 - heavy)
  })
  await reel.wait(60)
  sound.play("wake")
  spot.power = 0
  const { card } = parts
  if (card !== null) {
    layCard(card, house.screenBox(), slide)
    card.style.opacity = "1"
  }
  board.set({ scene: "morning" })
  if (!reel.still) {
    await reel.wait(360)
    if (card !== null) card.style.filter = "blur(14px)"
    await reel.tween(420, (t) => eyelids(parts.lids, view, 0.16 * out(t)))
    await reel.tween(200, (t) => eyelids(parts.lids, view, 0.16 * (1 - t)))
    await reel.wait(160)
  }
  board.say(showtimeCopy.dreaming)
  await reel.tween(760, (t) => {
    eyelids(parts.lids, view, 1.05 * inout(t))
    if (card !== null) card.style.filter = t < 1 ? `blur(${String(14 * (1 - t))}px)` : ""
  })
  board.set({ asleep: false })
  await reel.wait(900)
  board.say(showtimeCopy.dreaming, showtimeCopy.real)
  await reel.wait(1900)
  board.say()
}

const onScreen = (slide: Element): boolean => {
  const { width, height } = slide.getBoundingClientRect()
  return width > 0 && height > 0
}

export async function intoEditor(cast: Cast, { slide: id }: Framed): Promise<void> {
  const { reel, board, parts } = cast
  const { card } = parts
  const slide = [...document.querySelectorAll(`[data-slide-box="${CSS.escape(id)}"]`)].find(onScreen)
  board.set({ scene: "leaving" })
  if (card !== null && slide !== undefined && !reel.still) {
    const from = card.getBoundingClientRect()
    const to = slide.getBoundingClientRect()
    const moved = `translate(${String(to.left - from.left)}px, ${String(to.top - from.top)}px)`
    card.animate([{ transform: "none" }, { transform: `${moved} scale(${String(to.width / from.width)})` }], {
      duration: flight.ms,
      easing: flight.easing,
      fill: "forwards",
    })
  }
  await reel.wait(reel.still ? 50 : flight.ms)
  card?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: "forwards" })
  await reel.wait(240)
}
