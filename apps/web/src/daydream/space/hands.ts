import { clamp } from "@/daydream/measure"
import { nearestPlace, stopAt } from "@/daydream/space/ring"
import type { Space } from "@/daydream/space/space"

const holdMs = 190
const dragDistance = 6
const pauseMs = 90

type Press = {
  readonly pointer: number
  readonly id: number
  readonly origin: DOMRect
  readonly startX: number
  readonly startY: number
  readonly caught: boolean
  kind: "pressed" | "spinning" | "carrying"
  place: number
  hold: ReturnType<typeof setTimeout> | undefined
  x: number
  y: number
  speedX: number
  speedY: number
  at: number
}

const slideOf = (target: EventTarget | null): number | undefined => {
  const slide = target instanceof Element ? target.closest<HTMLElement>('[data-slide][data-phase="here"]') : null
  return slide === null ? undefined : Number(slide.dataset.slide)
}

type Hands = {
  readonly sky: HTMLElement
  readonly world: HTMLElement
  readonly page: HTMLElement
  readonly space: Space
  readonly reduced: () => boolean
  readonly flip: (id: number) => void
}

export function followHands({ sky, world, page, space, reduced, flip }: Hands): () => void {
  const ends = new AbortController()
  const { signal } = ends
  let press: Press | undefined
  let hovered: number | undefined

  const hover = (id: number | undefined) => {
    if (id === hovered) return
    hovered = id
    space.hover(id)
  }

  function lift(held: Press) {
    const stop = space.stopWhere(held.id)
    const off = space.offsetOf(held.id)
    if (press !== held || stop === undefined || off === undefined) return
    held.kind = "carrying"
    const gripX = held.x - stop.x - off.x.value
    const gripY = held.y - stop.y - off.y.value
    world.dataset.held = ""
    space.carry(held.id, () => ({
      x: held.x - gripX,
      y: held.y - gripY,
      speedX: held.speedX,
      speedY: held.speedY,
    }))
  }

  function onDown(event: PointerEvent) {
    const id = slideOf(event.target)
    if (event.button !== 0 || press !== undefined || id === undefined) return
    const origin = sky.getBoundingClientRect()
    const x = event.clientX - origin.left
    const y = event.clientY - origin.top
    const caught = space.turningFast()
    if (caught) space.catchTurn()
    const held: Press = {
      pointer: event.pointerId,
      id,
      origin,
      startX: x,
      startY: y,
      caught,
      kind: "pressed",
      place: 0,
      hold: undefined,
      x,
      y,
      speedX: 0,
      speedY: 0,
      at: event.timeStamp,
    }
    press = held
    sky.setPointerCapture(event.pointerId)
    if (!reduced()) held.hold = setTimeout(() => lift(held), holdMs)
  }

  function spinWith(held: Press, dx: number, dy: number, seconds: number) {
    const { stops } = space.ring()
    const here = stopAt(stops, held.place)
    const ahead = stopAt(stops, held.place + 0.04)
    const alongX = (ahead.x - here.x) / 0.04
    const alongY = (ahead.y - here.y) / 0.04
    const by = clamp((dx * alongX + dy * alongY) / Math.max(alongX ** 2 + alongY ** 2, 9000), -0.6, 0.6)
    held.place += by
    space.spin(by, by / seconds)
  }

  function onMove(event: PointerEvent) {
    const held = press
    if (held === undefined || event.pointerId !== held.pointer) return
    const seconds = Math.max(8, event.timeStamp - held.at) / 1000
    const dx = event.clientX - held.origin.left - held.x
    const dy = event.clientY - held.origin.top - held.y
    held.x += dx
    held.y += dy
    held.at = event.timeStamp
    held.speedX += (dx / seconds - held.speedX) * 0.4
    held.speedY += (dy / seconds - held.speedY) * 0.4
    if (held.kind === "pressed" && Math.hypot(held.x - held.startX, held.y - held.startY) > dragDistance) {
      clearTimeout(held.hold)
      held.kind = "spinning"
      held.place = nearestPlace(space.ring().stops, held.x, held.y)
      world.dataset.held = ""
    }
    if (held.kind === "spinning") spinWith(held, dx, dy, seconds)
  }

  function onUp(event: PointerEvent) {
    const held = press
    if (held === undefined || event.pointerId !== held.pointer) return
    press = undefined
    clearTimeout(held.hold)
    delete world.dataset.held
    if (held.kind === "pressed") {
      if (held.caught) space.letGo()
      else if (event.type === "pointerup") flip(held.id)
      return
    }
    const paused = event.timeStamp - held.at > pauseMs
    if (paused && held.kind === "spinning") space.spin(0, 0)
    space.letGo(paused ? 0 : held.speedX, paused ? 0 : held.speedY)
  }

  function onLook(event: PointerEvent) {
    if (reduced() || event.pointerType === "touch") return
    const { innerWidth, innerHeight } = window
    space.eyeTo(event.clientX / innerWidth - 0.5, event.clientY / innerHeight - 0.5)
    if (press === undefined) hover(slideOf(event.target))
  }

  function onWheel(event: WheelEvent) {
    if (!reduced()) space.push((event.deltaY + event.deltaX) * 0.006)
  }

  sky.addEventListener("mousedown", (event) => event.preventDefault(), { signal })
  sky.addEventListener("pointerdown", onDown, { signal })
  sky.addEventListener("pointermove", onMove, { signal })
  sky.addEventListener("pointerup", onUp, { signal })
  sky.addEventListener("pointercancel", onUp, { signal })
  sky.addEventListener("wheel", onWheel, { signal, passive: true })
  page.addEventListener("pointermove", onLook, { signal, passive: true })
  page.addEventListener("pointerleave", () => hover(undefined), { signal })
  return () => {
    clearTimeout(press?.hold)
    ends.abort()
  }
}
