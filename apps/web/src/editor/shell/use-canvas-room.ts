import { flushSync } from "react-dom"
import { useState } from "react"
import { canvasRoom, fitWidth, notesWidth as widthOfNotes, slideTop, type SlideSize } from "@/editing/canvas-zoom"
import { watchedValue, type Watched } from "@/lib/watched"

export type CanvasMeasured = {
  readonly room: SlideSize | null
  readonly width: number
  readonly height: number
  readonly head: number
  readonly overlay: number
}

export type CanvasRoom = Watched<CanvasMeasured> & {
  readonly onCanvas: (element: HTMLElement | null) => void
  readonly onOverlay: (element: HTMLElement | null) => void
  readonly onHead: (element: HTMLElement | null) => void
}

const unmeasured: CanvasMeasured = { room: null, width: 0, height: 0, head: 0, overlay: 0 }

function canvasRoomOf(): CanvasRoom {
  let canvas: HTMLElement | null = null
  let overlay: HTMLElement | null = null
  let headRow: HTMLElement | null = null
  const measured = watchedValue(unmeasured)
  let stop: (() => void) | null = null
  const measure = () => {
    if (canvas === null) return
    const edges = { head: headRow?.offsetHeight ?? 0, overlay: overlay?.offsetHeight ?? 0 }
    const wrapper = canvas.querySelector<HTMLElement>("[data-slide-wrapper]")
    const notes = canvas.querySelector<HTMLElement>("[data-notes-bar]")
    const stage = canvas.querySelector<HTMLElement>("[data-canvas-stage]")
    const notesWidth = canvas.querySelector<HTMLElement>("[data-notes-width]")
    const next = canvasRoom({ width: canvas.clientWidth, height: canvas.clientHeight }, edges)
    if (wrapper && (notes?.dataset.dragging === "true" || notes?.dataset.settling === "true")) {
      const width = wrapper.offsetWidth
      const height = wrapper.offsetHeight
      const fitted = stage?.dataset.canvasFit === "true"
      const scale = fitted ? fitWidth(next, { width, height }) / width : 1
      const top = slideTop({ height: canvas.clientHeight, ...edges, slide: height * scale })
      wrapper.style.transform = `translateY(${top - wrapper.offsetTop - (height * (1 - scale)) / 2}px) scale(${scale})`
      if (notesWidth)
        notesWidth.style.width = `${widthOfNotes(next, { width: width * scale, height: height * scale })}px`
      return
    }
    if (wrapper) wrapper.style.transform = ""
    const shown = { width: canvas.clientWidth, height: canvas.clientHeight, ...edges }
    const last = measured.get()
    if (
      last.room !== null &&
      last.width === shown.width &&
      last.height === shown.height &&
      last.head === shown.head &&
      last.overlay === shown.overlay
    )
      return
    measured.set({
      ...shown,
      room: last.room?.width === next.width && last.room.height === next.height ? last.room : next,
    })
  }
  const connect = () => {
    stop?.()
    stop = null
    const shownCanvas = canvas
    if (shownCanvas === null) return
    const rest = () => flushSync(measure)
    shownCanvas.addEventListener("notes-rest", rest)
    measure()
    const observer = new ResizeObserver(() => flushSync(measure))
    observer.observe(shownCanvas)
    if (overlay !== null) observer.observe(overlay)
    if (headRow !== null) observer.observe(headRow)
    stop = () => {
      observer.disconnect()
      shownCanvas.removeEventListener("notes-rest", rest)
    }
  }
  return {
    onCanvas: (element) => {
      if (element === canvas) return
      canvas = element
      connect()
    },
    onOverlay: (element) => {
      if (element === overlay) return
      overlay = element
      connect()
    },
    onHead: (element) => {
      if (element === headRow) return
      headRow = element
      connect()
    },
    get: measured.get,
    subscribe: measured.subscribe,
  }
}

export function useCanvasRoom(): CanvasRoom {
  const [room] = useState(canvasRoomOf)
  return room
}
