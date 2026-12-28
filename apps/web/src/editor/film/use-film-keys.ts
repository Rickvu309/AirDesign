import { useEffect } from "react"
import { composing, typing } from "@/lib/composing"
import { arrowOf, gestureFor } from "@/lib/gestures"
import { editorOwnsKey } from "../grid/index"
import { type SlideKey, slideChangeOf, useLatestCallback } from "../slide-list/index"
import { lengthOf, steppedBeat } from "@/film-watch/film-time"
import type { FilmPlayer } from "@/film-watch/use-film-player"
import type { AnyFilm } from "@/film-read/read-film"

const keepsDelete = "[role=slider], [data-film-ideas], [data-film-tools]"

type Answers = {
  readonly shut: () => boolean
  readonly change: ((change: SlideKey) => void) | null
  readonly take: ((index: number) => void) | null
}

export function useFilmKeys(
  film: AnyFilm | null,
  { frame, toggle, scrub }: FilmPlayer,
  { shut, change, take }: Answers,
) {
  const down = useLatestCallback((event: KeyboardEvent) => {
    if (film === null || composing(event) || typing(event.target)) return
    if (event.target instanceof Element && event.target.closest("[data-aira-panel]") !== null) return
    const gesture = gestureFor(event, "film")
    if (gesture === null || !editorOwnsKey(event)) return
    if (gesture === "film-play" && event.target instanceof HTMLElement) {
      const pressed = event.target.closest<HTMLElement>("button:not([data-film-shot] *), a")
      if (pressed?.matches(":focus-visible") === true) return
      pressed?.blur()
    }
    const changed = slideChangeOf(gesture)
    if (changed !== null && change === null) return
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
    window.addEventListener("keydown", down)
    return () => window.removeEventListener("keydown", down)
  }, [down])
}
