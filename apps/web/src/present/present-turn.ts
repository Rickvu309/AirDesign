import * as doom from "@airdesign/doom"
import { useEffect, useRef, type RefObject } from "react"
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
): void {
  const latest = useRef(shown)
  useEffect(() => {
    latest.current = shown
  })
  useEffect(() => {
    const root = stage.current
    const slide = latest.current?.(at)
    if (root === null || slide === undefined || figuresOn(slide).length === 0) return
    void loadFigures()
    const held = new Map<doom.NodeId, Held>()
    let press: {
      readonly block: doom.NodeId
      readonly x: number
      readonly y: number
      readonly from: FigurePose
    } | null = null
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
    const down = (event: PointerEvent) => {
      turned = false
      const layer = incoming()
      if (layer === null || event.button !== 0) return
      const block = figuresOn(slide).find((each) =>
        inside(drawingAt(layer, slide.view, each), event.clientX, event.clientY),
      )
      const turning = block === undefined ? undefined : hold(block)
      if (block === undefined || turning === undefined) return
      press = { block, x: event.clientX, y: event.clientY, from: turning.pose }
      root.setPointerCapture(event.pointerId)
    }
    const move = (event: PointerEvent) => {
      if (press === null) return
      const [dx, dy] = [event.clientX - press.x, event.clientY - press.y]
      if (!turned && Math.hypot(dx, dy) < pressReach) return
      turned = true
      const turning = held.get(press.block)
      if (turning === undefined) return
      turning.pose = dragged(press.from, dx, dy)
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
      const turning = held.get(press.block)
      press = null
      cancelAnimationFrame(frame)
      frame = 0
      pending = null
      if (turning !== undefined && turned) turning.live.draw(turning.pose)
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
      const turning = block === undefined ? undefined : hold(block)
      event.preventDefault()
      event.stopPropagation()
      if (turning === undefined) return
      turning.pose = stepped(turning.pose, event.key)
      turning.live.draw(turning.pose)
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
}
