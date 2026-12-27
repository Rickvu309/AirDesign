import * as doom from "@airdesign/doom"
import { arrowOf, gestureFor, releases } from "@/lib/gestures"
import { useEffect, useRef } from "react"
import { zoomKey, type ZoomKey } from "@/editing/canvas-zoom"
import { editorOwnsKey } from "./editor-key-ownership"
import { intentWrites, removeIntents } from "../deck-session/index"
import { moveWrites } from "../canvas-gestures/index"
import { arranged, markCopy, pastedLayers } from "../canvas-gestures/index"
import { rebased } from "../canvas-gestures/index"
import { endTurn, startTurn, turnBy, type Turning } from "../canvas-gestures/index"
import { figureAbove } from "@/editing/figure-turn"
import { allIn, noSelection, steppedIn, steppedOut, type Selection } from "../deck-session/index"
import type { SlideGeometry } from "@/editing/slide-geometry"
import type { Tool } from "../canvas-gestures/index"
import type { EditorClient } from "../deck-session/index"
import { composing, typing } from "@/lib/composing"

type KeyArgs = {
  readonly client: EditorClient
  readonly view: doom.Doom
  readonly geometry: SlideGeometry
  readonly measure: doom.Measure | null
  readonly selection: Selection
  readonly slide: doom.NodeId
  readonly onSelection: (next: Selection) => void
  readonly onTool: (tool: Tool) => void
  readonly onZoom: (key: ZoomKey) => void
  readonly onSpace: (down: boolean) => void
  readonly cancelDrag: () => boolean
  readonly dragging: () => boolean
  readonly onEditText: (id: doom.NodeId) => void
  readonly onActions: () => void
  readonly cropping: boolean
  readonly onCropEnd: () => void
}

const toolOf = {
  "tool-move": "move",
  "tool-hand": "hand",
  "tool-text": "text",
  "tool-frame": "frame",
  "tool-rectangle": "rectangle",
  "tool-ellipse": "ellipse",
  "tool-line": "line",
  "tool-arrow": "arrow",
} as const

const nudge = 1
const nudgeFar = 10
const nudgeStepIdle = 600
let nudgeSessions = 0

function live(args: KeyArgs): KeyArgs {
  const now = args.client.view()
  if (now === args.view || args.measure === null || !now.nodes.has(args.slide)) return args
  return { ...args, ...rebased(args, now, args.slide, args.measure) }
}

export function useCanvasKeys(args: KeyArgs) {
  const latest = useRef(args)
  useEffect(() => {
    latest.current = args
  })
  useEffect(() => {
    let turning: Turning | null = null
    let nudgeStep: {
      readonly key: string
      readonly ids: string
      readonly timer: ReturnType<typeof setTimeout>
    } | null = null
    function clearNudgeStep() {
      if (nudgeStep !== null) clearTimeout(nudgeStep.timer)
      nudgeStep = null
    }
    function nextNudgeStep(ids: readonly doom.NodeId[]): string {
      const target = ids.join(",")
      const key =
        nudgeStep !== null && nudgeStep.ids === target ? nudgeStep.key : `nudge:${String((nudgeSessions += 1))}`
      if (nudgeStep !== null) clearTimeout(nudgeStep.timer)
      nudgeStep = {
        key,
        ids: target,
        timer: setTimeout(() => {
          nudgeStep = null
        }, nudgeStepIdle),
      }
      return key
    }
    function settle() {
      if (turning === null) return
      endTurn(turning, latest.current.client, true)
      turning = null
    }
    function down(event: KeyboardEvent) {
      if (composing(event) || typing(event.target) || !editorOwnsKey(event)) return
      const a = live(latest.current)
      const zoom = zoomKey({
        key: event.key,
        code: event.code,
        metaKey: event.metaKey,
        ctrlKey: event.ctrlKey,
        altKey: event.altKey,
        shiftKey: event.shiftKey,
        field: false,
      })
      if (zoom !== null) {
        event.preventDefault()
        a.onZoom(zoom)
        return
      }
      if (a.cropping && gestureFor(event, "crop") === "crop-end") {
        event.preventDefault()
        a.cancelDrag()
        a.onCropEnd()
        return
      }
      const [only] = a.selection.ids
      const parent = only !== undefined && a.selection.ids.length === 1 ? a.geometry.byId.get(only) : undefined
      const gesture =
        (parent?.children.length ? gestureFor(event, "container") : null) ??
        (only === undefined ? null : gestureFor(event, "element")) ??
        gestureFor(event, "editor") ??
        gestureFor(event, "slide")
      if (gesture === null) return
      const handled = () => event.preventDefault()
      if (gesture !== "nudge" && gesture !== "nudge-far") clearNudgeStep()
      if (arranged(gesture, a)) {
        if (gesture !== "copy" && gesture !== "cut") handled()
        return
      }
      if (gesture === "undo" || gesture === "redo") {
        handled()
        if (a.dragging()) return
        if (gesture === "undo") a.client.undo()
        else a.client.redo()
      } else if (gesture === "pan") {
        if (event.target instanceof HTMLElement && event.target.closest("[data-view-toggle]") !== null) return
        handled()
        a.onSpace(true)
      } else if (gesture in toolOf) {
        handled()
        a.onTool(toolOf[gesture as keyof typeof toolOf])
      } else if (gesture === "actions") {
        handled()
        a.onActions()
      } else if (gesture === "edit-text" || gesture === "step-in") {
        if (event.target instanceof HTMLElement && event.target.closest("[data-view-toggle]") !== null) return
        if (gesture === "edit-text") {
          if (only === undefined || a.selection.ids.length !== 1 || !doom.holdsText(a.view, only)) return
          handled()
          a.onEditText(only)
        } else {
          if (event.target instanceof HTMLElement && event.target.closest("button, a") !== null) return
          const child = parent?.children.find(({ id }) => !doom.lockedIn(a.view, id))
          if (parent === undefined || child === undefined) return
          const inside = steppedIn([parent, child], a.selection)
          if (inside === null) return
          handled()
          a.onSelection(inside)
        }
      } else if (gesture === "select-all") {
        handled()
        a.onSelection(allIn(a.geometry, a.selection, (id) => doom.lockedIn(a.view, id)))
      } else if (gesture === "deselect") {
        handled()
        if (!a.cancelDrag()) a.onSelection(noSelection)
      } else if (gesture === "select-parent") {
        handled()
        a.onSelection(steppedOut(a.geometry, a.selection))
      } else if (gesture === "delete") {
        handled()
        if (a.dragging()) return
        const intents = removeIntents(a.view, a.selection.ids)
        const made = intents.length === 0 ? null : intentWrites(a.view, intents, { measure: a.measure })
        if (made !== null) a.client.push(made.writes)
        a.onSelection(noSelection)
      } else if (gesture === "turn-step") {
        const block = a.selection.ids.length === 1 ? figureAbove(a.view, only) : undefined
        if (block === undefined) return
        handled()
        const root = document.querySelector("[data-editor-canvas]")
        if (turning?.block !== block) settle()
        if (root !== null) turning ??= startTurn(root, a.client.view(), block, { x: 0, y: 0 })
        if (turning !== null) turnBy(turning, event.key)
      } else if (gesture === "nudge" || gesture === "nudge-far") {
        const step = arrowOf(event.key)
        if (step === null) return
        handled()
        const by = gesture === "nudge" ? nudge : nudgeFar
        const writes = moveWrites(a.view, a.geometry, a.selection.ids, { x: step.x * by, y: step.y * by })
        a.client.push(writes, { step: nextNudgeStep(a.selection.ids) })
      }
    }
    function up(event: KeyboardEvent) {
      if (releases(event, "pan")) latest.current.onSpace(false)
      if (releases(event, "turn-step")) settle()
    }
    function copied(event: ClipboardEvent) {
      if (event.clipboardData !== null && markCopy(event.clipboardData)) event.preventDefault()
    }
    function pasted(event: ClipboardEvent) {
      if (typing(event.target)) return
      if (pastedLayers(live(latest.current), event.clipboardData)) event.preventDefault()
    }
    window.addEventListener("keydown", down)
    window.addEventListener("keyup", up)
    document.addEventListener("copy", copied)
    document.addEventListener("cut", copied)
    document.addEventListener("paste", pasted)
    return () => {
      window.removeEventListener("keydown", down)
      window.removeEventListener("keyup", up)
      clearNudgeStep()
      settle()
      document.removeEventListener("copy", copied)
      document.removeEventListener("cut", copied)
      document.removeEventListener("paste", pasted)
    }
  }, [])
}
