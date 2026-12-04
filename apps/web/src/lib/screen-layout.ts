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
  return {
    width: view.innerWidth,
    height: view.innerHeight,
    coarse: view.matchMedia?.(touchPointer).matches ?? false,
  }
}

export function canEditSideways(): boolean {
  return canEditSidewaysAt(screenOf(window))
}

export function watchScreenLayout(view: Window, changed: (layout: ScreenLayout) => void): () => void {
  const pointersDown = new Set<number>()
  let shown = screenLayoutAt(screenOf(view))
  const settle = () => {
    if (pointersDown.size > 0) return
    const next = screenLayoutAt(screenOf(view))
    if (next === shown) return
    shown = next
    changed(next)
  }
  const press = (event: Event) => pointersDown.add((event as PointerEvent).pointerId)
  const release = (event: Event) => {
    pointersDown.delete((event as PointerEvent).pointerId)
    settle()
  }
  const pointer = view.matchMedia?.(touchPointer)
  view.addEventListener("resize", settle)
  view.addEventListener("pointerdown", press, true)
  view.addEventListener("pointerup", release, true)
  view.addEventListener("pointercancel", release, true)
  pointer?.addEventListener("change", settle)
  return () => {
    view.removeEventListener("resize", settle)
    view.removeEventListener("pointerdown", press, true)
    view.removeEventListener("pointerup", release, true)
    view.removeEventListener("pointercancel", release, true)
    pointer?.removeEventListener("change", settle)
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
