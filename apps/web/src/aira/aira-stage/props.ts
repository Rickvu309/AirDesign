import { clamp, hump, lerp, mixInk, type Point } from "@/motion/motion"
import type { Ledge } from "./ledge"
import { drawBar, drawCard, layParts, slideHeight, slideWidth, type Inks, type LaidPart } from "./slide-art"
import { approach, easeOutCubic, fullTurn, pull, smooth, spring } from "@/motion/springs"

const trailLasts = 1.5
const rowOfBricks = 50

export type Look = {
  x: number
  y: number
  width: number
  height: number
  turn: number
  round: number
  ink: string
}
type Aim = Point & Partial<Omit<Look, "x" | "y">>
type Carry = {
  time: number
  readonly lasts: number
  readonly up: number
  readonly spin: number
  readonly heavy: boolean
  readonly from: Look
  readonly to: () => Aim
  readonly then: () => void
}
type Throw = {
  readonly to: () => Aim
  readonly lasts?: number
  readonly up?: number
  readonly spin?: number
  readonly wait?: number
  readonly heavy?: boolean
  readonly then?: () => void
}
type Carried = Look & { carry: Carry | undefined; part: number }
export type Brick = Carried & {
  readonly long: number
  readonly tone: string
  readonly word?: { readonly text: string; readonly width: number }
  slot?: number
  sinking?: true
  bound?: true
}
type FanCard = Carried & { readonly off: number; readonly parts: readonly LaidPart[] }
type Bit =
  | { readonly kind: "ray"; readonly angle: number; time: number; readonly lasts: number }
  | {
      readonly kind: "puff"
      x: number
      y: number
      speedX: number
      speedY: number
      readonly size: number
      time: number
      readonly lasts: number
    }
export type Landing = Point & { readonly hidden: boolean }
type ThrownSlide = {
  readonly slide: Slide
  readonly from: Point & { readonly turn: number }
  readonly target: () => Landing
  readonly then: () => void
  x: number
  y: number
  turn: number
  shown: number
  time: number
}

const throwLasts = 0.62

const createSlide = (row: number, art: number, x: number, filled: boolean) => ({
  row,
  art,
  x,
  down: spring(slideHeight + 3),
  turn: spring(),
  lean: 0,
  squash: spring(),
  lift: 0,
  faded: spring(),
  fadeTo: 0,
  sinking: false,
  parts: layParts(art, filled),
})
export type Slide = ReturnType<typeof createSlide>

export function createProps(ledge: Ledge, inks: Inks, wake: () => void) {
  const bricks: Brick[] = []
  const pile: Brick[] = []
  const leaving: Slide[] = []
  const thrown: ThrownSlide[] = []
  const bits: Bit[] = []
  const trail: (Point & { readonly time: number; readonly cut: boolean })[] = []
  let made = 0
  let now = 0
  const it = {
    slide: undefined as Slide | undefined,
    fan: undefined as FanCard[] | undefined,
    ball: undefined as Brick | undefined,
  }

  const without = <Item>(list: Item[], item: Item) => {
    const index = list.indexOf(item)
    if (index >= 0) list.splice(index, 1)
  }
  const middle = () => ledge.place.x + ledge.place.width / 2 + 4
  const pileX = () => ledge.place.x + ledge.place.width - 46

  function carry(
    it: Carried,
    { to, lasts = 0.3, up = 10, spin = 0, wait = 0, heavy = false, then = () => undefined }: Throw,
  ) {
    const { x, y, width, height, turn, round, ink } = it
    it.carry = { time: -wait, lasts, up, spin, heavy, to, then, from: { x, y, width, height, turn, round, ink } }
    wake()
  }

  function stepCarry(it: Carried, dt: number) {
    const flight = it.carry
    if (flight === undefined) return
    flight.time += dt
    if (flight.time < 0) return
    const { from, up, spin } = flight
    const part = Math.min(1, flight.time / flight.lasts)
    const eased = smooth(part)
    const to = flight.to()
    it.part = part
    it.x = lerp(from.x, to.x, part)
    it.y = lerp(from.y, to.y, flight.heavy ? part * part : part) - up * 4 * part * (1 - part)
    it.turn = lerp(from.turn, (to.turn ?? 0) + spin * fullTurn, eased)
    it.width = lerp(from.width, to.width ?? from.width, eased)
    it.height = lerp(from.height, to.height ?? from.height, eased)
    it.round = lerp(from.round, to.round ?? from.round, eased)
    if (to.ink !== undefined) it.ink = mixInk(from.ink, to.ink, eased)
    if (part < 1) return
    it.carry = undefined
    it.turn = to.turn ?? 0
    flight.then()
  }

  function pileSlot(brick: Brick): Aim {
    let x = 0
    let row = 0
    for (const each of pile) {
      if (x + each.long > rowOfBricks) {
        x = 0
        row++
      }
      if (each === brick) {
        const left = pileX() - rowOfBricks / 2 + x
        return {
          x: left + each.long / 2,
          y: ledge.base(pileX()) - 3.2 - row * 6.2,
          width: each.long,
          height: 5,
          round: 1.5,
          ink: each.tone,
        }
      }
      x += each.long + 1.5
    }
    return { x: pileX(), y: ledge.base(pileX()) - 3 }
  }

  function brick(x: number, y: number, long: number, word?: Brick["word"]): Brick {
    const tone = [inks.blue, inks.middle, inks.pale][made++ % 3] ?? inks.blue
    const base = { x, y, turn: 0, round: 1.5, ink: inks.blue, long, tone, carry: undefined, part: 0 }
    const next: Brick =
      word === undefined ? { ...base, width: long, height: 5 } : { ...base, width: word.width, height: 14, word }
    bricks.push(next)
    return next
  }

  function toPile(it: Brick, thrown: Omit<Throw, "to"> = {}) {
    delete it.slot
    pile.push(it)
    carry(it, { up: 12, ...thrown, to: () => pileSlot(it), then: () => ledge.shake(pileX(), 6) })
  }

  function take(from: Point, slot?: number): Brick {
    const taken = pile.pop() ?? brick(from.x, from.y - 4, 10)
    if (slot !== undefined) taken.slot = slot
    return taken
  }

  function sinkBricks() {
    for (const each of bricks) {
      const { x } = each
      each.sinking = true
      carry(each, {
        to: () => ({ x, y: ledge.base(x) + 8 }),
        lasts: 0.24,
        up: 3,
        then: () => without(bricks, each),
      })
    }
    pile.length = 0
    it.ball = undefined
  }

  function slotOf(slide: Slide, index: number): Aim {
    const laid = slide.parts[index]
    const foot = ledge.base(slide.x) - slide.lift
    if (laid === undefined) return { x: slide.x, y: foot }
    const { x, y, width, height, tone, round } = laid.part
    const across = x + width / 2 - slideWidth / 2
    const down = y + height / 2 - slideHeight
    const cos = Math.cos(slide.turn.at)
    const sin = Math.sin(slide.turn.at)
    return {
      x: slide.x + across * cos - down * sin,
      y: foot + across * sin + down * cos,
      width,
      height,
      round,
      turn: slide.turn.at,
      ink: inks[tone],
    }
  }

  function toSlide(slide: Slide, brick: Brick, index: number, thrown: Omit<Throw, "to"> = {}) {
    brick.slot = index
    brick.bound = true
    carry(brick, {
      lasts: 0.24,
      up: 8,
      ...thrown,
      to: () => slotOf(slide, index),
      then: () => {
        without(bricks, brick)
        const laid = slide.parts[index]
        if (laid === undefined || laid.on) return
        laid.on = true
        laid.grown.at = 0.75
        laid.grown.speed = 6
        slide.turn.speed += index % 2 === 1 ? -0.9 : 0.9
      },
    })
  }

  function finishSlide(hands: Point) {
    const { slide } = it
    it.ball = undefined
    if (slide === undefined) return
    for (const [index, laid] of slide.parts.entries()) {
      if (laid.on) continue
      const held = bricks.find((each) => each.slot === index && each.sinking !== true) ?? take(hands, index)
      toSlide(slide, held, index, { lasts: 0.2, up: 6, wait: index * 0.03 })
    }
  }

  function fillSlide(slide: Slide) {
    for (const laid of slide.parts) {
      if (!laid.on) laid.grown.at = 1
      laid.on = true
    }
    for (const each of bricks.filter(({ slot }) => slot !== undefined)) without(bricks, each)
  }

  function putAway() {
    if (it.slide === undefined) return
    it.slide.sinking = true
    leaving.push(it.slide)
    it.slide = undefined
  }

  function newSlide(row: number, art: number, filled = false) {
    putAway()
    it.slide = createSlide(row, art, middle(), filled)
    it.slide.sinking = !filled
    return it.slide
  }

  function throwSlide(target: () => Landing, then: () => void) {
    const { slide } = it
    if (slide === undefined) return
    fillSlide(slide)
    const from = { x: slide.x, y: ledge.base(slide.x) - slide.lift - slideHeight / 2, turn: slide.turn.at }
    thrown.push({ slide, from, target, then, ...from, shown: 1, time: 0 })
    it.slide = undefined
  }

  function landThrown() {
    for (const each of thrown.splice(0)) each.then()
  }

  function stepSlide(slide: Slide, dt: number) {
    const { sinking } = slide
    pull(slide.down, sinking ? slideHeight + 6 : 0, sinking ? 3.4 : 3.6, sinking ? 1 : 0.62, dt)
    pull(slide.turn, slide.lean, 5, 0.3, dt)
    pull(slide.squash, 0, 7, 0.35, dt)
    pull(slide.faded, slide.fadeTo, 1.6, 1, dt)
    for (const laid of slide.parts) if (laid.on) pull(laid.grown, 1, 6, 0.4, dt)
  }

  function stepThrown(flight: ThrownSlide, dt: number) {
    flight.time += dt
    const part = Math.min(1, flight.time / throwLasts)
    const { from } = flight
    const to = flight.target()
    const rise = clamp((from.y - to.y) * 0.1, 14, 32)
    flight.x = lerp(from.x, to.x, part ** 1.15)
    flight.y = lerp(from.y, to.y, 1 - (1 - part) ** 1.45) - rise * 4 * part * (1 - part) * (1 - part * 0.5)
    flight.turn = lerp(from.turn, -fullTurn, smooth(part))
    flight.shown = to.hidden ? 1 - clamp((part - 0.7) / 0.3) : 1
    if (part < 1) return
    without(thrown, flight)
    flight.then()
  }

  function stepBit(bit: Bit, dt: number) {
    bit.time += dt
    if (bit.time > bit.lasts) without(bits, bit)
    if (bit.kind === "ray") return
    bit.x += bit.speedX * dt
    bit.y += bit.speedY * dt
    bit.speedX = approach(bit.speedX, 0, 4, dt)
    bit.speedY = approach(bit.speedY, 0, 4, dt)
  }

  function step(dt: number) {
    now += dt
    for (const each of [...bricks]) {
      if (each.carry !== undefined) stepCarry(each, dt)
      else if (pile.includes(each)) Object.assign(each, pileSlot(each))
    }
    if (it.slide !== undefined) stepSlide(it.slide, dt)
    for (const slide of [...leaving]) {
      stepSlide(slide, dt)
      if (slide.down.at > slideHeight + 2) without(leaving, slide)
    }
    for (const flight of [...thrown]) stepThrown(flight, dt)
    for (const card of it.fan ?? []) stepCarry(card, dt)
    for (const bit of [...bits]) stepBit(bit, dt)
    while (trail[0] !== undefined && now - trail[0].time > trailLasts) trail.shift()
  }

  function drawSlide(pen: CanvasRenderingContext2D, slide: Slide) {
    pen.save()
    pen.translate(slide.x, ledge.base(slide.x) + slide.down.at - slide.lift)
    pen.rotate(slide.turn.at)
    pen.scale(1 + slide.squash.at * 0.012, 1 - slide.squash.at / slideHeight)
    drawCard(pen, slide.parts, inks, slide.faded.at)
    pen.restore()
  }

  function drawBrick(pen: CanvasRenderingContext2D, brick: Brick, font: string) {
    const { word, part, width, height } = brick
    const folded = word === undefined ? 1 : clamp((part - 0.4) / 0.5)
    pen.save()
    pen.translate(brick.x, brick.y)
    pen.rotate(brick.turn)
    if (word !== undefined && folded < 1) {
      pen.save()
      pen.globalAlpha = 1 - folded * folded
      pen.scale(lerp(1, width / word.width, folded), 1 - 0.6 * folded)
      pen.fillStyle = mixInk(inks.ink, inks.blue, smooth(clamp(part / 0.5)))
      pen.font = font
      pen.textAlign = "center"
      pen.textBaseline = "middle"
      pen.fillText(word.text, 0, 0)
      pen.restore()
    }
    if (folded > 0) {
      pen.globalAlpha = folded
      pen.fillStyle = brick.ink
      drawBar(pen, -width / 2, -height / 2, width, height, brick.round)
    }
    if (brick === it.ball) {
      pen.strokeStyle = inks.pale
      pen.lineWidth = 1.4
      pen.beginPath()
      pen.moveTo(0, 0.5 - height / 2)
      pen.lineTo(0, 0)
      pen.lineTo(width / 2 - 0.8, 1)
      pen.stroke()
    }
    pen.restore()
  }

  function drawBehind(pen: CanvasRenderingContext2D, font: string) {
    for (const slide of leaving) drawSlide(pen, slide)
    for (const card of (it.fan ?? []).toSorted((a, b) => Math.abs(b.off) - Math.abs(a.off))) {
      pen.save()
      pen.translate(card.x, card.y)
      pen.rotate(card.turn)
      pen.scale(card.width, card.width)
      drawCard(pen, card.parts, inks)
      pen.restore()
    }
    if (it.slide !== undefined) drawSlide(pen, it.slide)
    for (const each of bricks) if (each.sinking === true) drawBrick(pen, each, font)
  }

  function drawTrail(pen: CanvasRenderingContext2D) {
    pen.save()
    pen.lineCap = "round"
    pen.lineWidth = 1.5
    pen.strokeStyle = inks.middle
    for (const [index, dot] of trail.entries()) {
      const before = trail[index - 1]
      if (before === undefined || dot.cut) continue
      pen.globalAlpha = clamp((trailLasts - now + dot.time) / 0.5)
      pen.beginPath()
      pen.moveTo(before.x, ledge.top() + before.y)
      pen.lineTo(dot.x, ledge.top() + dot.y)
      pen.stroke()
    }
    pen.restore()
  }

  function drawAmong(pen: CanvasRenderingContext2D, font: string) {
    if (trail.length > 1) drawTrail(pen)
    for (const each of bricks) if (each.sinking !== true) drawBrick(pen, each, font)
  }

  function drawInFront(pen: CanvasRenderingContext2D, head: Point) {
    for (const { slide, x, y, turn, shown, time } of thrown) {
      const grown = 1 + 0.35 * hump(Math.min(1, time / throwLasts))
      pen.save()
      pen.globalAlpha = shown
      pen.translate(x, y)
      pen.rotate(turn)
      pen.scale(grown, grown)
      pen.translate(0, slideHeight / 2)
      drawCard(pen, slide.parts, inks)
      pen.restore()
    }
    for (const bit of bits) {
      const part = clamp(bit.time / bit.lasts)
      if (bit.kind === "puff") {
        pen.fillStyle = inks.pale
        pen.beginPath()
        pen.arc(bit.x, bit.y, bit.size * (1 - part * part), 0, fullTurn)
        pen.fill()
        continue
      }
      const near = 8 + 10 * easeOutCubic(part)
      const far = near + 5 * (1 - part)
      const cos = Math.cos(bit.angle)
      const sin = Math.sin(bit.angle)
      pen.strokeStyle = inks.blue
      pen.lineCap = "round"
      pen.lineWidth = 1.6 * (1 - part) + 0.3
      pen.beginPath()
      pen.moveTo(head.x + cos * near, head.y + sin * near)
      pen.lineTo(head.x + cos * far, head.y + sin * far)
      pen.stroke()
    }
  }

  const slideCalm = ({ down, turn, squash, faded, parts }: Slide) =>
    Math.abs(down.speed) + Math.abs(turn.speed) * 9 + Math.abs(squash.speed) + Math.abs(faded.speed) < 0.4 &&
    parts.every(({ grown }) => Math.abs(grown.speed) < 0.1)

  return Object.assign(it, {
    bricks,
    pile,
    thrown,
    pileX,
    carry,
    brick,
    toPile,
    take,
    drop: (each: Brick) => without(bricks, each),
    sinkBricks,
    toSlide,
    finishSlide,
    putAway,
    newSlide,
    throwSlide,
    landThrown,
    step,
    drawBehind,
    drawAmong,
    drawInFront,
    openFan: (arts: readonly number[], x: number) => {
      const half = (arts.length - 1) / 2
      const cards = arts.map((art, index): FanCard => {
        const off = index - half
        const look = { x: x + off * 12, y: ledge.top() + 30, width: 0.86, height: 1, turn: 0, round: 0 }
        return { ...look, ink: inks.blue, off, parts: layParts(art, true), carry: undefined, part: 0 }
      })
      it.fan = cards
      return cards
    },
    write: (at: Point, cut: boolean) => {
      trail.push({ ...at, time: now, cut })
    },
    rays: () => {
      for (let index = 0; index < 8; index++)
        bits.push({ kind: "ray", angle: ((index + 0.5) * fullTurn) / 8, time: 0, lasts: 0.32 })
    },
    puffs: (at: Point) => {
      for (const [speed, rise, size] of [
        [-34, 12, 2],
        [40, 18, 1.5],
        [-62, 21, 1.4],
        [66, 13, 2.2],
      ] as const)
        bits.push({
          kind: "puff",
          x: at.x + Math.sign(speed) * 9,
          y: at.y - 2,
          speedX: speed,
          speedY: -rise,
          size,
          time: 0,
          lasts: 0.34,
        })
    },
    gather: () => {
      it.fan = undefined
      it.ball = undefined
      for (const each of [...bricks])
        if (each.word === undefined && each.bound !== true && each.sinking !== true && !pile.includes(each))
          toPile(each)
    },
    recentre: () => {
      if (it.slide !== undefined) it.slide.x = middle()
    },
    clear: () => {
      for (const list of [bricks, pile, leaving, thrown, bits, trail]) list.length = 0
      it.slide = it.fan = it.ball = undefined
    },
    calm: () =>
      it.fan === undefined &&
      [leaving, thrown, bits, trail].every(({ length }) => length === 0) &&
      bricks.every((each) => each.carry === undefined) &&
      (it.slide === undefined || slideCalm(it.slide)),
  })
}

export type Props = ReturnType<typeof createProps>
