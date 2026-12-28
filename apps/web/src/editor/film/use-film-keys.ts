import { type RefObject, useEffect, useRef } from "react"
import { composing, typing } from "@/lib/composing"
import { arrowOf, gestureFor } from "@/lib/gestures"
import { editorOwnsKey } from "../grid/index"
import { type SlideKey, slideChangeOf, useLatestCallback } from "../slide-list/index"
import { lengthOf, steppedBeat } from "@/film-watch/film-time"
import type { FilmPlayer } from "@/film-watch/use-film-player"
import type { AnyFilm } from "@/film-read/read-film"

const keepsDelete = "[role=slider], [data-film-ideas], [data-film-tools]"

const always: ReadonlySet<string> = new Set(["film-play", "film-start", "film-end"])

type Answers = {
  readonly held: RefObject<boolean>
  readonly things: readonly unknown[]
  readonly shut: () => boolean
  readonly change: ((change: SlideKey) => void) | null
  readonly take: ((index: number) => void) | null
}

export function useFilmKeys(
  film: AnyFilm | null,
  { frame, toggle, scrub }: FilmPlayer,
  { held, things, shut, change, take }: Answers,
) {
  const inPicture = useRef(false)
  const byPointer = useRef(false)
  useEffect(() => {
    if (things.length > 0) inPicture.current = true
  }, [things])
  const down = useLatestCallback((event: KeyboardEvent) => {
    if (event.key === "Tab") byPointer.current = false
    if (film === null || composing(event) || typing(event.target)) return
    if (event.target instanceof Element && event.target.closest("[data-aira-panel]") !== null) return
    const gesture = gestureFor(event, "film")
    if (gesture === null || (held.current && !always.has(gesture)) || !editorOwnsKey(event)) return
    if (gesture === "film-play" && event.target instanceof HTMLElement) {
      const pressed = event.target.closest<HTMLElement>("button:not([data-film-shot] *), a")
      if (!byPointer.current && pressed?.matches(":focus-visible") === true) return
      pressed?.blur()
    }
    const changed = slideChangeOf(gesture)
    if (changed !== null && change === null) return
    if (changed === "remove" && inPicture.current) return
    if (changed === "remove" && event.target instanceof Element && event.target.closest(keepsDelete) !== null) return
    if (gesture === "film-take" && take === null) return
    if (gesture === "film-shut" && !shut()) return
    event.preventDefault()
    if (gesture === "film-play" && !event.repeat) toggle()
    if (gesture === "film-step") scrub(steppedBeat(film, frame.get(), arrowOf(event.key)?.x ?? 0))
    if (changed !== null && !event.repeat) change?.(changed)
    if (gesture === "film-take" && !event.repeat) take?.(Number(event.key) - 1)
    if (gesture === "film-start") scrub(0)
    if (gesture === "film-end") scrub(lengthOf(film) - 1)
  })
  useEffect(() => {
    const pressed = ({ target, type }: Event) => {
      if (type === "pointerdown") byPointer.current = true
      if (!(target instanceof Element)) return
      if (target.closest("[data-film-touch]") !== null) inPicture.current = true
      else if (target.closest("[data-film-shot]") !== null) inPicture.current = false
    }
    window.addEventListener("keydown", down)
    window.addEventListener("pointerdown", pressed, { capture: true })
    window.addEventListener("focusin", pressed, { capture: true })
    return () => {
      window.removeEventListener("keydown", down)
      window.removeEventListener("pointerdown", pressed, { capture: true })
      window.removeEventListener("focusin", pressed, { capture: true })
    }
  }, [down])
}
