import type { Costume } from "@/christmas/season"
import { createFigure } from "@/aira/aira-figure"
import { starPath } from "@/aira-body/shape"
import { clamp, type Point } from "@/motion/motion"
import { stepTime } from "@/motion/springs"
import type { Carried } from "./carry"
import { halt, run, still } from "./spring-loop"
import type { Placing, Tile, Wall, WallGround } from "./wall"

const span = 320
const unit = 2.05
const headAbove = unit * 15.9
const reach = { beside: 430, seat: 70 } as const
const rest = { sit: 6000, sleep: 24000 } as const
const svg = "http://www.w3.org/2000/svg"

type Dash = {
  readonly from: Point
  readonly ground: WallGround
  readonly spot: () => number
  readonly lasts: number
  readonly high: number
  time: number
  part: number
  x: number
  y: number
}
type Seat = { readonly at: () => Point & { readonly width: number }; readonly lean: () => number; x: number; y: number }

function inksOf(pen: CanvasRenderingContext2D, element: Element) {
  const styles = window.getComputedStyle(element)
  const hexOf = (token: string) => {
    pen.fillStyle = styles.getPropertyValue(token).trim()
    return String(pen.fillStyle)
  }
  return { blue: hexOf("--primary"), paper: hexOf("--background"), hands: hexOf("--aira-hands") }
}

export function startRunner(wall: Wall, home: Element | null) {
  const { root } = wall
  const canvas = document.createElement("canvas")
  canvas.setAttribute("data-wall-aira", "")
  canvas.setAttribute("aria-hidden", "true")
  const tail = document.createElementNS(svg, "svg")
  tail.setAttribute("data-wall-tail", "")
  tail.setAttribute("aria-hidden", "true")
  const tailPath = tail.appendChild(document.createElementNS(svg, "path"))
  const found = canvas.getContext("2d")
  if (!found) return undefined
  const pen = found
  root.append(tail, canvas)
  const sharp = Math.min(3, window.devicePixelRatio || 1)
  canvas.width = canvas.height = span * sharp
  const inks = inksOf(pen, root)

  const emptyGround: WallGround = {
    left: 24,
    get right() {
      return Math.min(420, root.clientWidth - 24)
    },
    at: () => 0,
  }
  const firstTile = () => {
    const { top, bottom } = wall.view()
    const tiles = wall.lines().flat()
    return tiles.find((tile) => tile.y > top + 30 && tile.y < bottom - 60) ?? tiles[0]
  }

  let on = firstTile()
  const figure = createFigure(on === undefined ? emptyGround : wall.groundOf(on), unit)
  figure.fastest = 920
  let ground = on === undefined ? emptyGround : wall.groundOf(on)
  let dash: Dash | undefined
  let seat: Seat | undefined
  let ride: { tile: Tile; x: number; y: number } | undefined
  const star = new Path2D(starPath)
  let costume: Costume | undefined
  let asleep = false
  let playful = false
  let spare = 0
  let sitting = 0
  let sleeping = 0
  let hovering = 0
  let scrolling = 0
  const streak: { x: number; y: number; age: number }[] = []

  const stand = () => {
    figure.stand()
    figure.step(stepTime)
  }
  const standOn = (next: WallGround) => {
    ground = next
    figure.ground = next
  }
  const edge = (): Point => {
    const { left, top } = root.getBoundingClientRect()
    return { x: left, y: top }
  }
  const onScreen = (x: number, y: number): Point => {
    const from = edge()
    return { x: x - from.x, y: y - from.y }
  }

  function paint() {
    const { x, y } = dash ?? figure
    const left = Math.round(x - span / 2)
    const top = Math.round(y - span / 2)
    const from = seat === undefined ? { x: 0, y: 0 } : edge()
    canvas.style.transform = `translate(${String(left + from.x)}px,${String(top + from.y)}px)`
    pen.setTransform(sharp, 0, 0, sharp, 0, 0)
    pen.clearRect(0, 0, span, span)
    pen.translate(-left, -top)
    if (dash === undefined) {
      figure.draw(pen, inks)
      costume?.draw(pen, figure.body())
      return
    }
    pen.translate(dash.x, dash.y)
    pen.rotate(dash.part * 7)
    pen.scale(3.1, 3.1)
    pen.fillStyle = inks.blue
    pen.fill(star)
  }

  function drawTail(seconds: number) {
    if (dash !== undefined) streak.push({ x: dash.x, y: dash.y, age: 0 })
    for (const dot of streak) dot.age += seconds
    while ((streak[0]?.age ?? 0) > 0.13) streak.shift()
    const last = streak.length - 1
    const over: string[] = []
    const under: string[] = []
    for (const [index, dot] of streak.entries()) {
      const before = streak[index - 1] ?? dot
      const after = streak[index + 1] ?? dot
      const long = Math.hypot(after.x - before.x, after.y - before.y) || 1
      const half = 5.2 * (index / Math.max(1, last)) * (1 - dot.age / 0.16)
      const x = (-(after.y - before.y) / long) * half
      const y = ((after.x - before.x) / long) * half
      over.push(`${(dot.x + x).toFixed(1)} ${(dot.y + y).toFixed(1)}`)
      under.unshift(`${(dot.x - x).toFixed(1)} ${(dot.y - y).toFixed(1)}`)
    }
    tailPath.setAttribute("d", last < 1 ? "" : `M${[...over, ...under].join("L")}Z`)
  }

  const follow = () => {
    ride = on === undefined || seat !== undefined ? undefined : { tile: on, x: on.move.at.x, y: on.move.at.y }
  }

  function stepDash(now: Dash, seconds: number) {
    now.time += seconds
    const part = 1 - (1 - Math.min(1, now.time / now.lasts)) ** 2.2
    const to = { x: clamp(now.spot(), now.ground.left, now.ground.right), y: now.ground.at(now.spot()) - headAbove }
    const bend = {
      x: now.from.x * 0.35 + to.x * 0.65,
      y: Math.min(now.from.y, to.y) - now.high,
    }
    const back = 1 - part
    now.part = part
    now.x = back ** 2 * now.from.x + 2 * part * back * bend.x + part ** 2 * to.x
    now.y = back ** 2 * now.from.y + 2 * part * back * bend.y + part ** 2 * to.y
    if (now.time < now.lasts) return
    dash = undefined
    standOn(now.ground)
    figure.x = to.x
    figure.unit = 0.7
    stand()
    figure.unit = unit
    figure.height.speed = -60
    figure.squash.speed += 4
    ground.press?.(figure.x, 620)
    follow()
  }

  function carryAlong(seconds: number) {
    if (seat !== undefined) {
      const at = seat.at()
      figure.shift(at.x - seat.x, at.y - seat.y)
      figure.wish.lean = clamp((at.x - seat.x) / seconds / 2600, -0.4, 0.4) + seat.lean()
      seat.x = at.x
      seat.y = at.y
      return
    }
    if (on === undefined || figure.flight !== undefined || ground.under !== undefined) return
    if (ride?.tile !== on) follow()
    if (ride === undefined) return
    const { at, speed } = on.move
    if (at.x !== ride.x || at.y !== ride.y) figure.shift(at.x - ride.x, at.y - ride.y)
    const fast = Math.hypot(speed.x, speed.y) > 160
    figure.wish.crouch = fast ? 0.4 : 0
    figure.wish.stance = fast ? 1.2 : 1
    figure.wish.lean = clamp(speed.x / 2600, -0.45, 0.45)
    ride.x = at.x
    ride.y = at.y
    if (!settled(on) || !wall.has(on)) return
    standOn(wall.rowGround(on))
    figure.goal = clamp(figure.goal, ground.left, ground.right)
  }

  function stepFigure() {
    const down = figure.feet.map(({ up }) => !up)
    figure.step(stepTime)
    costume?.step(stepTime, figure.body())
    if (figure.flight !== undefined || Math.abs(figure.speedX) <= 60) return
    for (const [index, foot] of figure.feet.entries())
      if (!foot.up && !down[index]) ground.under?.(foot.x).move.push("dip", 165)
  }

  function live(seconds: number) {
    let stepped = false
    if (dash !== undefined) stepDash(dash, seconds)
    else {
      carryAlong(seconds)
      const home = clamp(figure.x, ground.left, ground.right)
      if (on !== undefined && figure.flight === undefined && seat === undefined && wall.has(on)) {
        const tile = on
        if (Math.abs(home - figure.x) > reach.seat) send(wall.groundOf(tile), () => tile.move.at.x + tile.width / 2)
      }
      spare = Math.min(spare + seconds, 0.05)
      while (dash === undefined && spare >= stepTime) {
        stepFigure()
        spare -= stepTime
        stepped = true
      }
    }
    drawTail(seconds)
    paint()
    if (dash !== undefined || streak.length > 0 || seat !== undefined || !stepped) return true
    const quiet =
      on === undefined || Math.abs(on.move.speed.x) + Math.abs(on.move.speed.y) + Math.abs(on.move.speed.dip) < 0.5
    const there = Math.abs(clamp(figure.goal, ground.left, ground.right) - figure.x) < 2
    return !(quiet && there && figure.calm() && (costume?.calm() ?? true))
  }

  function wake() {
    window.clearTimeout(sitting)
    window.clearTimeout(sleeping)
    figure.wish.sit = false
    if (asleep) {
      asleep = false
      Object.assign(figure.wish, { pale: 0, tilt: 0, headX: 0, headY: 0 })
      figure.squash.speed -= 5
      figure.height.speed += 60
    }
    if (still()) {
      halt(live)
      dash = undefined
      streak.length = 0
      tailPath.setAttribute("d", "")
      stand()
      paint()
      return
    }
    run(live)
    sitting = window.setTimeout(() => {
      if (figure.flight !== undefined || dash !== undefined || seat !== undefined) return
      figure.wish.sit = true
      figure.wish.look = undefined
      run(live)
    }, rest.sit)
    sleeping = window.setTimeout(() => {
      if (seat !== undefined) return
      asleep = true
      figure.goal = figure.x
      Object.assign(figure.wish, {
        sit: true,
        look: undefined,
        pale: 0.4,
        tilt: 0.5,
        headX: 1.6,
        headY: 2.6,
        crouch: 0,
        lean: 0,
      })
      run(live)
    }, rest.sleep)
  }

  function send(next: WallGround, spot: () => number) {
    const from = dash === undefined ? { x: figure.head.x, y: figure.head.y } : { x: dash.x, y: dash.y }
    const far = Math.hypot(clamp(spot(), next.left, next.right) - from.x, next.at(spot()) - headAbove - from.y)
    figure.flight = undefined
    const lasts = clamp(far / 4200, 0.13, 0.24)
    dash = { from, ground: next, spot, time: 0, part: 0, lasts, high: Math.min(90, far * 0.16), ...from }
  }

  const settled = ({ move: { at, goal, speed } }: Tile) =>
    Math.abs(speed.x) < 60 && Math.abs(speed.y) < 60 && Math.abs(at.x - goal.x) + Math.abs(at.y - goal.y) < 24

  function go(tile: Tile, clientX?: number, flips = false) {
    if (seat !== undefined || !wall.has(tile)) return
    const part = clientX === undefined ? 0.5 : clamp((clientX - edge().x - tile.move.at.x) / tile.width)
    const spot = () => tile.move.at.x + tile.width * part
    const free = dash === undefined && figure.flight === undefined && !still()
    if (free && !flips && ground.under !== undefined && on?.line === tile.line) {
      on = tile
      standOn(wall.rowGround(tile))
      figure.goal = clamp(spot(), ground.left, ground.right)
      wake()
      return
    }
    if (on === tile && !flips && dash === undefined && !still()) {
      if (figure.flight !== undefined) return
      figure.goal = clamp(spot(), ground.left, ground.right)
      wake()
      return
    }
    const next = wall.groundOf(tile, flips)
    on = tile
    ride = undefined
    Object.assign(figure.wish, { crouch: 0, stance: 1, lean: 0 })
    if (still()) {
      standOn(next)
      figure.x = clamp(spot(), next.left, next.right)
      wake()
      return
    }
    const { at, goal } = tile.move
    const moving = Math.abs(goal.x - at.x) + Math.abs(goal.y - at.y) > 30
    const far = Math.hypot(spot() - figure.x, next.at(spot()) - figure.y)
    if (!flips && (dash !== undefined || moving || far > reach.beside)) send(next, spot)
    else {
      if (dash !== undefined) {
        figure.x = dash.x
        dash = undefined
        stand()
      }
      const x = flips ? goal.x + tile.width * part : spot()
      figure.leap({
        x,
        ground: next,
        unit,
        up: flips ? 74 : 30 + Math.min(70, far * 0.1),
        pose: flips ? "tuck" : "hop",
        spin: flips ? Math.sign(x - figure.x) || 1 : 0,
        pull: 2300,
      })
      ground = next
    }
    wake()
  }

  function placed(how: Placing) {
    const before = on
    if (before !== undefined && wall.has(before) && how !== "search") {
      if (how === "resize" || still()) {
        dash = undefined
        figure.flight = undefined
        standOn(wall.groundOf(before))
        figure.x = before.move.at.x + before.width / 2
        stand()
      } else if (dash === undefined && figure.flight === undefined) {
        standOn(wall.groundOf(before))
        figure.goal = figure.x
      }
      follow()
      wake()
      return
    }
    const next = how === "search" ? wall.lines()[0]?.[0] : closestTo(figure.x, figure.y)
    if (next !== undefined) {
      if (before !== undefined && wall.has(before) && dash === undefined && figure.flight === undefined) {
        if (before === next) {
          standOn(wall.groundOf(before))
          figure.goal = figure.x
          follow()
          wake()
          return
        }
        standOn(wall.groundOf(before))
      }
      on = undefined
      go(next)
      return
    }
    on = undefined
    ride = undefined
    if (still()) {
      standOn(emptyGround)
      figure.x = 60
    } else if (ground !== emptyGround) send(emptyGround, () => 60)
    wake()
    figure.wish.tilt = 0.5
  }

  function closestTo(x: number, y: number) {
    const far = ({ x: left, y: top, width }: Tile) => Math.hypot(left + width / 2 - x, top - y)
    return wall
      .lines()
      .flat()
      .reduce<Tile | undefined>((best, tile) => (best === undefined || far(tile) < far(best) ? tile : best), undefined)
  }

  function moved(event: PointerEvent) {
    if (event.pointerType === "touch" || seat !== undefined) return
    const tile = wall.tileAt(event.target)
    window.clearTimeout(hovering)
    if (tile !== undefined) {
      const { clientX } = event
      hovering = window.setTimeout(() => go(tile, clientX), on === tile ? 0 : 60)
    }
    if (figure.flight !== undefined || dash !== undefined || still()) return
    if (asleep) wake()
    figure.wish.look = onScreen(event.clientX, event.clientY)
    figure.wish.sit = false
    run(live)
  }

  function focused(event: FocusEvent) {
    if (!(event.target instanceof Element) || !event.target.matches("[data-wall-open]:focus-visible")) return
    const tile = wall.tileAt(event.target)
    if (tile !== undefined) go(tile)
  }

  function poked(event: PointerEvent) {
    if (dash !== undefined || figure.flight !== undefined || seat !== undefined || still()) return
    const { x, y } = onScreen(event.clientX, event.clientY)
    if (Math.abs(x - figure.x) > 24 || y < figure.head.y - 18 || y > ground.at(figure.x) - 1) return
    figure.leap({
      x: figure.x,
      ground,
      unit,
      up: 96,
      pose: playful ? "splay" : "tuck",
      spin: playful ? 0 : 1,
      pull: 2100,
    })
    playful = !playful
    wake()
  }

  function scrolled() {
    window.clearTimeout(hovering)
    window.clearTimeout(scrolling)
    scrolling = window.setTimeout(() => {
      const { top, bottom } = wall.view()
      if (seat !== undefined || (figure.y > top + 30 && figure.y < bottom - 60)) return
      const next = wall
        .lines()
        .flat()
        .filter((tile) => tile.y > top + 40 && tile.y + tile.height * 0.6 < bottom)
        .toSorted((a, b) => Math.abs(a.x - figure.x) - Math.abs(b.x - figure.x) || a.y - b.y)[0]
      if (next !== undefined) go(next)
    }, 140)
  }

  function typed(field: HTMLInputElement) {
    if (still()) return
    const box = field.getBoundingClientRect()
    figure.wish.look = onScreen(box.left + Math.min(box.width, field.value.length * 7), box.top)
    figure.squash.speed += 2.4
    figure.height.speed -= 26
    wake()
  }

  root.addEventListener("pointermove", moved)
  root.addEventListener("pointerdown", poked)
  root.addEventListener("focusin", focused)
  const unwatch = wall.watch(placed)

  if (on !== undefined) figure.x = on.x + on.width * 0.3
  stand()
  const mark = home?.getBoundingClientRect()
  if (mark !== undefined && mark.width > 0 && on !== undefined && !still()) {
    const tile = on
    Object.assign(figure.head, onScreen(mark.left + mark.width / 2, mark.top + mark.height / 2))
    send(wall.groundOf(tile), () => tile.move.at.x + tile.width * 0.34)
  }
  wake()
  paint()

  return {
    scrolled,
    typed,
    dress: (next: Costume | undefined) => {
      if (costume === next) return
      costume = next
      paint()
      if (!still()) run(live)
    },
    renamed: (deck: string) => {
      const tile = wall
        .lines()
        .flat()
        .find((each) => each.deck === deck)
      if (tile !== undefined && !still()) go(tile, undefined, true)
    },
    cheer: () => {
      if (still() || dash !== undefined || figure.flight !== undefined || seat !== undefined) return
      figure.leap({ x: figure.x, ground, unit, up: 34, pose: "splay", pull: 2300 })
      wake()
    },
    lifted: ({ tile, ghost, turn }: Carried) => {
      window.clearTimeout(hovering)
      const at = () => {
        const { left, top, width } = ghost.getBoundingClientRect()
        return { ...onScreen(left, top), width }
      }
      on = tile
      ride = undefined
      dash = undefined
      figure.flight = undefined
      const here = at()
      seat = { at, lean: () => (still() ? 0 : turn() * -0.014), x: here.x, y: here.y }
      standOn({
        get left() {
          return at().x + 16
        },
        get right() {
          const { x, width } = at()
          return x + width - 16
        },
        at: () => at().y,
      })
      figure.x = here.x + here.width / 2
      stand()
      canvas.setAttribute("data-riding", "")
      canvas.hidden = still()
      wake()
    },
    dropped: (tile: Tile) => {
      seat = undefined
      canvas.removeAttribute("data-riding")
      canvas.hidden = false
      figure.wish.lean = 0
      standOn(wall.groundOf(tile))
      follow()
      if (tile.held) {
        const next = wall
          .lines()
          .flat()
          .find((each) => each !== tile && each.line === tile.line)
        if (next !== undefined) go(next)
      }
      wake()
    },
    close: () => {
      for (const timer of [sitting, sleeping, hovering, scrolling]) window.clearTimeout(timer)
      halt(live)
      unwatch()
      root.removeEventListener("pointermove", moved)
      root.removeEventListener("pointerdown", poked)
      root.removeEventListener("focusin", focused)
      canvas.remove()
      tail.remove()
    },
  }
}

export type Runner = NonNullable<ReturnType<typeof startRunner>>
