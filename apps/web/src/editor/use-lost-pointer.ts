import { useEffect, useLayoutEffect, useRef, type RefObject } from "react"

export function useLostPointer(stage: RefObject<HTMLElement | null>, active: RefObject<unknown>, lose: () => void) {
  const held = useRef<number | null>(null)
  const latest = useRef(lose)
  useLayoutEffect(() => {
    latest.current = lose
  })
  useEffect(() => {
    const end = () => {
      held.current = null
      if (active.current !== null) latest.current()
    }
    const lost = (event: PointerEvent) => {
      if (event.pointerId === held.current) end()
    }
    const element = stage.current
    window.addEventListener("blur", end)
    element?.addEventListener("lostpointercapture", lost)
    return () => {
      window.removeEventListener("blur", end)
      element?.removeEventListener("lostpointercapture", lost)
    }
  }, [stage, active])
  return {
    hold(pointer: number) {
      held.current = pointer
    },
    let() {
      held.current = null
    },
  }
}
