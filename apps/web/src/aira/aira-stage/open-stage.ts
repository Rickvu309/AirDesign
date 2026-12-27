import type { Costume } from "@/christmas/season"
import { clamp } from "@/motion/motion"
import { createActs } from "./acts"
import { createBuildActs } from "./build-acts"
import { createFigure } from "./figure"
import { createHolds, type Holds } from "./holds"
import { createLedge } from "./ledge"
import { createProps, type Props, type Slide } from "./props"
import { cuesBetween, activeRow, isWorking, type Cue, type Scene } from "./scene"
import { slideKinds } from "./slide-art"
import { stepTime } from "@/motion/springs"
import { readStage } from "./stage-dom"
import { atHome, createMoves, homeFeet, onLedge, type Act, type TypedWord, type World } from "./stage-world"

const longestFrame = 0.05
const firstFrame = 16
const restBefore = 0.08
const stillSteps = 500
const fanMost = 5
const unplanned = -1
const cornerRoom = 9
type Playing = Cue["act"] | "poked" | "none"

export function openStage(canvas: HTMLCanvasElement, panel: HTMLElement, first: Scene, quiet: () => boolean) {
  const pen = canvas.getContext("2d")
  if (!pen) return undefined
  const dom = readStage(canvas, pen, panel)
  const inks = dom.inks()
  const ledge = createLedge((x) => props.puffs({ x, y: ledge.top() }))
  const props: Props = createProps(ledge, inks, () => wake())
  const home = { left: 0, right: 0, y: 0, at: () => home.y, hidden: true }
  const figure = createFigure(home, atHome)
  const time = { now: 0, asleepUntil: 0 }
  const said = { caret: 60, at: -9, requests: 0 }
  const world: World = {
    figure,
    ledge,
    props,
    home,
    time,
    said,
    still: { hold: () => undefined, side: -1 },
    hideHint: dom.hideHint,
    landing: (row) => dom.landing(row, { x: figure.x, y: ledge.top() }),
    landed: (row) => dom.landed(row),
    doneRows: () => scene.rows.flatMap(({ state }, row) => (state === "done" ? [row] : [])),
  }
  const moves = createMoves(world)
  const holds = createHolds(world, moves, quiet)
  const acts = createActs(world, moves, holds)
  const building = createBuildActs(world, moves, holds)

  let scene = first
  let act: Act | undefined
  let playing: Playing = "none"
  let waiting: Cue | undefined
  let after: (() => void) | undefined
  let typed: { readonly text: string; readonly words: readonly TypedWord[] } = { text: "", words: [] }
  let placed = false
  let size = { width: 0, height: 0 }
  let font = dom.font()
  let ticket = 0
  let timer = 0
  let last: number | undefined
  let calmFor = 0
  let pokes = { times: 0, at: -9 }
  let closed = false
  let costume: Costume | undefined
  const snowy = {
    get left() {
      return ledge.place.x + cornerRoom
    },
    get right() {
      return ledge.place.x + ledge.place.width - cornerRoom
    },
    at: ledge.ground.at,
  }

  function draw() {
    if (pen === null) return
    const top = ledge.top()
    pen.clearRect(0, 0, size.width, size.height)
    ledge.draw(pen, inks.paper)
    const below = home.hidden && (figure.ground === home || figure.flight?.ground === home)
    const above = (each: () => void) => {
      pen.save()
      pen.beginPath()
      pen.rect(0, 0, size.width, top + 1.5)
      pen.clip()
      each()
      pen.restore()
    }
    above(() => props.drawBehind(pen, font))
    props.drawAmong(pen, font)
    const drawFigure = () => {
      figure.draw(pen, inks)
      costume?.draw(pen, figure.body())
    }
    const seated = figure.wish.sit && figure.flight === undefined
    if (seated) costume?.drawSnow(pen, snowy)
    if (below) above(drawFigure)
    else drawFigure()
    if (!seated) costume?.drawSnow(pen, snowy)
    props.drawInFront(pen, figure.head)
  }

  function tick(dt: number) {
    time.now += dt
    figure.wishAgain()
    world.still.hold()
    const running = act
    if (running?.next().done === true && act === running) {
      act = undefined
      playing = "none"
      building.offTheSlide()
      const next = waiting
      const then = after
      waiting = after = undefined
      if (next !== undefined) play(next)
      else then?.()
    }
    figure.step(dt)
    costume?.step(dt, figure.body(), snowy)
    ledge.step(dt)
    props.step(dt)
  }

  const calm = () =>
    figure.calm() &&
    (costume?.calm() ?? true) &&
    ledge.calm() &&
    props.calm() &&
    (act === undefined || time.asleepUntil > time.now + 0.1)

  function frame(at: number) {
    if (closed || !placed) return
    const dt = clamp((at - (last ?? at - firstFrame)) / 1000, stepTime, longestFrame)
    last = at
    const steps = Math.max(1, Math.round(dt / stepTime))
    for (let step = 0; step < steps; step++) tick(dt / steps)
    draw()
    ticket = 0
    calmFor = calm() ? calmFor + dt : 0
    if (calmFor <= restBefore) {
      ticket = window.requestAnimationFrame(frame)
      return
    }
    calmFor = 0
    if (act === undefined) return
    const until = time.asleepUntil
    timer = window.setTimeout(
      () => {
        time.now = until
        wake()
      },
      (until - time.now) * 1000,
    )
  }

  function pause() {
    window.cancelAnimationFrame(ticket)
    window.clearTimeout(timer)
    ticket = 0
  }

  function wake() {
    window.clearTimeout(timer)
    if (ticket !== 0 || closed || !placed || quiet()) return
    last = undefined
    ticket = window.requestAnimationFrame(frame)
  }

  function begin(name: Playing, next: Act) {
    const sitting = figure.wish.sit && figure.flight === undefined
    act?.return(undefined)
    act = undefined
    props.gather()
    dom.hideHint(false)
    time.asleepUntil = 0
    figure.backward = false
    figure.effort = 0
    figure.goal = figure.x
    after = waiting = undefined
    if (sitting && name !== "poked")
      figure.leap({ x: figure.x, ground: figure.ground, unit: figure.unit, up: 9, pose: "tuck" })
    building.offTheSlide()
    playing = name
    act = next
    wake()
  }

  const artOf = (row: number) => (row === unplanned ? said.requests : row) % slideKinds

  function workOn(slide: Slide) {
    slide.fadeTo = 0
    if (playing === "work") return
    const whole = slide.parts.every(({ on }) => on)
    begin("work", whole ? building.tend() : building.build(slide))
  }

  function startWork(cue: Extract<Cue, { act: "work" | "check" }>) {
    const { slide } = props
    if (cue.act === "check") {
      if (slide?.row !== cue.row) props.newSlide(cue.row, artOf(cue.row), true)
      else {
        props.finishSlide(figure.head)
        slide.sinking = false
        slide.fadeTo = 0
      }
      if (props.slide !== undefined) begin("check", building.check(props.slide))
      return
    }
    if (slide?.row === cue.row) {
      workOn(slide)
      return
    }
    begin("work", building.build(props.newSlide(cue.row, artOf(cue.row))))
  }

  function sendSlide(row: number, isLast: boolean) {
    const { slide } = props
    if (slide?.row !== row) {
      dom.landed(row)
      return
    }
    props.finishSlide(figure.head)
    begin("send", building.send(slide, isLast))
    after = () => play({ act: "think" })
  }

  function* finale(): Act {
    const rows = world.doneRows().slice(-fanMost)
    const arts = rows.length > 0 ? rows.map(artOf) : props.slide === undefined ? [] : [props.slide.art]
    props.putAway()
    for (const [index, row] of rows.entries()) dom.landed(row, index * 60)
    if (arts.length > 0) yield* building.celebrate(arts)
    else yield* acts.flip()
    yield* acts.sit()
  }

  function send(text: string) {
    said.requests++
    props.sinkBricks()
    props.putAway()
    const { words } = typed.text.trim() === text ? typed : dom.typed(text)
    said.caret = dom.typed("").caret
    typed = { text: "", words: [] }
    if (words.length === 0) {
      begin("think", acts.think())
      return
    }
    begin("catch", acts.takeWords(words))
    after = () => play({ act: "think" })
  }

  function type() {
    const read = dom.typed(scene.draft)
    said.caret = read.caret
    said.at = time.now
    if (scene.draft !== "") typed = { text: scene.draft, words: read.words }
    if (scene.mood === "home" && scene.draft === "" && !home.hidden && figure.ground !== home) {
      begin("hello", acts.hello())
      return
    }
    if (scene.mood === "ask") {
      wake()
      return
    }
    if (figure.ground === home && (home.hidden || scene.draft === "")) return
    if (/\s$/.test(scene.draft)) {
      figure.head.speedY += 46
      figure.quarters++
    }
    if (scene.mood === "failed") props.putAway()
    if (playing !== "type") begin("type", acts.follow())
    else wake()
  }

  function end(how: "done" | "stopped" | "failed") {
    props.landThrown()
    props.sinkBricks()
    if (how === "done") begin(how, finale())
    if (how === "stopped") {
      props.putAway()
      begin(how, acts.stopped())
    }
    if (how === "failed") {
      if (props.slide !== undefined) {
        props.slide.sinking = false
        props.slide.lean = -0.1
        props.slide.fadeTo = 1
      }
      begin(how, acts.failed())
    }
  }

  const busyHands = () => playing === "send" || playing === "catch"

  function play(cue: Cue) {
    switch (cue.act) {
      case "settle":
        settle()
        return
      case "hello":
        props.clear()
        begin("hello", acts.hello())
        return
      case "type":
        type()
        return
      case "catch":
        send(cue.text)
        return
      case "send":
        sendSlide(cue.row, cue.last)
        return
      case "work":
      case "check":
        if (busyHands()) waiting = cue
        else startWork(cue)
        return
      case "think":
      case "write":
        if (busyHands()) waiting = cue
        else if (props.slide !== undefined) workOn(props.slide)
        else if (cue.act === "write") begin("write", acts.write())
        else begin("think", acts.think())
        return
      case "ask":
        begin("ask", acts.ask())
        return
      case "lost":
        begin("lost", acts.lost())
        return
      case "done":
      case "stopped":
      case "failed":
        end(cue.act)
    }
  }

  function pose(): { readonly hold: keyof Holds; readonly x: number } {
    const left = ledge.place.x
    switch (scene.mood) {
      case "home":
        return { hold: "ready", x: home.left }
      case "think":
      case "write":
        return { hold: scene.mood, x: left + 150 }
      case "work":
        return { hold: "tend", x: left + 236 }
      case "check":
        return { hold: "check", x: left + 246 }
      case "ask":
        return { hold: "ask", x: said.caret + 22 }
      case "done":
        return { hold: "sit", x: left + 180 }
      case "failed":
        return { hold: "failed", x: left + 226 }
      default:
        return { hold: scene.mood, x: left + 180 }
    }
  }

  function settle() {
    act?.return(undefined)
    act = waiting = after = undefined
    playing = "none"
    props.clear()
    dom.hideHint(false)
    said.caret = dom.typed(scene.draft).caret
    const atHomeNow = scene.mood === "home"
    const { hold, x } = pose()
    figure.ground = atHomeNow ? home : ledge.ground
    figure.unit = atHomeNow ? atHome : onLedge
    figure.x = clamp(x, figure.ground.left, figure.ground.right)
    figure.effort = 0
    figure.backward = false
    figure.stand()
    if (scene.mood === "work" || scene.mood === "check") {
      const row = activeRow(scene)
      const slide = props.newSlide(row, artOf(row), true)
      slide.down.at = 0
    }
    world.still.side = -1
    world.still.hold = holds[hold]
    for (let step = 0; step < stillSteps; step++) {
      figure.goal = figure.x
      tick(stepTime)
    }
    draw()
    if (quiet()) {
      pause()
      return
    }
    if (isWorking(scene)) {
      const cue = cuesBetween({ ...scene, mood: "stopped" }, scene).at(-1)
      if (cue !== undefined) play(cue)
    } else if (atHomeNow) begin("hello", acts.hello())
  }

  function measure() {
    const next = dom.resize()
    const front = dom.front()
    if (next.width === 0 || next.height === 0 || front === undefined) {
      placed = false
      pause()
      return
    }
    size = next
    font = dom.font()
    const slot = dom.home()
    const leavesHome = slot === undefined && placed && !home.hidden && figure.ground === home
    const homeWas = { x: home.left, y: home.y }
    if (!leavesHome) {
      home.hidden = slot === undefined
      home.left = home.right = slot === undefined ? front.x + front.width / 2 : slot.x + slot.width / 2
      home.y = slot === undefined ? front.y + 46 : slot.y + homeFeet * atHome
    }
    const frontWas = ledge.goal()
    const still = next.changed || !placed || quiet()
    const fell = ledge.moveTo(front, still)
    if (!placed) {
      placed = true
      settle()
      return
    }
    if (fell > 0 && figure.flight === undefined && figure.ground === ledge.ground) figure.fall(ledge.ground, fell)
    const homeMoved = homeWas.x !== home.left || homeWas.y !== home.y
    if (!next.changed && !homeMoved && frontWas === ledge.goal()) return
    if (quiet()) {
      settle()
      return
    }
    if (figure.flight === undefined) {
      if (figure.ground === home) figure.shift(home.left - homeWas.x, home.y - homeWas.y)
      else if (next.changed) {
        const { left, right } = figure.ground
        figure.shift(clamp(figure.x, left, right) - figure.x, ledge.goal() - frontWas)
      }
    }
    if (next.changed) props.recentre()
    if (next.changed || homeMoved) draw()
    wake()
  }

  function show(next: Scene) {
    const before = scene
    scene = next
    const cues = cuesBetween(before, next)
    const typingOnly = placed && cues.length === 1 && cues[0]?.act === "type"
    if (!typingOnly) measure()
    if (!placed) return
    if (quiet()) {
      if (cues.length > 0) settle()
      return
    }
    for (const cue of cues) play(cue)
  }

  function poke({ clientX, clientY, target }: PointerEvent) {
    if (!placed || quiet() || (target instanceof Element && target.closest("button, textarea, a, input") !== null))
      return
    if (figure.ground === home && home.hidden) return
    const outer = panel.getBoundingClientRect()
    const x = clientX - outer.left
    const y = clientY - outer.top
    if (Math.hypot(x - figure.x, y - (figure.y + figure.head.y) / 2) > 13 * figure.scale()) return
    pokes = { times: time.now - pokes.at < 1.6 ? Math.min(pokes.times + 1, 3) : 1, at: time.now }
    const away = Math.sign(figure.x - x) || 1
    figure.squash.speed += 9
    figure.head.speedX += away * 110
    if (isWorking(scene) || figure.flight !== undefined) {
      figure.height.speed -= 50
      wake()
      return
    }
    const sits = world.still.hold
    begin("poked", acts.poked(pokes.times, away))
    world.still.hold = holds.ready
    if (sits === holds.sit) after = () => begin("done", acts.sit())
    if (sits === holds.failed) after = () => begin("failed", acts.failed())
  }

  const followHome = () => {
    if (figure.ground === home) measure()
  }
  panel.addEventListener("pointerdown", poke)
  panel.addEventListener("scroll", followHome, { capture: true, passive: true })
  measure()
  return {
    show,
    measure,
    dress: (next: Costume | undefined) => {
      costume = next
      if (!placed) return
      if (quiet()) settle()
      else {
        draw()
        wake()
      }
    },
    settle: () => {
      if (placed) settle()
    },
    close: () => {
      closed = true
      pause()
      panel.removeEventListener("pointerdown", poke)
      panel.removeEventListener("scroll", followHome, { capture: true })
      ledge.uncover()
      dom.hideHint(false)
    },
  }
}
