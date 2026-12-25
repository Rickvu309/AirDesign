import type { Film } from "@airdesign/film"
import { useEffect } from "react"
import { composing, typing } from "@/lib/composing"
import { arrowOf, gestureFor } from "@/lib/gestures"
import { editorOwnsKey } from "../grid/index"
import { useLatestCallback } from "../slide-list/index"
import { lengthOf, steppedBeat } from "./film-time"
import type { FilmPlayer } from "./use-film-player"

export function useFilmKeys(film: Film | null, { player, frame, toggle, scrub }: FilmPlayer, shut: () => boolean) {
  const down = useLatestCallback((event: KeyboardEvent) => {
    if (film === null || player === null || composing(event) || typing(event.target)) return
    const gesture = gestureFor(event, "film")
    if (gesture === null || !editorOwnsKey(event)) return
    if (gesture === "film-play" && event.target instanceof HTMLElement) {
      const pressed = event.target.closest<HTMLElement>("button, a")
      if (pressed?.matches(":focus-visible") === true) return
      pressed?.blur()
    }
    if (gesture === "film-shut" && !shut()) return
    event.preventDefault()
    if (gesture === "film-play" && !event.repeat) toggle()
    if (gesture === "film-step") scrub(steppedBeat(film, frame.get(), arrowOf(event.key)?.x ?? 0))
    if (gesture === "film-start") scrub(0)
    if (gesture === "film-end") scrub(lengthOf(film) - 1)
  })
  useEffect(() => {
    window.addEventListener("keydown", down)
    return () => window.removeEventListener("keydown", down)
  }, [down])
}
