import * as doom from "@airdesign/doom"
import { useLayoutEffect, useRef, useState, type RefObject } from "react"
import { warmDraws } from "@/editing/figure-draws"
import { presentCopy } from "@/copy/present-copy"
import {
  type FigurePose,
  type LiveFigure,
  dragged,
  figureAbove,
  liveFigure,
  loadFigures,
  stepped,
} from "@/editing/figure-turn"
import { gestureFor } from "@/lib/gestures"

export type ShownSlide = { readonly view: doom.Doom; readonly slide: doom.NodeId }

type Held = { readonly live: LiveFigure; pose: FigurePose }

type Press = {
  readonly block: doom.NodeId
  readonly x: number
  readonly y: number
  to: { readonly x: number; readonly y: number }
  from: FigurePose | null
  turned: boolean
}

const pressReach = 4

function figuresOn({ view, slide }: ShownSlide): readonly doom.NodeId[] {
  return doom.descendantsOf(view, slide).flatMap((node) => (figureAbove(view, node.id) === node.id ? [node.id] : []))
}

function drawingAt(root: Element, view: doom.Doom, block: doom.NodeId): Element | null {
  const drawing = doom.descendantsOf(view, block).find((node) => doom.propOf(node, "name") === "Figure")
  return drawing === undefined ? null : root.querySelector(`[data-node="${CSS.escape(drawing.id)}"]`)
}

function inside(element: Element | null, x: number, y: number): boolean {
  const box = element?.getBoundingClientRect()
  return box !== undefined && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom
}

export function usePresentTurns(
  stage: RefObject<HTMLElement | null>,
  at: number,
  shown: ((index: number) => ShownSlide | undefined) | undefined,
): string | null {
  const [notice, setNotice] = useState<string | null>(null)
  const latest = useRef(shown)
  useLayoutEffect(() => {
    latest.current = shown
  })
  useLayoutEffect(() => {
    const root = stage.current
    const slide = latest.current?.(at)
    if (root === null || slide === undefined || figuresOn(slide).length === 0) return
    let asked: Promise<boolean> | undefined
    let open = true
    const loaded = (failure: string) => {
      if (asked !== undefined) return asked
      warmDraws()
      setNotice(presentCopy.turnLoading)
      asked = loadFigures().then((done) => {
        if (!done) asked = undefined
        if (open) setNotice(done ? null : failure)
        return done
      })
      return asked
    }
    const held = new Map<doom.NodeId, Held>()
    let press: Press | null = null
    let turned = false
    let frame = 0
    let pending: FigurePose | null = null
    const incoming = () => root.querySelector("[data-present-incoming]")
    const hold = (block: doom.NodeId): Held | undefined => {
      const kept = held.get(block)
      if (kept !== undefined) return kept
      const layer = incoming()
      const live = layer === null ? undefined : liveFigure(layer, slide.view, block)
      if (live === undefined) return undefined
      const made = { live, pose: live.start }
      held.set(block, made)
      return made
    }
    const posed = (drag: Press): Held | undefined => {
      const turning = hold(drag.block)
      if (turning === undefined) return undefined
      drag.from ??= turning.pose
      turning.pose = dragged(drag.from, drag.to.x - drag.x, drag.to.y - drag.y)
      return turning
    }
    const down = (event: PointerEvent) => {
      turned = false
      const layer = incoming()
      if (layer === null || event.button !== 0) return
      const block = figuresOn(slide).find((each) =>
        inside(drawingAt(layer, slide.view, each), event.clientX, event.clientY),
      )
      if (block === undefined) return
      const at = { x: event.clientX, y: event.clientY }
      const drag: Press = { block, ...at, to: at, from: hold(block)?.pose ?? null, turned: false }
      press = drag
      root.setPointerCapture(event.pointerId)
      if (drag.from !== null) return
      void loaded(presentCopy.turnFailed).then((done) => {
        if (!done || !open || !drag.turned || drag.from !== null) return
        const turning = posed(drag)
        turning?.live.draw(turning.pose, press === drag)
      })
    }
    const move = (event: PointerEvent) => {
      if (press === null) return
      press.to = { x: event.clientX, y: event.clientY }
      if (!press.turned && Math.hypot(press.to.x - press.x, press.to.y - press.y) < pressReach) return
      press.turned = turned = true
      const turning = posed(press)
      if (turning === undefined) return
      pending = turning.pose
      if (frame !== 0) return
      frame = requestAnimationFrame(() => {
        frame = 0
        if (pending !== null) turning.live.draw(pending, true)
        pending = null
      })
    }
    const up = (event: PointerEvent) => {
      if (press === null) return
      const drag = press
      press = null
      cancelAnimationFrame(frame)
      frame = 0
      pending = null
      const turning = held.get(drag.block)
      if (turning !== undefined && drag.turned) turning.live.draw(turning.pose)
      if (root.hasPointerCapture(event.pointerId)) root.releasePointerCapture(event.pointerId)
    }
    const click = (event: MouseEvent) => {
      if (!turned) return
      turned = false
      event.stopPropagation()
      event.preventDefault()
    }
    const key = (event: KeyboardEvent) => {
      if (gestureFor(event, "show") !== "turn-step") return
      const [block] = figuresOn(slide)
      event.preventDefault()
      event.stopPropagation()
      if (block === undefined) return
      void loaded(presentCopy.turnKeyFailed).then((done) => {
        const turning = done && open ? hold(block) : undefined
        if (turning === undefined) return
        turning.pose = stepped(turning.pose, event.key)
        turning.live.draw(turning.pose)
      })
    }
    const touch = root.style.touchAction
    root.style.touchAction = "none"
    root.addEventListener("pointerdown", down)
    root.addEventListener("pointermove", move)
    root.addEventListener("pointerup", up)
    root.addEventListener("pointercancel", up)
    root.addEventListener("click", click, true)
    window.addEventListener("keydown", key, true)
    return () => {
      open = false
      setNotice(null)
      root.style.touchAction = touch
      root.removeEventListener("pointerdown", down)
      root.removeEventListener("pointermove", move)
      root.removeEventListener("pointerup", up)
      root.removeEventListener("pointercancel", up)
      root.removeEventListener("click", click, true)
      window.removeEventListener("keydown", key, true)
      cancelAnimationFrame(frame)
      for (const { live } of held.values()) live.end()
    }
  }, [stage, at])
  return notice
}
