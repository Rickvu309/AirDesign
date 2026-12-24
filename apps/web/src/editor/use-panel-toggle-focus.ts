import { useLayoutEffect, useRef } from "react"

export function usePanelToggleFocus(open: boolean, setOpen: (next: boolean) => void): (next: boolean) => void {
  const toggleHeld = useRef(false)
  useLayoutEffect(() => {
    if (!toggleHeld.current) return
    toggleHeld.current = false
    document.querySelector<HTMLElement>("[data-panel-toggle]")?.focus({ preventScroll: true })
  }, [open])
  return (next) => {
    toggleHeld.current = document.activeElement?.closest("[data-panel-toggle]") != null
    setOpen(next)
  }
}
