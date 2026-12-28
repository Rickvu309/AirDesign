import type { KeyboardEvent as ReactKeyboardEvent } from "react"
import { composing } from "@/lib/composing"

const overlay = ['[role="menu"]', '[data-slot="popover-content"]', '[role="dialog"]', '[role="alertdialog"]']
  .map((each) => `${each}:not([data-beside])`)
  .join(", ")

export function editorOwnsKey(event: KeyboardEvent | ReactKeyboardEvent): boolean {
  if (document.querySelector("[data-editor-frame][inert]") !== null) return false
  if (document.querySelector("dialog[open]") !== null) return false
  const overlays = [...document.querySelectorAll<HTMLElement>("[data-open]")].filter((open) => open.matches(overlay))
  const top = overlays.at(-1)
  if (top === undefined) return true
  const target = event.target
  if (target instanceof Node && overlays.some((popup) => popup.contains(target))) return false
  const native = "nativeEvent" in event ? event.nativeEvent : event
  event.preventDefault()
  event.stopPropagation()
  native.stopImmediatePropagation()
  if (composing(event)) return false
  if (event.key === "Escape")
    top.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }))
  return false
}
