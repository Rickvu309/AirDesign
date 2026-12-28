import type { OpenFilm } from "@airdesign/film"
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import type { filmMedia } from "@/film-read/film-media"
import { watchedValue } from "@/lib/watched"
import { type FilmPlace, frameAt, lengthOf, placeAt, startOf } from "./film-time"
import type { AnyFilm } from "@/film-read/read-film"
import { shotArrivals } from "./shot-arrivals"

type FilmTrouble = "browser" | "closed" | "drawing" | "silent"

export type FilmFiles = ReturnType<typeof filmMedia>

function canPlay(): boolean {
  if (typeof VideoEncoder === "undefined" || typeof OffscreenCanvas === "undefined") return false
  try {
    const drawer = new OffscreenCanvas(1, 1).getContext("webgl2")
    drawer?.getExtension("WEBGL_lose_context")?.loseContext()
    return drawer !== null
  } catch {
    return false
  }
}

const flatsIn = ({ shots }: AnyFilm) => shots.filter((shot) => "layers" in shot)

export function useFilmPlayer(files: FilmFiles, film: AnyFilm | null) {
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)
  const [player, setPlayer] = useState<OpenFilm | null>(null)
  const [trouble, setTrouble] = useState<FilmTrouble | null>(null)
  const [tries, setTries] = useState(0)
  const [redraws, setRedraws] = useState(0)
  const failed = useRef(false)
  const [frame] = useState(() => watchedValue(0))
  const [playing] = useState(() => watchedValue(false))
  const [watching] = useState(() => watchedValue(false))
  const [drawn] = useState(() => watchedValue(0))
  const latest = useRef(film)
  const [arrivals] = useState(shotArrivals)
  const goOn = useRef(() => undefined as void)
  const held = useRef<{ readonly frame: number; readonly place: FilmPlace } | null>(null)
  useLayoutEffect(() => {
    const was = latest.current
    latest.current = film
    if (film === null || player === null) return
    const mended =
      was !== null && (was.material !== film.material || flatsIn(was).some((shot) => !film.shots.includes(shot)))
    if (failed.current && mended) {
      failed.current = false
      setRedraws((times) => times + 1)
    }
    setTrouble((now) => (mended || now === "silent" ? null : now))
    if (was === null || was === film) {
      player.set(film)
      return
    }
    const at = frame.get()
    const place = held.current?.frame === at ? held.current.place : placeAt(was, at)
    const to = frameAt(film, place) ?? Math.min(at, lengthOf(film) - 1)
    held.current = { frame: to, place }
    if (to === at) {
      player.set(film)
      return
    }
    frame.set(to)
    player.set(film, to)
  }, [film, player, frame])
  const holds = film !== null
  useEffect(() => {
    const first = latest.current
    if (canvas === null || first === null) return
    if (!canPlay()) {
      setTrouble("browser")
      return
    }
    let left = false
    let ready = false
    const opening = import("@airdesign/film").then(({ filmSound, openFilm }) =>
      openFilm({
        film: first,
        ...files,
        canvas,
        sound: filmSound(),
        on: (news) => {
          if (left) return
          if (news.kind === "frame" && ready) frame.set(news.frame)
          if (news.kind === "ready") drawn.set(news.share)
          if (news.kind === "stopped") {
            playing.set(false)
            watching.set(false)
            arrivals.ended()
            goOn.current()
          }
          if (news.kind === "failed") {
            failed.current = true
            setTrouble("drawing")
          }
          if (news.kind === "silent") setTrouble((now) => now ?? "silent")
        },
      }),
    )
    opening.then(
      (opened) => {
        if (left) return
        ready = true
        opened.seek(frame.get())
        setPlayer(opened)
      },
      () => {
        if (!left) setTrouble("closed")
      },
    )
    return () => {
      left = true
      playing.set(false)
      watching.set(false)
      setPlayer(null)
      opening.then(
        (opened) => opened.close(),
        () => undefined,
      )
    }
  }, [canvas, files, holds, tries, frame, playing, watching, drawn, arrivals])
  const turns = useMemo(() => {
    let presses = 0
    const pause = () => {
      presses++
      arrivals.forget()
      player?.pause()
      playing.set(false)
      watching.set(false)
    }
    const play = async (opened: OpenFilm, from?: number, to?: number) => {
      const press = ++presses
      playing.set(true)
      const started = await opened.play(from, to).catch(() => false)
      if (press !== presses) return
      playing.set(started)
      if (started) return
      watching.set(false)
      arrivals.ended()
    }
    const playOn = () => {
      const now = latest.current
      const stretch = player === null || now === null ? null : arrivals.next(now, playing.get())
      if (player !== null && stretch !== null) void play(player, stretch.from, stretch.to)
    }
    const hold = (changed: AnyFilm, index: number) => {
      const to = startOf(changed, index)
      held.current = { frame: to, place: { shot: (changed.shots[index] ?? changed.shots[0]).id, beats: 0 } }
      frame.set(to)
      return to
    }
    return {
      scrub: (to: number) => {
        pause()
        arrivals.stay()
        if (player === null) frame.set(to)
        else player.seek(to)
      },
      land: (changed: AnyFilm, index: number) => {
        pause()
        player?.set(changed, hold(changed, index))
      },
      show: (changed: AnyFilm, index: number) => {
        if (player === null) return
        arrivals.forget()
        const from = hold(changed, index)
        player.set(changed)
        watching.set(false)
        void play(player, from, startOf(changed, index + 1) - 1)
      },
      arrive: (shots: readonly string[]) => {
        arrivals.add(shots)
        playOn()
      },
      airaTurn: (end: Parameters<typeof arrivals.turn>[0]) => {
        arrivals.turn(end, latest.current)
        playOn()
      },
      follow: arrivals.follow,
      stays: arrivals.stays,
      forget: arrivals.forget,
      playOn,
      toggle: (from?: number) => {
        if (playing.get()) {
          pause()
          arrivals.stay()
        } else if (player !== null) {
          arrivals.forget()
          arrivals.follow()
          watching.set(true)
          void play(player, from)
        }
      },
    }
  }, [player, playing, watching, frame, arrivals])
  const { playOn, ...hands } = turns
  useLayoutEffect(() => {
    goOn.current = playOn
    playOn()
  }, [film, playOn])
  return {
    ...hands,
    player,
    trouble,
    redraws,
    frame,
    playing,
    watching,
    drawn,
    setCanvas,
    retry: () => {
      failed.current = false
      setTrouble(null)
      setTries((was) => was + 1)
    },
  }
}

export type FilmPlayer = ReturnType<typeof useFilmPlayer>
export type WatchPlayer = Pick<FilmPlayer, "player" | "trouble" | "drawn">
