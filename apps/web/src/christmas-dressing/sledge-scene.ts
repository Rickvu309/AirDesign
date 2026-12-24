import { createFigure, gravity } from "@/aira/aira-figure"
import { approach, fullTurn, limit, pull, smooth, spring, stepTime } from "@/motion/springs"
import { sledgePicture } from "@/christmas/season"
import { at, clamp, lerp, type Point } from "@/motion/motion"
import { inks, party } from "./christmas-inks-art"
import { makeCostume } from "./costume"
import { gifts } from "./gifts"
import { createSnow } from "./snow"

const { width: sceneWidth, height: sceneHeight, presentX } = sledgePicture
const floor = sceneHeight - 8
const unit = 1.62
const rest = 146
const ropeLong = rest - presentX
const boxWide = 21
const boxHigh = 16
const sledHigh = 6
const spots = [174, 194, 214] as const
const longestFrame = 0.05
const idleWait = 11_000

type Loose = { x: number; y: number; speedX: number; speedY: number; turn: number; spin: number }
type Bit = Loose & { readonly ink: string; readonly wide: number; time: number; readonly lasts: number }
type Gift = Loose & { readonly kind: number; readonly spot: number; sinks: number; down: boolean; grown: number }
type Lid = "shut" | "flying" | "away" | "falling"
type Beat = { time: number; readonly lasts: number; readonly each: (part: number) => void; readonly then?: () => void }

export function openSledge(canvas: HTMLCanvasElement, quiet: () => boolean, random: () => number = Math.random) {
  const pen = canvas.getContext("2d")
  if (pen === null) return undefined
  const ground = { left: 11, right: sceneWidth - 11, at: () => floor }
  const walk = { left: -60, right: 160, at: () => floor }
  const figure = createFigure(walk, unit)
  const costume = makeCostume()
  const snow = createSnow()
  const wobble = spring()
  const lift = spring()
  const lid: Loose = { x: 0, y: 0, speedX: 0, speedY: 0, turn: 0, spin: 0 }
  let lidIs: Lid = "shut"
  let sled = -90
  let opened = 0
  let given: Gift[] = []
  let bits: Bit[] = []
  let beats: Beat[] = []
  let ticket = 0
  let idle = 0
  let last: number | undefined
  let calmFor = 0
  let closed = false
  let looks: Point | undefined

  const dense = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = sceneWidth * dense
  canvas.height = sceneHeight * dense

  const beat = (lasts: number, each: Beat["each"], then?: () => void) => {
    beats.push({ time: 0, lasts, each, ...(then === undefined ? {} : { then }) })
    wake()
  }
  const boxTop = () => floor - sledHigh - boxHigh - lift.at

  function fall(it: Loose, dt: number) {
    it.speedY += gravity * 0.55 * dt
    Object.assign(it, { x: it.x + it.speedX * dt, y: it.y + it.speedY * dt, turn: it.turn + it.spin * dt })
  }

  function stepGift(gift: Gift, dt: number) {
    gift.grown = approach(gift.grown, 1, 9, dt)
    if (gift.down) return
    fall(gift, dt)
    if (gift.y < floor || gift.speedY < 0) return
    gift.y = floor
    if (gift.speedY < 90) {
      Object.assign(gift, { down: true, turn: 0, x: gift.spot })
      return
    }
    gift.speedY *= -0.34
    gift.speedX = (gift.spot - gift.x) / Math.max(0.05, (-2 * gift.speedY) / (gravity * 0.55))
    gift.spin = 0
    gift.turn = 0
  }

  function stepLid(dt: number) {
    if (lidIs === "flying") {
      fall(lid, dt)
      if (lid.y > sceneHeight + 20) lidIs = "away"
    }
    if (lidIs !== "falling") return
    fall(lid, dt)
    if (lid.y < boxTop()) return
    lidIs = "shut"
    wobble.speed += 5
    lift.speed -= 30
  }

  function step(dt: number) {
    figure.wishAgain()
    figure.wish.look = looks
    for (const each of [...beats]) {
      each.time += dt
      each.each(clamp(each.time / each.lasts))
      if (each.time < each.lasts) continue
      beats = beats.filter((other) => other !== each)
      each.then?.()
    }
    figure.step(dt)
    const body = figure.body()
    costume.step(dt, body)
    const before = sled
    sled = Math.min(presentX, Math.max(sled, figure.x - ropeLong))
    snow.step(dt, ground, body.feet, figure.scale())
    if (sled !== before) {
      snow.track(sled - 17 - ground.left, sled + 12 - ground.left)
      wobble.speed += Math.sin(sled * 0.42) * 0.22
    }
    pull(wobble, 0, 4.6, 0.26, dt)
    pull(lift, 0, 5, 0.3, dt)
    stepLid(dt)
    for (const gift of given) {
      stepGift(gift, dt)
      if (gift.sinks > 0) gift.sinks += dt * 46
    }
    given = given.filter(({ sinks }) => sinks < 30)
    for (const bit of bits) {
      bit.time += dt
      fall(bit, dt)
      bit.speedX = approach(bit.speedX, 0, 2.4, dt)
      bit.speedY = Math.min(bit.speedY, 74)
    }
    bits = bits.filter(({ time, lasts, y }) => time < lasts && y < floor - 2)
  }

  const calm = () =>
    beats.length === 0 &&
    bits.length === 0 &&
    (lidIs === "shut" || lidIs === "away") &&
    given.every(({ down, sinks, grown }) => down && sinks === 0 && grown > 0.995) &&
    Math.abs(wobble.speed) + Math.abs(lift.speed) < 0.05 &&
    figure.calm() &&
    costume.calm()

  function drawBox(ctx: CanvasRenderingContext2D) {
    ctx.save()
    ctx.translate(sled, floor)
    ctx.lineCap = ctx.lineJoin = "round"
    ctx.strokeStyle = inks.deep
    ctx.lineWidth = 1.8
    ctx.beginPath()
    ctx.moveTo(-17, -1.6)
    ctx.lineTo(13, -1.6)
    ctx.quadraticCurveTo(20, -1.8, 18.4, -8)
    ctx.moveTo(-9, -1.6)
    ctx.lineTo(-9, -sledHigh)
    ctx.moveTo(8, -1.6)
    ctx.lineTo(8, -sledHigh)
    ctx.moveTo(-15, -sledHigh)
    ctx.lineTo(14, -sledHigh)
    ctx.stroke()
    ctx.translate(0, -sledHigh - 0.9 - lift.at)
    ctx.rotate(wobble.at * 0.12)
    ctx.fillStyle = inks.blue
    ctx.beginPath()
    ctx.roundRect(-boxWide / 2, -boxHigh, boxWide, boxHigh, 1.6)
    ctx.fill()
    ctx.fillStyle = inks.pink
    ctx.fillRect(-2, -boxHigh, 4, boxHigh)
    if (lidIs !== "shut") {
      ctx.fillStyle = inks.deep
      ctx.fillRect(-boxWide / 2, -boxHigh, boxWide, 1.8)
    } else {
      ctx.translate(0, -boxHigh)
      drawLid(ctx)
    }
    ctx.restore()
  }

  function drawLid(ctx: CanvasRenderingContext2D) {
    ctx.strokeStyle = inks.pink
    ctx.lineWidth = 2
    for (const side of [-1, 1]) {
      ctx.beginPath()
      ctx.ellipse(side * 3.7, -6.6, 3.5, 2.1, side * -0.5, 0, fullTurn)
      ctx.stroke()
    }
    ctx.fillStyle = inks.blue
    ctx.strokeStyle = inks.deep
    ctx.lineWidth = 0.6
    ctx.beginPath()
    ctx.roundRect(-boxWide / 2 - 1.6, -4.4, boxWide + 3.2, 5, 1.5)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = inks.pink
    ctx.fillRect(-2, -4.4, 4, 5)
  }

  function drawRope(ctx: CanvasRenderingContext2D) {
    const { neck } = figure.body()
    const from = { x: sled + 18, y: floor - 7 }
    const slack = clamp(1 - Math.hypot(neck.x - from.x, neck.y - from.y) / (ropeLong - 8))
    ctx.strokeStyle = inks.rose
    ctx.lineWidth = 1.1
    ctx.beginPath()
    ctx.moveTo(from.x, from.y)
    ctx.quadraticCurveTo(lerp(from.x, neck.x, 0.5), lerp(from.y, neck.y, 0.5) + 4 + slack * 18, neck.x, neck.y)
    ctx.stroke()
  }

  function drawGift(ctx: CanvasRenderingContext2D, gift: Gift) {
    ctx.save()
    ctx.translate(gift.x, gift.y - 1.5 + gift.sinks)
    ctx.translate(0, -8)
    ctx.rotate(gift.turn)
    ctx.scale(gift.grown, gift.grown)
    ctx.translate(0, 8)
    at(gifts, gift.kind)(ctx)
    ctx.restore()
  }

  function draw() {
    if (pen === null) return
    pen.setTransform(dense, 0, 0, dense, 0, 0)
    pen.clearRect(0, 0, sceneWidth, sceneHeight)
    pen.save()
    pen.beginPath()
    pen.rect(0, -200, sceneWidth, 200 + floor + 1)
    pen.clip()
    for (const gift of given) if (gift.down) drawGift(pen, gift)
    drawRope(pen)
    drawBox(pen)
    if (lidIs === "flying" || lidIs === "falling") {
      pen.save()
      pen.translate(lid.x, lid.y)
      pen.rotate(lid.turn)
      drawLid(pen)
      pen.restore()
    }
    for (const gift of given) if (!gift.down) drawGift(pen, gift)
    figure.draw(pen, { blue: inks.blue, paper: inks.snow, hands: inks.pink })
    costume.draw(pen, figure.body())
    pen.restore()
    snow.draw(pen, ground)
    for (const { x, y, turn, wide, ink, time, lasts } of bits) {
      pen.save()
      pen.globalAlpha = clamp((lasts - time) / 0.3)
      pen.translate(x, y)
      pen.rotate(turn)
      pen.scale(1, Math.cos(turn * 1.7))
      pen.fillStyle = ink
      pen.fillRect(-wide / 2, -wide / 3, wide, wide * 0.66)
      pen.restore()
    }
  }

  function frame(now: number) {
    if (closed) return
    const dt = clamp((now - (last ?? now - 16)) / 1000, stepTime, longestFrame)
    last = now
    const steps = Math.max(1, Math.round(dt / stepTime))
    for (let index = 0; index < steps; index++) step(dt / steps)
    draw()
    ticket = 0
    calmFor = calm() ? calmFor + dt : 0
    if (calmFor < 0.1) ticket = requestAnimationFrame(frame)
    else rested()
  }

  function rested() {
    window.clearTimeout(idle)
    idle = window.setTimeout(fidget, idleWait)
  }

  function wake() {
    if (closed || ticket !== 0 || quiet()) return
    window.clearTimeout(idle)
    calmFor = 0
    last = undefined
    ticket = requestAnimationFrame(frame)
  }

  const hop = (up: number, spin = 0) => {
    if (figure.flight !== undefined) return
    beat(
      0.12,
      (part) => {
        figure.wish.crouch = 0.4 * smooth(part)
      },
      () => figure.leap({ x: figure.x, ground: walk, unit, up, spin, pose: spin === 0 ? "splay" : "tuck" }),
    )
  }

  function fidget() {
    if (closed || quiet()) return
    if (document.visibilityState !== "visible") {
      rested()
      return
    }
    const pick = Math.floor(random() * 3)
    if (pick === 0) hop(9)
    else if (pick === 1)
      beat(
        2.2,
        (part) => {
          looks = { x: figure.x + (part < 0.5 ? 60 : -60), y: figure.y - 30 }
        },
        () => {
          looks = undefined
        },
      )
    else
      beat(0.9, (part) => {
        figure.wish.tilt = Math.sin(part * fullTurn * 2) * 0.24
        figure.wish.headX = Math.sin(part * fullTurn * 2) * 0.9
      })
  }

  function newGift(still: boolean) {
    const kind = opened % gifts.length
    const spot = at(spots, opened % spots.length)
    for (const each of given) if (each.spot === spot && each.sinks === 0) each.sinks = 0.01
    if (still) given = given.filter((each) => each.spot !== spot)
    const jump = 330 + random() * 30
    const lasts = (2 * jump) / (gravity * 0.55)
    given.push({
      kind,
      spot,
      sinks: 0,
      down: still,
      grown: still ? 1 : 0.2,
      x: still ? spot : sled,
      y: still ? floor : boxTop(),
      speedX: (spot - sled) / (lasts * 1.06),
      speedY: -jump,
      turn: 0,
      spin: fullTurn / lasts,
    })
    opened++
  }

  function burst() {
    for (let index = 0; index < 26; index++) {
      const angle = -Math.PI / 2 + (random() - 0.5) * 1.5
      const speed = 130 + random() * 190
      bits.push({
        x: sled + (random() - 0.5) * 12,
        y: boxTop(),
        speedX: Math.cos(angle) * speed,
        speedY: Math.sin(angle) * speed,
        turn: random() * fullTurn,
        spin: (random() - 0.5) * 16,
        ink: at(party, index % party.length),
        wide: 2.4 + random() * 2.2,
        time: 0,
        lasts: 1 + random() * 0.7,
      })
    }
  }

  function openPresent() {
    if (lidIs !== "shut" || beats.some(({ then }) => then === pop)) return
    if (quiet()) {
      newGift(true)
      draw()
      return
    }
    beat(
      0.34,
      (part) => {
        wobble.at = Math.sin(part * 34) * 0.9 * part
        lift.at = Math.abs(Math.sin(part * 17)) * 2.4 * part
      },
      pop,
    )
  }

  function pop() {
    lidIs = "flying"
    Object.assign(lid, {
      x: sled,
      y: boxTop(),
      speedX: limit(-60 - random() * 40, 90),
      speedY: -330,
      turn: 0,
      spin: -9,
    })
    lift.speed -= 60
    burst()
    newGift(false)
    looks = { x: at(spots, (opened - 1) % spots.length), y: floor - 60 }
    hop(22, opened % 2 === 0 ? -1 : 0)
    beat(
      1.7,
      () => undefined,
      () => {
        looks = undefined
        lidIs = "falling"
        Object.assign(lid, { x: sled, y: -24, speedX: 0, speedY: 0, turn: 0, spin: 0 })
      },
    )
  }

  const place = canvas.parentElement
  function poke(event: PointerEvent) {
    const outer = canvas.getBoundingClientRect()
    const x = event.clientX - outer.left
    const y = event.clientY - outer.top
    if (quiet() || Math.abs(x - figure.x) > 18 || y < figure.head.y - 18) return
    figure.squash.speed += 9
    hop(26, 1)
  }

  function settle() {
    cancelAnimationFrame(ticket)
    window.clearTimeout(idle)
    ticket = 0
    beats = []
    bits = []
    looks = undefined
    lidIs = "shut"
    figure.x = figure.goal = rest
    figure.stand()
    sled = presentX
    for (let index = 0; index < 400; index++) step(stepTime)
    draw()
  }

  place?.addEventListener("pointerdown", poke)
  if (quiet()) settle()
  else {
    figure.x = -30
    figure.stand()
    figure.fastest = 74
    beat(
      0.25,
      () => undefined,
      () => {
        figure.goal = rest
        beat(
          (rest + 30) / 74 + 0.5,
          () => {
            figure.goal = rest
          },
          () => hop(12),
        )
      },
    )
  }

  return {
    openPresent,
    settle: () => {
      if (quiet()) settle()
      else wake()
    },
    close: () => {
      closed = true
      cancelAnimationFrame(ticket)
      window.clearTimeout(idle)
      place?.removeEventListener("pointerdown", poke)
    },
  }
}
