import { useEffect, useLayoutEffect, useRef, useState } from "react"
import type { SlideGeometry } from "@/editing/slide-geometry"
import type { Stood } from "./film-spots"
import type { FilmPlayer } from "@/film-watch/use-film-player"
import type { AnyFilm } from "@/film-read/read-film"

export function useStood(
  { player, frame, playing }: Pick<FilmPlayer, "player" | "frame" | "playing">,
  film: AnyFilm,
  rest: SlideGeometry | null,
  typed: string | null,
  held: boolean,
): Stood | null {
  const [stood, setStood] = useState<Stood | null>(null)
  const latest = useRef(rest)
  const measured = rest !== null
  useLayoutEffect(() => {
    if (rest !== null) latest.current = rest
  })
  useEffect(() => {
    if (player === null || typed !== null) return
    let left = false
    let asked = 0
    const ask = () => {
      const now = ++asked
      if (playing.get()) {
        setStood(null)
        return
      }
      const at = frame.get()
      player.layers().then(
        (found) => {
          if (!left && now === asked && latest.current !== null) setStood({ ...found, rest: latest.current, frame: at })
        },
        () => undefined,
      )
    }
    if (!held) void Promise.resolve().then(() => (left ? undefined : ask()))
    const stops = [frame.subscribe(ask), playing.subscribe(ask)]
    return () => {
      left = true
      for (const stop of stops) stop()
    }
  }, [player, frame, playing, film, measured, typed, held])
  return stood
}
