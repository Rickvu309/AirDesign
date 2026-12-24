import { composing } from "@/lib/composing"
import { clamp } from "@/motion/motion"
import { springs } from "./spring-loop"
import { swing, type Tile, type Wall } from "./wall"

export type Carried = { readonly tile: Tile; readonly ghost: HTMLElement; readonly turn: () => number }
type Watch = { readonly lifted: (carried: Carried) => void; readonly dropped: (tile: Tile) => void }

const dropOf = (element: Element | null) => element?.closest<HTMLElement>("[data-file-drop]") ?? null

export function startCarrying(wall: Wall, watch: () => Watch | undefined) {
  let cancel: (() => void) | undefined

  function grab(event: PointerEvent) {
    if (event.pointerType === "touch" || event.button !== 0 || event.ctrlKey || !(event.target instanceof Element))
      return
    if (event.target.closest("[data-wall-open]") === null) return
    const found = wall.tileAt(event.target)
    if (found === undefined) return
    const tile = found
    const start = { x: event.clientX, y: event.clientY }
    let last = start.x
    let ghost: HTMLElement | undefined
    let spot: HTMLElement | null = null
    const sway = springs({ turn: 0 }, () => {
      const art = ghost?.firstElementChild
      if (art instanceof HTMLElement) art.style.transform = `rotate(${String(swing(sway.at.turn))}deg)`
    })

    function lift() {
      const made = document.createElement("div")
      made.setAttribute("data-wall-ghost", "")
      made.setAttribute("aria-hidden", "true")
      made.inert = true
      const art = tile.art.cloneNode(true)
      if (art instanceof HTMLElement) {
        art.style.transform = "none"
        art.querySelector("[data-wall-actions]")?.remove()
      }
      made.append(art)
      document.body.append(made)
      document.documentElement.setAttribute("data-file-carried", "")
      wall.lift(undefined)
      tile.article.setAttribute("data-carried", "")
      ghost = made
    }

    function follow(moved: PointerEvent) {
      if (moved.pointerId !== event.pointerId) return
      if ((moved.buttons & 1) === 0) {
        finish(false)
        return
      }
      const fresh = ghost === undefined
      if (fresh) {
        if (Math.hypot(moved.clientX - start.x, moved.clientY - start.y) < 7) return
        lift()
      }
      if (ghost === undefined) return
      ghost.style.translate = `${String(moved.clientX - tile.width / 2)}px ${String(moved.clientY - 18)}px`
      if (fresh) watch()?.lifted({ tile, ghost, turn: () => swing(sway.at.turn) })
      sway.to({ turn: 0 }, { beats: 1.5, damping: 0.28 })
      sway.push("turn", clamp((moved.clientX - last) * 4, -90, 90))
      last = moved.clientX
      const over = dropOf(document.elementFromPoint(moved.clientX, moved.clientY))
      if (over === spot) return
      spot?.removeAttribute("data-drop-ready")
      over?.setAttribute("data-drop-ready", "")
      spot = over
    }

    function finish(drops: boolean, released = true) {
      for (const [name, listener] of listeners) window.removeEventListener(name, listener, true)
      cancel = undefined
      sway.stop()
      spot?.removeAttribute("data-drop-ready")
      if (ghost === undefined) return
      const box = ghost.getBoundingClientRect()
      const edge = wall.root.getBoundingClientRect()
      const from = { x: box.left - edge.left, y: box.top - edge.top, turn: swing(sway.at.turn) }
      ghost.remove()
      ghost = undefined
      document.documentElement.removeAttribute("data-file-carried")
      if (released) skipClick()
      else {
        window.addEventListener("pointerup", skipClick, { capture: true, once: true })
        window.addEventListener("pointerdown", forgetRelease, { capture: true, once: true })
      }
      const drop = drops ? spot?.dataset["fileDrop"] : undefined
      if (drop === "trash" || drop === "starred") void wall.drop(tile, drop, from)
      else wall.settleBack(tile, from)
      watch()?.dropped(tile)
    }

    const listeners = [
      ["pointermove", (moved) => moved instanceof PointerEvent && follow(moved)],
      ["pointerup", () => finish(true)],
      ["pointercancel", () => finish(false)],
      [
        "keydown",
        (pressed) => {
          if (!(pressed instanceof KeyboardEvent) || composing(pressed)) return
          if (pressed.key !== "Escape" || ghost === undefined) return
          pressed.preventDefault()
          pressed.stopPropagation()
          finish(false, false)
        },
      ],
    ] as const satisfies readonly (readonly [string, (event: Event) => void])[]
    for (const [name, listener] of listeners) window.addEventListener(name, listener, true)
    cancel = () => finish(false)
  }

  const swallow = (event: Event) => {
    event.preventDefault()
    event.stopPropagation()
  }
  const forgetRelease = () => window.removeEventListener("pointerup", skipClick, true)
  const skipClick = () => {
    window.addEventListener("click", swallow, { capture: true, once: true })
    window.setTimeout(() => window.removeEventListener("click", swallow, true), 0)
  }
  wall.root.addEventListener("pointerdown", grab)
  return () => {
    cancel?.()
    forgetRelease()
    window.removeEventListener("pointerdown", forgetRelease, true)
    wall.root.removeEventListener("pointerdown", grab)
  }
}
