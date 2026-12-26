import * as doom from "@airdesign/doom"
import type { OpenFilm } from "@airdesign/film"
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import { readViews } from "@/editing/use-asset-urls"
import { watchedValue } from "../shell/index"
import { faceOf } from "./film-face"
import { iconOf } from "./film-icon"
import { type FilmPlace, frameAt, lengthOf, placeAt, startOf } from "./film-time"
import type { AnyFilm } from "./read-film"

type FilmTrouble = "browser" | "closed" | "drawing" | "silent"

const canPlay = () => typeof VideoEncoder !== "undefined" && typeof OffscreenCanvas !== "undefined"

const pictureOf =
  (deck: string) =>
  async (asset: string): Promise<Blob> => {
    const bytes = (await readViews(deck, [asset])).get(asset)
    if (bytes === undefined) throw new Error("a picture did not load")
    return new Blob([new Uint8Array(bytes)], { type: doom.mediaTypeOf(bytes) ?? "" })
  }

const flatsIn = ({ shots }: AnyFilm) => shots.filter((shot) => "layers" in shot)

export function useFilmPlayer(deck: string, film: AnyFilm | null) {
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
        media: pictureOf(deck),
        face: faceOf,
        icon: iconOf,
        canvas,
        sound: filmSound(),
        on: (news) => {
          if (left) return
          if (news.kind === "frame" && ready) frame.set(news.frame)
          if (news.kind === "ready") drawn.set(news.share)
          if (news.kind === "stopped") {
            playing.set(false)
            watching.set(false)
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
  }, [canvas, deck, holds, tries, frame, playing, watching, drawn])
  const turns = useMemo(() => {
    let presses = 0
    const pause = () => {
      presses++
      player?.pause()
      playing.set(false)
      watching.set(false)
    }
    const play = async (opened: OpenFilm, from?: number, to?: number) => {
      const press = ++presses
      playing.set(true)
      const started = await opened.play(from, to).catch(() => false)
      if (started || press !== presses) return
      playing.set(false)
      watching.set(false)
    }
    return {
      scrub: (to: number) => {
        pause()
        if (player === null) frame.set(to)
        else player.seek(to)
      },
      land: (changed: AnyFilm, index: number) => {
        pause()
        const to = startOf(changed, index)
        held.current = { frame: to, place: { shot: (changed.shots[index] ?? changed.shots[0]).id, beats: 0 } }
        frame.set(to)
        player?.set(changed, to)
      },
      show: (changed: AnyFilm, index: number) => {
        if (player === null) return
        player.set(changed)
        watching.set(false)
        void play(player, startOf(changed, index), startOf(changed, index + 1) - 1)
      },
      toggle: () => {
        if (playing.get()) pause()
        else if (player !== null) {
          watching.set(true)
          void play(player)
        }
      },
    }
  }, [player, playing, watching, frame])
  return {
    ...turns,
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
