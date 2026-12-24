import { useRef, type PointerEvent } from "react"

const slop = 8

export function useScrub(onItem: (at: number) => void) {
  const held = useRef<{ readonly x: number; readonly moving: boolean } | null>(null)
  const release = () => {
    held.current = null
  }
  return {
    onPointerDown: (event: PointerEvent) => {
      held.current = event.pointerType === "mouse" ? null : { x: event.clientX, moving: false }
    },
    onPointerMove: (event: PointerEvent) => {
      const { current } = held
      if (current === null || (!current.moving && Math.abs(event.clientX - current.x) < slop)) return
      held.current = { ...current, moving: true }
      const items = [...event.currentTarget.children]
      onItem(
        Math.max(
          0,
          items.findLastIndex((item) => item.getBoundingClientRect().left <= event.clientX),
        ),
      )
    },
    onPointerUp: release,
    onPointerCancel: release,
  }
}
