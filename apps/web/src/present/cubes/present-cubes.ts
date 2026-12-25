import * as doom from "@airdesign/doom"
import { loadBlocks } from "@airdesign/taste/browser"
import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react"
import { arrowOf, gestureFor } from "@/lib/gestures"
import { wayTo } from "@/present/cubes/cube-camera"
import { faded } from "@/present/cubes/cube-fade"
import { type ShownSlide, cubeFrame, cubeMark, sceneOf } from "@/present/cubes/cube-frame"
import type { CubeShow } from "@/present/cubes/cube-show"
import type { Vec } from "@/present/cubes/cube-space"

const pressReach = 4
const patience = 2500
const keyTurn = { x: 30, y: 10 }

const stillPreferred = () =>
  typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches

const figured = ({ view, slide }: ShownSlide) =>
  doom.descendantsOf(view, slide).some((node) => doom.propOf(node, "origin")?.block === "figure")

type Press = { readonly hit: Vec; x: number; y: number; at: number; turned: boolean }

export function usePresentCubes(
  stage: RefObject<HTMLElement | null>,
  at: number,
  shown: ((index: number) => ShownSlide | undefined) | undefined,
  sound: boolean,
): boolean {
  const [offered, setOffered] = useState(false)
  const wanted = useRef(sound)
  const latest = useRef(shown)
  const show = useRef<CubeShow | null>(null)
  const asked = useRef<Promise<CubeShow | null> | null>(null)
  const taken = useRef(false)
  const arrived = useRef<number | null>(null)
  const slideNow = shown?.(at)
  const mark = slideNow === undefined ? "" : cubeMark(slideNow)
  useLayoutEffect(() => {
    latest.current = shown
    wanted.current = sound
  })
  useEffect(() => show.current?.listen(sound), [sound])
  useEffect(
    () => () => {
      show.current?.end()
      show.current = null
      asked.current = null
      arrived.current = null
    },
    [],
  )
  useLayoutEffect(() => {
    const root = stage.current
    const load = () => {
      const slide = latest.current?.(at)
      if (root === null || slide === undefined) return Promise.resolve(null)
      const { w, h } = doom.deckOf(slide.view).size
      if (asked.current !== null) return asked.current
      const asking: Promise<CubeShow | null> = Promise.all([
        import("@/present/cubes/cube-show"),
        loadBlocks(["cubes"]),
      ]).then(
        ([{ cubeShow }]) => {
          const host = root.querySelector<HTMLElement>("[data-present-cubes]")
          if (host === null || asked.current !== asking) return null
          show.current = cubeShow(host, { w, h }) ?? null
          show.current?.listen(wanted.current)
          setOffered(show.current !== null && !stillPreferred() && typeof AudioContext === "function")
          return show.current
        },
        () => null,
      )
      asked.current = asking
      return asking
    }
    const slide = latest.current?.(at)
    const frame = slide === undefined ? undefined : cubeFrame(slide)
    const edited = arrived.current === at
    const way = wayTo(arrived.current ?? at, at)
    arrived.current = at
    const still = () => edited || stillPreferred()
    if (root === null || slide === undefined || frame === undefined) {
      show.current?.arrive(null, slide === undefined || still(), way)
      const next = slide === undefined ? undefined : latest.current?.(at + 1)
      if (next !== undefined && cubeFrame(next) !== undefined) void load()
      return
    }
    let open = true
    let stop = () => {}
    const start = (layer: HTMLElement) => {
      const arrival = () => ({ scene: sceneOf(slide, frame, layer), frame, layer })
      if (show.current !== null) return show.current.arrive(arrival(), still(), way)
      let late = false
      const reveal = still() ? () => {} : faded(layer, [...frame.drawn, ...frame.said], 0, 0)
      const waiting = window.setTimeout(() => {
        late = true
        reveal()
      }, patience)
      stop = () => {
        window.clearTimeout(waiting)
        reveal()
      }
      void load().then((made) => {
        if (open) made?.arrive(arrival(), late || still(), way)
        stop()
      })
    }
    const arriving = () => root.querySelector<HTMLElement>(`[data-present-incoming="${String(at + 1)}"]`)
    const ready = arriving()
    if (ready !== null) start(ready)
    else {
      const watch = new MutationObserver(() => {
        const layer = arriving()
        if (layer === null) return
        watch.disconnect()
        start(layer)
      })
      watch.observe(root, { childList: true, subtree: true })
      stop = () => watch.disconnect()
    }
    let press: Press | null = null
    const down = (event: PointerEvent) => {
      taken.current = false
      if (event.target instanceof Element && event.target.closest("[data-show-controls]") !== null) return
      const hit = event.button === 0 ? show.current?.hit(event.clientX, event.clientY) : null
      if (hit === null || hit === undefined) return
      press = { hit, x: event.clientX, y: event.clientY, at: event.timeStamp, turned: false }
      root.setPointerCapture(event.pointerId)
    }
    const move = (event: PointerEvent) => {
      if (press === null) return
      const [dx, dy] = [event.clientX - press.x, event.clientY - press.y]
      if (!press.turned) {
        if (Math.hypot(dx, dy) < pressReach) return
        press.turned = taken.current = true
        show.current?.hold()
      }
      show.current?.swing(dx, dy, (event.timeStamp - press.at) / 1000)
      Object.assign(press, { x: event.clientX, y: event.clientY, at: event.timeStamp })
    }
    const up = (event: PointerEvent) => {
      if (press === null) return
      const { turned, hit } = press
      press = null
      if (root.hasPointerCapture(event.pointerId)) root.releasePointerCapture(event.pointerId)
      if (turned) show.current?.release(stillPreferred())
      else if (event.type === "pointerup" && !stillPreferred()) {
        taken.current = true
        show.current?.burst(hit)
      }
    }
    const click = (event: MouseEvent) => {
      if (!taken.current) return
      taken.current = false
      event.stopPropagation()
      event.preventDefault()
    }
    const key = (event: KeyboardEvent) => {
      const arrow = gestureFor(event, "show") === "turn-step" ? arrowOf(event.key) : null
      if (arrow === null || show.current === null || figured(slide)) return
      event.preventDefault()
      event.stopPropagation()
      show.current.nudge(-arrow.x * keyTurn.x, arrow.y * keyTurn.y, stillPreferred())
    }
    root.style.touchAction = "none"
    root.addEventListener("pointerdown", down)
    root.addEventListener("pointermove", move)
    root.addEventListener("pointerup", up)
    root.addEventListener("pointercancel", up)
    root.addEventListener("click", click, true)
    window.addEventListener("keydown", key, true)
    return () => {
      open = false
      stop()
      root.style.touchAction = ""
      root.removeEventListener("pointerdown", down)
      root.removeEventListener("pointermove", move)
      root.removeEventListener("pointerup", up)
      root.removeEventListener("pointercancel", up)
      root.removeEventListener("click", click, true)
      window.removeEventListener("keydown", key, true)
    }
  }, [stage, at, mark])
  return offered
}
