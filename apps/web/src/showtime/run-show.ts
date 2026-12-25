import { drawnWithoutCard, openTheatre, type Pointer } from "./house/theatre"
import { startReel, type Reel } from "./reel"
import type { Parts, ShowBoard } from "./show-state"
import type { Sound } from "./sound"
import type { Cast } from "./story/cast"
import { lightSpot } from "./story/spotlight"
import { playShow } from "./story/story"

export type Running = { hurry(on: boolean): void }

type Stage = {
  readonly host: HTMLElement
  readonly board: ShowBoard
  readonly parts: Parts
  readonly sound: Sound
  readonly signal: AbortSignal
  readonly still: boolean
  readonly pixels: number
  readonly name: string | undefined
  readonly onTopic: Cast["onTopic"]
  readonly onEnd: () => void
  readonly onBroken: () => void
}

const hurried = 3.5
const fontWait = 1_500
const warmUp = 4
const judged = 30
const longestGap = 500
const slowest = 110

export function watchPace(reel: Reel, onSlow: () => void): void {
  let seen = 0
  let spent = 0
  let last = 0
  reel.frame((_dt, _time, now) => {
    seen += 1
    if (seen > warmUp) spent += Math.min(longestGap, now - last)
    last = now
    if (spent > judged * slowest) onSlow()
    return spent <= judged * slowest && seen < warmUp + judged
  })
}

export function runShow(stage: Stage): Running | undefined {
  const { host, board, parts, sound, signal, still, pixels, name, onTopic, onEnd, onBroken } = stage
  const canvas = document.createElement("canvas")
  const context = canvas.getContext("webgl2", {
    antialias: false,
    powerPreference: "high-performance",
    failIfMajorPerformanceCaveat: true,
  })
  if (context === null || drawnWithoutCard(context)) return undefined
  canvas.setAttribute("aria-hidden", "true")
  host.prepend(canvas)
  const reel = startReel(signal, still)
  const view = { w: host.clientWidth, h: host.clientHeight }
  const pointer: Pointer = { x: 0, y: 0, moved: false }
  const family = getComputedStyle(host).fontFamily
  const house = openTheatre({ canvas, context, reel, view, pointer, pixels, family })
  window.addEventListener(
    "resize",
    () => {
      Object.assign(view, { w: host.clientWidth, h: host.clientHeight })
      house.size()
    },
    { signal },
  )
  host.addEventListener(
    "pointermove",
    ({ clientX: x, clientY: y }) => void Object.assign(pointer, { x, y, moved: true }),
    { signal },
  )
  canvas.addEventListener("webglcontextlost", onBroken, { signal })
  signal.addEventListener(
    "abort",
    () => {
      house.close()
      canvas.remove()
    },
    { once: true },
  )
  if (!still) watchPace(reel, onBroken)
  const spot = lightSpot(reel, house, pointer)
  const cast: Cast = { reel, house, board, sound, spot, parts, family, name, onTopic }
  const fonts = Promise.allSettled([800, 640].map((weight) => document.fonts.load(`${String(weight)} 60px ${family}`)))
  void Promise.race([fonts, reel.wait(fontWait)])
    .then(() => playShow(cast))
    .then(onEnd, (error: unknown) => {
      onBroken()
      throw error
    })
  return {
    hurry: (on) => {
      reel.speed = on ? hurried : 1
    },
  }
}
