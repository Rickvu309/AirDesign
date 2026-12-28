import type { OpenFilm } from "@airdesign/film"
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import type { filmMedia } from "@/film-read/film-media"
import { watchedValue } from "@/lib/watched"
import { type FilmPlace, frameAt, lengthOf, placeAt, startOf } from "./film-time"
import type { AnyFilm } from "@/film-read/read-film"
import { shotArrivals } from "./shot-arrivals"
import { changePlace, shotChanges } from "./shot-changes"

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
  const [paints] = useState(() => watchedValue(0))
  const latest = useRef(film)
  const [arrivals] = useState(shotArrivals)
  const [changes] = useState(shotChanges)
  const goOn = useRef<(ended: readonly string[]) => void>(() => undefined)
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
        sound: filmSound(files.media),
        on: (news) => {
          if (left) return
          if (news.kind === "frame" && ready) frame.set(news.frame)
          if (news.kind === "painted") paints.set(paints.get() + 1)
          if (news.kind === "ready") drawn.set(news.share)
          if (news.kind === "stopped") {
            playing.set(false)
            watching.set(false)
            goOn.current(arrivals.ended())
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
  }, [canvas, files, holds, tries, frame, playing, watching, drawn, paints, arrivals])
  const turns = useMemo(() => {
    let presses = 0
    let looks = 0
    const forget = () => {
      looks++
      arrivals.forget()
      changes.forget()
    }
    const pause = () => {
      presses++
      forget()
      player?.pause()
      playing.set(false)
      watching.set(false)
    }
    const play = async (opened: OpenFilm, from?: number, to?: number) => {
      looks++
      const press = ++presses
      playing.set(true)
      const started = await opened.play(from, to).catch(() => false)
      if (press !== presses) return
      playing.set(started)
      if (started) return
      watching.set(false)
      arrivals.ended()
    }
    const showChange = async (film: AnyFilm, rests: FilmPlace) => {
      const look = ++looks
      const was = latest.current
      const place = await changePlace(film, changes.take(film), rests).catch(() => null)
      const now = latest.current === was ? film : latest.current
      const to = place === null || now === null ? null : frameAt(now, place)
      if (place === null || now === null || to === null || look !== looks) return
      held.current = { frame: to, place }
      frame.set(to)
      player?.set(now, to)
    }
    const playOn = (ended: readonly string[] = []) => {
      const now = latest.current
      changes.played(ended)
      if (player === null || now === null) return
      const stretch = arrivals.next(now, playing.get())
      if (stretch?.whole === true) changes.forget()
      if (stretch !== null) void play(player, stretch.from, stretch.to)
      else if (ended.length > 0) void showChange(now, placeAt(now, frame.get()))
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
      land: (changed: AnyFilm, index: number, written = false) => {
        const was = latest.current
        pause()
        player?.set(changed, hold(changed, index))
        const rests = placeAt(changed, startOf(changed, index))
        if (!written) return
        changes.written(was, [rests.shot])
        changes.played([rests.shot])
        void showChange(changed, rests)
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
        if (!arrivals.stays()) changes.written(latest.current, shots)
        arrivals.add(shots)
        playOn()
      },
      airaTurn: (end: Parameters<typeof arrivals.turn>[0]) => {
        if (end === "working") changes.forget()
        arrivals.turn(end, latest.current)
        playOn()
      },
      follow: arrivals.follow,
      stays: arrivals.stays,
      forget,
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
  }, [player, playing, watching, frame, arrivals, changes])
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
    paints,
    canvas,
    setCanvas,
    retry: () => {
      failed.current = false
      setTrouble(null)
      setTries((was) => was + 1)
    },
  }
}

export type FilmPlayer = ReturnType<typeof useFilmPlayer>
export type ShownPlayer = Pick<
  FilmPlayer,
  "arrive" | "airaTurn" | "follow" | "forget" | "land" | "show" | "stays" | "watching"
>
export type WatchPlayer = Pick<FilmPlayer, "player" | "trouble" | "drawn"> & { readonly hands: ShownPlayer }
