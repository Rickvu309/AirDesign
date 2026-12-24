import { clamp } from "@/daydream/measure"
import { flyFrom, hazeOf, makeBody, poseOf, settleBody, settleSeat, type Body, type Push } from "@/daydream/space/body"
import { layerOf, poseTransform, type Pose } from "@/daydream/space/pose"
import { stopAt, type Clear, type Ring, type Size } from "@/daydream/space/ring"
import { pull, still } from "@/daydream/space/spring"

export type Entry = { readonly from: "caret" | "prompt"; readonly wait: number; readonly tilt: number }
type Seated = { readonly id: number; readonly seat: number; readonly entry: Entry; readonly here: boolean }
type Spot = { readonly x: number; readonly y: number }

type Hand =
  | { readonly kind: "none" }
  | { readonly kind: "spinning" }
  | { readonly kind: "carrying"; readonly id: number; readonly push: () => Push }

type Turning = { readonly kind: "loose" } | { readonly kind: "pulled"; readonly to: number }

const turnPull = { stiffness: 70, damping: 13 }
const eyePull = { stiffness: 60, damping: 14 }
const fastestTurn = 14
const longestFrame = 1 / 20

export type Space = ReturnType<typeof createSpace>

export function createSpace(world: HTMLElement, reduced: () => boolean) {
  const bodies = new Map<number, Body>()
  let stage: Size = { width: 0, height: 0 }
  let ring: Ring = { stops: [], homes: [] }
  let clear: Clear | undefined
  const turn = still()
  let turning: Turning = { kind: "pulled", to: 0 }
  let hand: Hand = { kind: "none" }
  const eye = { x: still(), y: still(), toX: 0, toY: 0 }
  let frame = 0
  let last: number | undefined

  const stopOf = (body: Body) => stopAt(ring.stops, body.seat.value + turn.value)

  function paint(body: Body, pose: Pose, haze: string) {
    const transform = poseTransform(pose, stage, { x: eye.x.value, y: eye.y.value })
    if (transform !== body.drawn) body.element.style.transform = body.drawn = transform
    const layer = layerOf(pose)
    if (body.pose === undefined || layer !== layerOf(body.pose)) body.element.style.zIndex = String(layer)
    if (pose.opacity !== body.pose?.opacity) body.element.style.opacity = pose.opacity.toFixed(3)
    if (body.veil !== null && body.veil.style.opacity !== haze) body.veil.style.opacity = haze
    body.pose = pose
  }

  function turnOn(seconds: number): boolean {
    if (hand.kind === "spinning") return true
    if (turning.kind === "pulled") return pull(turn, turning.to, turnPull, seconds, 0.002)
    turn.value += turn.speed * seconds
    turn.speed *= Math.exp(-2.1 * seconds)
    if (Math.abs(turn.speed) < 1) turning = { kind: "pulled", to: Math.round(turn.value + turn.speed * 0.3) }
    return true
  }

  function look(seconds: number): boolean {
    const watching = hand.kind !== "carrying"
    const across = pull(eye.x, watching ? eye.toX : 0, eyePull, seconds, 0.002)
    const down = pull(eye.y, watching ? eye.toY : 0, eyePull, seconds, 0.002)
    return across || down
  }

  function step(seconds: number): boolean {
    if (clear === undefined) return false
    const turned = turnOn(seconds)
    let moving = look(seconds) || turned || hand.kind !== "none"
    for (const [id, body] of bodies) {
      if (body.wait > 0) {
        body.wait -= seconds
        moving = true
        continue
      }
      moving = settleSeat(body, seconds) || moving
      const stop = stopOf(body)
      const carried = hand.kind === "carrying" && hand.id === id ? hand.push() : undefined
      const lifted = carried !== undefined || (body.hovered && hand.kind === "none")
      moving = settleBody(body, stop, carried, lifted, seconds) || moving
      paint(body, poseOf(body, stop, clear.headline), hazeOf(body, stop))
    }
    return moving
  }

  function rest() {
    cancelAnimationFrame(frame)
    frame = 0
    last = undefined
    delete world.dataset.moving
  }

  function run(now: number) {
    frame = 0
    const seconds = clamp((now - (last ?? now - 1000 / 60)) / 1000, 0, longestFrame)
    last = now
    if (step(seconds)) frame = requestAnimationFrame(run)
    else rest()
  }

  function setStill() {
    if (clear === undefined) return
    if (turning.kind === "pulled") turn.value = turning.to
    for (const body of bodies.values()) {
      body.seat.value = body.goal
      const stop = stopOf(body)
      paint(body, poseOf(body, stop, clear.headline), "0.00")
    }
  }

  function wake() {
    if (reduced()) return setStill()
    if (frame !== 0 || document.hidden) return
    world.dataset.moving = ""
    frame = requestAnimationFrame(run)
  }

  function onVisible() {
    if (document.hidden) rest()
    else wake()
  }
  document.addEventListener("visibilitychange", onVisible)

  return {
    wake,
    place(nextStage: Size, nextClear: Clear, nextRing: Ring) {
      const before = new Map([...bodies].map(([id, body]) => [id, clear === undefined ? undefined : stopOf(body)]))
      stage = nextStage
      clear = nextClear
      ring = nextRing
      if (!reduced())
        for (const [id, body] of bodies) {
          const was = before.get(id)
          if (was === undefined) continue
          const now = stopOf(body)
          body.off.x.value += was.x - now.x
          body.off.y.value += was.y - now.y
        }
      wake()
    },
    seat(seated: readonly Seated[], caret: Spot) {
      if (clear === undefined) return
      const { x, y, width, height } = clear.box
      const prompt = { x: x + width / 2, y: y + height / 2 }
      for (const { id, seat, entry, here } of seated) {
        const known = bodies.get(id)
        if (!here) bodies.delete(id)
        else if (known !== undefined) known.goal = seat
        else {
          const element = world.querySelector<HTMLElement>(`[data-slide="${String(id)}"]`)
          if (element === null) continue
          const body = makeBody(element, seat)
          bodies.set(id, body)
          if (reduced()) continue
          body.wait = entry.wait
          flyFrom(body, stopOf(body), entry.from === "caret" ? caret : prompt, entry.tilt)
          element.style.opacity = "0"
        }
      }
      const live = new Set(seated.map(({ id }) => id))
      for (const id of bodies.keys()) if (!live.has(id)) bodies.delete(id)
      wake()
    },
    home() {
      if (hand.kind === "spinning") return
      const lap = ring.stops.length || 1
      turning = { kind: "pulled", to: reduced() ? 0 : Math.round(turn.value / lap) * lap }
      turn.speed *= 0.3
    },
    ring: () => ring,
    turningFast: () => Math.abs(turn.speed) > 0.05,
    poseOf: (id: number) => bodies.get(id)?.pose,
    stopWhere(id: number) {
      const body = bodies.get(id)
      return body === undefined ? undefined : stopOf(body)
    },
    offsetOf: (id: number) => bodies.get(id)?.off,
    hover(id: number | undefined) {
      for (const [each, body] of bodies) body.hovered = each === id
      wake()
    },
    eyeTo(x: number, y: number) {
      eye.toX = clamp(x, -0.5, 0.5)
      eye.toY = clamp(y, -0.5, 0.5)
      wake()
    },
    catchTurn() {
      turn.speed = 0
      turning = { kind: "pulled", to: turn.value }
    },
    spin(by: number, speed: number) {
      hand = { kind: "spinning" }
      turn.value += by
      turn.speed = speed
      turning = { kind: "loose" }
      wake()
    },
    push(by: number) {
      turning = { kind: "loose" }
      turn.speed = clamp(turn.speed + by, -fastestTurn, fastestTurn)
      wake()
    },
    carry(id: number, push: () => Push) {
      hand = { kind: "carrying", id, push }
      wake()
    },
    letGo(speedX = 0, speedY = 0) {
      const off = hand.kind === "carrying" ? bodies.get(hand.id)?.off : undefined
      if (off !== undefined) {
        off.x.speed = clamp(speedX, -2600, 2600)
        off.y.speed = clamp(speedY, -2600, 2600)
      }
      if (hand.kind === "spinning") turn.speed = clamp(turn.speed, -fastestTurn, fastestTurn)
      if (turning.kind === "pulled") turning = { kind: "pulled", to: Math.round(turning.to) }
      else if (reduced()) turning = { kind: "pulled", to: Math.round(turn.value) }
      hand = { kind: "none" }
      wake()
    },
    stop() {
      rest()
      document.removeEventListener("visibilitychange", onVisible)
    },
  }
}
