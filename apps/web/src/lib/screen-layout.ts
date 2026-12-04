import { useEffect, useState } from "react"

export type ScreenLayout = "editor" | "aira"

type Screen = { readonly width: number; readonly height: number; readonly coarse: boolean }

const editorWidth = 840
const handEditingShortSide = 600
const touchPointer = "(pointer: coarse)"

export function screenLayoutAt({ width, height, coarse }: Screen): ScreenLayout {
  if (width < editorWidth) return "aira"
  if (!coarse) return "editor"
  return width > height && height >= handEditingShortSide ? "editor" : "aira"
}

export function canEditSidewaysAt({ width, height, coarse }: Screen): boolean {
  return coarse && height > width && width >= handEditingShortSide && height >= editorWidth
}

function screenOf(view: Window): Screen {
  const coarse = view.matchMedia?.(touchPointer).matches ?? false
  if (!coarse) return { width: view.innerWidth, height: view.innerHeight, coarse }
  const layoutViewport = view.document.documentElement
  return { width: layoutViewport.clientWidth, height: layoutViewport.clientHeight, coarse }
}

export function canEditSideways(): boolean {
  return canEditSidewaysAt(screenOf(window))
}

function editable(target: EventTarget | null): boolean {
  const element = target as Element | null
  if (typeof element?.matches !== "function") return false
  if (element.matches("input, textarea")) return true
  const host = element.closest("[contenteditable]")
  return host !== null && host.getAttribute("contenteditable") !== "false"
}

export function watchScreenLayout(view: Window, changed: (layout: ScreenLayout) => void): () => void {
  const pointersDown = new Set<number>()
  let shown = screenLayoutAt(screenOf(view))
  let shownWidth = screenOf(view).width
  const settle = (focused: EventTarget | null = view.document.activeElement) => {
    if (pointersDown.size > 0) return
    const screen = screenOf(view)
    if (editable(focused) && screen.width === shownWidth) return
    shownWidth = screen.width
    const next = screenLayoutAt(screen)
    if (next === shown) return
    shown = next
    changed(next)
  }
  const resized = () => settle()
  const press = (event: Event) => pointersDown.add((event as PointerEvent).pointerId)
  const release = (event: Event) => {
    pointersDown.delete((event as PointerEvent).pointerId)
    settle()
  }
  const leave = (event: Event) => settle((event as FocusEvent).relatedTarget)
  const pointer = view.matchMedia?.(touchPointer)
  view.addEventListener("resize", resized)
  view.addEventListener("pointerdown", press, true)
  view.addEventListener("pointerup", release, true)
  view.addEventListener("pointercancel", release, true)
  view.addEventListener("focusout", leave, true)
  pointer?.addEventListener("change", resized)
  return () => {
    view.removeEventListener("resize", resized)
    view.removeEventListener("pointerdown", press, true)
    view.removeEventListener("pointerup", release, true)
    view.removeEventListener("pointercancel", release, true)
    view.removeEventListener("focusout", leave, true)
    pointer?.removeEventListener("change", resized)
  }
}

export function useScreenLayout(): ScreenLayout {
  const [layout, setLayout] = useState(() => screenLayoutAt(screenOf(window)))
  useEffect(() => {
    setLayout(screenLayoutAt(screenOf(window)))
    return watchScreenLayout(window, setLayout)
  }, [])
  return layout
}
