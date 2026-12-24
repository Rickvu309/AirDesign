import { useLayoutEffect } from "react"

type PageMark = "own-insets" | "overlay-open" | "phone-app"

const held = new Map<PageMark, number>()

export function holdPageMark(root: Pick<Element, "setAttribute" | "removeAttribute">, mark: PageMark): () => void {
  held.set(mark, (held.get(mark) ?? 0) + 1)
  root.setAttribute(`data-${mark}`, "")
  return () => {
    const left = (held.get(mark) ?? 1) - 1
    held.set(mark, left)
    if (left === 0) root.removeAttribute(`data-${mark}`)
  }
}

export function usePageMark(mark: PageMark): void {
  useLayoutEffect(() => holdPageMark(document.documentElement, mark), [mark])
}

export function OverlayMark(): null {
  usePageMark("overlay-open")
  return null
}
